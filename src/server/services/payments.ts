import "server-only";
import { randomUUID } from "node:crypto";
import { getServerEnv } from "@/lib/env";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { getAccessContext, getAppSettings } from "@/server/services/access";
import { getActiveEntitlement } from "@/server/services/entitlements";
import { log } from "@/lib/server/logger";

const REFERENCE_RE = /^gf_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CheckoutIntentResult =
  | { ok: true; url: string; reference: string }
  | { ok: false; error: string; alreadyEntitled?: boolean };

/**
 * Creates a pending payment intent owned by the user and returns the hosted
 * Selar checkout URL. Paying there does NOT grant access: only a signed
 * server-side webhook does (see services/selar.ts).
 */
export async function createCheckoutIntent(user: { id: string; email: string }): Promise<CheckoutIntentResult> {
  const { selarCheckoutUrl } = getServerEnv();
  if (!selarCheckoutUrl) {
    return {
      ok: false,
      error: "Checkout isn't connected yet. Add SELAR_CHECKOUT_URL on the server and try again.",
    };
  }

  const access = await getAccessContext(user.id);
  if (access.entitled) {
    return { ok: false, alreadyEntitled: true, error: "This account already has full access for the 2027 edition." };
  }

  let checkoutUrl: URL;
  try {
    checkoutUrl = new URL(selarCheckoutUrl);
    if (checkoutUrl.protocol !== "https:" && checkoutUrl.hostname !== "localhost") {
      return { ok: false, error: "The checkout link is misconfigured. Please contact support." };
    }
  } catch {
    return { ok: false, error: "The checkout link is misconfigured. Please contact support." };
  }

  if (!isAdminConfigured()) {
    return { ok: false, error: "Checkout isn't connected yet. Please try again later." };
  }

  const reference = `gf_${randomUUID()}`;
  try {
    const admin = await createAdminClient();
    const { error } = await admin.from("payment_intents").insert({
      user_id: user.id,
      product_key: access.settings.edition.productKey,
      provider: "selar",
      reference,
      status: "created",
    });
    if (error) {
      log("error", "payment_intent_create_failed", { code: error.code ?? "unknown" });
      return { ok: false, error: "We couldn't start checkout. Please try again." };
    }
  } catch (error) {
    log("error", "payment_intent_create_failed", { reason: error instanceof Error ? error.message.slice(0, 80) : "unknown" });
    return { ok: false, error: "We couldn't start checkout. Please try again." };
  }

  checkoutUrl.searchParams.set("ref", reference);
  checkoutUrl.searchParams.set("email", user.email);
  checkoutUrl.searchParams.set("user_id", user.id);

  return { ok: true, url: checkoutUrl.toString(), reference };
}

export interface CheckoutStatus {
  status: "created" | "completed" | "cancelled" | "expired";
  paid: boolean;
  ready: boolean;
}

/** Read-only payment status for the signed-in owner of a reference. Never grants access. */
export async function getCheckoutStatus(userId: string, reference: string): Promise<CheckoutStatus | null> {
  if (!REFERENCE_RE.test(reference) || !isAdminConfigured()) return null;
  try {
    const admin = await createAdminClient();
    const { data } = await admin
      .from("payment_intents")
      .select("status, user_id")
      .eq("reference", reference)
      .eq("user_id", userId)
      .maybeSingle();
    const intent = data as { status: CheckoutStatus["status"]; user_id: string } | null;
    if (!intent) return null;

    const entitlement = await getActiveEntitlement(userId);
    const paid = Boolean(entitlement);
    return {
      status: intent.status,
      paid,
      ready: paid || intent.status === "completed",
    };
  } catch {
    return null;
  }
}

/** True when a checkout URL has been configured (shown on the upgrade page). */
export function isCheckoutConfigured(): boolean {
  return Boolean(getServerEnv().selarCheckoutUrl);
}

export async function getEditionForCheckout() {
  const settings = await getAppSettings();
  return settings.edition;
}
