import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { extractSelarEvent, selarAmountMatches, selarAmountToMinor } from "@/lib/domain/selar";
import { getAppSettings } from "@/server/services/access";
import { grantEntitlement, revokeActiveEntitlements } from "@/server/services/entitlements";
import { trackEvent } from "@/server/services/analytics";
import { insertNotification } from "@/server/services/notifications";
import { log } from "@/lib/server/logger";
import type { Payment } from "@/lib/db/types";

export interface SelarWebhookResult {
  ok: boolean;
  status: number;
  outcome: string;
  error?: string;
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

async function findPaymentByReferenceOrTransaction(
  reference: string | null,
  transactionId: string | null,
): Promise<Payment | null> {
  const admin = await createAdminClient();
  if (reference) {
    const { data } = await admin.from("payments").select("*").eq("provider_reference", reference).maybeSingle();
    if (data) return data as Payment;
  }
  if (transactionId) {
    const { data } = await admin
      .from("payments")
      .select("*")
      .eq("provider", "selar")
      .eq("provider_transaction_id", transactionId)
      .limit(1)
      .maybeSingle();
    if (data) return data as Payment;
  }
  return null;
}

/**
 * Processes a verified Selar webhook. Idempotent on (provider, event_id);
 * only a paid event that resolves to a real user and (when configured)
 * matches the edition price grants access. Refunds revoke; failures never grant.
 */
export async function handleSelarWebhook(rawBody: string): Promise<SelarWebhookResult> {
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { ok: false, status: 400, outcome: "invalid_json" };
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, status: 400, outcome: "invalid_payload" };
  }

  const payloadHash = sha256(rawBody);
  const event = extractSelarEvent(payload, payloadHash.slice(0, 40));
  const admin = await createAdminClient();
  const settings = await getAppSettings();

  // -------------------------------------------------------------------------
  // Idempotency claim
  // -------------------------------------------------------------------------
  let eventRowId: string | null = null;
  {
    const { data, error } = await admin
      .from("webhook_events")
      .insert({
        provider: "selar",
        event_id: event.eventId,
        event_type: event.eventType,
        payload_hash: payloadHash,
        status: "received",
      })
      .select("id")
      .single();
    if (error) {
      if (error.code !== "23505") {
        log("error", "selar_webhook_claim_failed", { code: error.code ?? "unknown" });
        return { ok: false, status: 500, outcome: "claim_failed", error: error.message.slice(0, 200) };
      }
      const { data: existingData } = await admin
        .from("webhook_events")
        .select("id, status")
        .eq("provider", "selar")
        .eq("event_id", event.eventId)
        .maybeSingle();
      const existing = existingData as { id: string; status: string } | null;
      if (!existing) return { ok: false, status: 500, outcome: "claim_failed" };
      if (existing.status === "processed" || existing.status === "ignored") {
        return { ok: true, status: 200, outcome: "duplicate" };
      }
      eventRowId = existing.id;
      await admin
        .from("webhook_events")
        .update({ status: "received", error: null, payload_hash: payloadHash, event_type: event.eventType })
        .eq("id", existing.id);
    } else if (data) {
      eventRowId = (data as { id: string }).id;
    }
  }

  async function finish(status: "processed" | "ignored" | "failed", outcome: string, error?: string): Promise<SelarWebhookResult> {
    if (eventRowId) {
      await admin
        .from("webhook_events")
        .update({
          status,
          error: error ? error.slice(0, 500) : null,
          processed_at: status === "failed" ? null : new Date().toISOString(),
        })
        .eq("id", eventRowId);
    }
    return { ok: status !== "failed", status: status === "failed" ? 500 : 200, outcome, error };
  }

  try {
    // -----------------------------------------------------------------------
    // Resolve the owning user from reference, transaction, metadata or email
    // -----------------------------------------------------------------------
    let userId: string | null = null;
    let productKey = settings.edition.productKey;
    const payment = await findPaymentByReferenceOrTransaction(event.reference, event.transactionId);

    if (event.reference) {
      const { data: intentData } = await admin
        .from("payment_intents")
        .select("user_id, product_key")
        .eq("reference", event.reference)
        .maybeSingle();
      const intent = intentData as { user_id: string; product_key: string } | null;
      if (intent) {
        userId = intent.user_id;
        productKey = intent.product_key;
      }
    }
    if (!userId && event.userId) {
      const { data: profile } = await admin.from("profiles").select("id").eq("id", event.userId).maybeSingle();
      if (profile) userId = (profile as { id: string }).id;
    }
    if (!userId && event.email) {
      const { data: profile } = await admin
        .from("profiles")
        .select("id")
        .eq("email", event.email.toLowerCase())
        .limit(1)
        .maybeSingle();
      if (profile) userId = (profile as { id: string }).id;
    }
    if (!userId && payment?.user_id) userId = payment.user_id;

    // -----------------------------------------------------------------------
    // Ignored events (not a payment state change we act on)
    // -----------------------------------------------------------------------
    if (event.kind === "ignored") {
      log("info", "selar_webhook_ignored", { event_type: event.eventType, event_id: event.eventId.slice(0, 16) });
      return await finish("ignored", "ignored_event");
    }

    if (!userId) {
      log("warn", "selar_webhook_unmatched_user", {
        event_type: event.eventType,
        kind: event.kind,
        has_reference: Boolean(event.reference),
        has_email: Boolean(event.email),
      });
      return await finish("ignored", "unmatched_user", "No GOAL-FORCE account matched this payment");
    }

    // -----------------------------------------------------------------------
    // Refund: revoke access, mark payment refunded
    // -----------------------------------------------------------------------
    if (event.kind === "refunded") {
      if (payment) {
        const { error: refundError } = await admin
          .from("payments")
          .update({ status: "refunded", raw: payload as Record<string, unknown> })
          .eq("id", payment.id);
        if (refundError) throw new Error(`PAYMENT_REFUND_UPDATE_FAILED:${refundError.code ?? "unknown"}`);
      }
      const revoked = await revokeActiveEntitlements(userId, productKey);
      await insertNotification({
        userId,
        kind: "system",
        title: "Full access turned off after refund",
        body: "A refund was recorded for your 2027 edition purchase, so full access has been turned off. Your goals and notes are still saved. If you think this is a mistake, contact support.",
        link: "/upgrade",
      });
      await trackEvent(userId, "payment_refunded", { provider: "selar", entitlements_revoked: revoked });
      return await finish("processed", "refunded");
    }

    // -----------------------------------------------------------------------
    // Failed / cancelled payment: never grants access
    // -----------------------------------------------------------------------
    if (event.kind === "failed") {
      const providerReference = payment?.provider_reference ?? event.reference ?? event.transactionId ?? event.eventId;
      if (payment) {
        await admin
          .from("payments")
          .update({ status: "failed", raw: payload as Record<string, unknown> })
          .eq("id", payment.id);
      } else {
        const { error: failInsertError } = await admin.from("payments").insert({
          user_id: userId,
          provider: "selar",
          provider_reference: providerReference,
          provider_transaction_id: event.transactionId,
          amount_minor: selarAmountToMinor(event.amount),
          currency: event.currency ?? settings.edition.currency,
          status: "failed",
          raw: payload as Record<string, unknown>,
        });
        if (failInsertError && failInsertError.code !== "23505") {
          log("warn", "selar_failed_payment_record_failed", { code: failInsertError.code ?? "unknown" });
        }
      }
      if (event.reference) {
        await admin
          .from("payment_intents")
          .update({ status: "cancelled" })
          .eq("reference", event.reference)
          .eq("user_id", userId)
          .eq("status", "created");
      }
      await trackEvent(userId, "payment_failed", { provider: "selar" });
      return await finish("ignored", "failed_payment");
    }

    // -----------------------------------------------------------------------
    // Paid
    // -----------------------------------------------------------------------
    if (!selarAmountMatches(event.amount, settings.edition.priceMinor)) {
      log("warn", "selar_amount_mismatch", {
        event_id: event.eventId.slice(0, 16),
        expected_minor: settings.edition.priceMinor,
      });
      return await finish("ignored", "amount_mismatch", "Amount did not match the configured edition price");
    }

    const providerReference = payment?.provider_reference ?? event.reference ?? event.transactionId ?? event.eventId;
    const amountMinor = selarAmountToMinor(event.amount);
    const currency = (event.currency ?? settings.edition.currency ?? "NGN").slice(0, 3);
    const now = new Date().toISOString();

    let paymentId: string;
    if (payment) {
      const { error: paymentUpdateError } = await admin
        .from("payments")
        .update({
          user_id: payment.user_id ?? userId,
          provider_transaction_id: event.transactionId ?? payment.provider_transaction_id,
          amount_minor: amountMinor ?? payment.amount_minor,
          currency,
          status: "paid",
          raw: payload as Record<string, unknown>,
          paid_at: payment.paid_at ?? now,
        })
        .eq("id", payment.id);
      if (paymentUpdateError) throw new Error(`PAYMENT_UPDATE_FAILED:${paymentUpdateError.code ?? "unknown"}`);
      paymentId = payment.id;
    } else {
      const { data: created, error: paymentInsertError } = await admin
        .from("payments")
        .insert({
          user_id: userId,
          provider: "selar",
          provider_reference: providerReference,
          provider_transaction_id: event.transactionId,
          amount_minor: amountMinor,
          currency,
          status: "paid",
          raw: payload as Record<string, unknown>,
          paid_at: now,
        })
        .select("id")
        .single();
      if (paymentInsertError || !created) {
        if (paymentInsertError?.code === "23505") {
          const { data: raced } = await admin
            .from("payments")
            .select("id")
            .eq("provider_reference", providerReference)
            .maybeSingle();
          if (!raced) throw new Error("PAYMENT_INSERT_RACE");
          paymentId = (raced as { id: string }).id;
          await admin
            .from("payments")
            .update({ status: "paid", user_id: userId, raw: payload as Record<string, unknown>, paid_at: now })
            .eq("id", paymentId);
        } else {
          throw new Error(`PAYMENT_INSERT_FAILED:${paymentInsertError?.code ?? "unknown"}`);
        }
      } else {
        paymentId = (created as { id: string }).id;
      }
    }

    await grantEntitlement({
      userId,
      source: "selar",
      paymentId,
      productKey,
      notes: `Selar payment ${providerReference}`.slice(0, 300),
    });

    if (event.reference) {
      await admin
        .from("payment_intents")
        .update({ status: "completed", completed_at: now })
        .eq("reference", event.reference)
        .eq("user_id", userId);
    }

    await insertNotification({
      userId,
      kind: "entitlement",
      title: "Full access unlocked",
      body: `Your ${settings.edition.title} purchase is confirmed. Unlimited goals, more AI plans, the AI Guide and email reminders are now available.`,
      link: "/home",
    });
    await trackEvent(userId, "payment_succeeded", {
      provider: "selar",
      product_key: productKey,
      amount_minor: amountMinor,
      currency,
    });

    return await finish("processed", "paid");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log("error", "selar_webhook_failed", { outcome_event: event.kind, reason: message.slice(0, 160) });
    return await finish("failed", "error", message.slice(0, 400));
  }
}
