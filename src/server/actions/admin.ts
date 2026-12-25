"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { bool, formError, formSuccess, str, type FormState } from "@/lib/forms";
import { log, errorMessage } from "@/lib/server/logger";
import {
  adminGrantSchema,
  adminOverrideSchema,
  adminRevokeSchema,
  uuidSchema,
} from "@/lib/validation";
import { editionSettingsSchema, limitsSettingsSchema, type LimitsSettings } from "@/lib/domain/access";
import { requireAdmin } from "@/server/auth";
import { trackEvent } from "@/server/services/analytics";
import { grantEntitlement, revokeActiveEntitlements } from "@/server/services/entitlements";

async function audit(
  actorId: string,
  action: string,
  targetUserId: string | null,
  metadata: Record<string, unknown>,
): Promise<void> {
  try {
    const admin = await createAdminClient();
    const { error } = await admin.from("admin_audit_events").insert({
      actor_id: actorId,
      action,
      target_user_id: targetUserId,
      metadata,
    });
    if (error) log("warn", "admin_audit_failed", { action, code: error.code });
  } catch {
    log("warn", "admin_audit_failed", { action });
  }
}

export async function adminUpdateLimitsAction(userId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(userId);
  if (!parsedId.success) return formError("That account link is invalid.");
  const { user: actor } = await requireAdmin();

  const parsed = adminOverrideSchema.safeParse({
    plan_generations_daily: str(formData, "plan_generations_daily"),
    plan_regenerations_daily: str(formData, "plan_regenerations_daily"),
    clarify_goal_daily: str(formData, "clarify_goal_daily"),
    assistant_messages_daily: str(formData, "assistant_messages_daily"),
    review_summaries_monthly: str(formData, "review_summaries_monthly"),
    note: str(formData, "note"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
    return formError(Object.values(fieldErrors)[0] ?? "Check the limit values.", { fieldErrors });
  }
  const data = parsed.data;

  try {
    const admin = await createAdminClient();
    const { data: profile } = await admin.from("profiles").select("id").eq("id", parsedId.data).maybeSingle();
    if (!profile) return formError("That account could not be found.");

    const { error } = await admin.from("user_limit_overrides").upsert(
      {
        user_id: parsedId.data,
        plan_generations_daily: data.plan_generations_daily,
        plan_regenerations_daily: data.plan_regenerations_daily,
        clarify_goal_daily: data.clarify_goal_daily,
        assistant_messages_daily: data.assistant_messages_daily,
        review_summaries_monthly: data.review_summaries_monthly,
        note: data.note,
        updated_by: actor.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) {
      log("error", "admin_limits_update_failed", { code: error.code ?? "unknown" });
      return formError("We couldn't save the limit override. Please try again.");
    }

    await audit(actor.id, "user_limits_updated", parsedId.data, {
      plan_generations_daily: data.plan_generations_daily,
      plan_regenerations_daily: data.plan_regenerations_daily,
      clarify_goal_daily: data.clarify_goal_daily,
      assistant_messages_daily: data.assistant_messages_daily,
      review_summaries_monthly: data.review_summaries_monthly,
      note: data.note,
    });
    revalidatePath("/admin", "layout");
    return formSuccess("Limit override saved. Blank fields fall back to the plan defaults.");
  } catch (error) {
    log("error", "admin_limits_update_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't save the limit override. Please try again.");
  }
}

export async function adminGrantEntitlementAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user: actor } = await requireAdmin();
  const parsed = adminGrantSchema.safeParse({
    user_id: str(formData, "user_id"),
    note: str(formData, "note"),
  });
  if (!parsed.success) return formError(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  const { user_id: targetUserId, note } = parsed.data;

  try {
    const admin = await createAdminClient();
    const { data: profile } = await admin.from("profiles").select("id").eq("id", targetUserId).maybeSingle();
    if (!profile) return formError("That account could not be found.");

    const result = await grantEntitlement({
      userId: targetUserId,
      source: "admin",
      grantedBy: actor.id,
      notes: note || "Granted by admin",
    });
    await audit(actor.id, "entitlement_granted", targetUserId, { created: result.created, note });
    await trackEvent(targetUserId, "entitlement_granted_by_admin", {});
    revalidatePath("/admin", "layout");
    return formSuccess(result.created ? "Full access granted." : "This account already has full access.");
  } catch (error) {
    log("error", "admin_grant_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't grant full access. Please try again.");
  }
}

export async function adminRevokeEntitlementAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user: actor } = await requireAdmin();
  const parsed = adminRevokeSchema.safeParse({
    user_id: str(formData, "user_id"),
    reason: str(formData, "reason"),
  });
  if (!parsed.success) return formError(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  const { user_id: targetUserId, reason } = parsed.data;

  try {
    const revoked = await revokeActiveEntitlements(targetUserId);
    await audit(actor.id, "entitlement_revoked", targetUserId, { revoked, reason });
    await trackEvent(targetUserId, "entitlement_revoked_by_admin", {});
    revalidatePath("/admin", "layout");
    return formSuccess(
      revoked > 0
        ? "Full access revoked. The account is back on the free plan."
        : "There was no active entitlement to revoke on this account.",
    );
  } catch (error) {
    log("error", "admin_revoke_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't revoke full access. Please try again.");
  }
}

function nullableInt(value: string, fieldErrors: Record<string, string>, key: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100_000) {
    fieldErrors[key] = "Enter a whole number of 0 or more, or leave blank";
    return null;
  }
  return parsed;
}

export async function adminSaveSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user: actor } = await requireAdmin();
  const fieldErrors: Record<string, string> = {};

  function readTier(tier: "free" | "paid"): LimitsSettings["free"] {
    return {
      maxActiveGoals: nullableInt(str(formData, `${tier}_maxActiveGoals`), fieldErrors, `${tier}_maxActiveGoals`),
      planGenerationsTotal: nullableInt(str(formData, `${tier}_planGenerationsTotal`), fieldErrors, `${tier}_planGenerationsTotal`),
      planGenerationsDaily: nullableInt(str(formData, `${tier}_planGenerationsDaily`), fieldErrors, `${tier}_planGenerationsDaily`),
      planRegenerationsTotal: nullableInt(str(formData, `${tier}_planRegenerationsTotal`), fieldErrors, `${tier}_planRegenerationsTotal`),
      planRegenerationsDaily: nullableInt(str(formData, `${tier}_planRegenerationsDaily`), fieldErrors, `${tier}_planRegenerationsDaily`),
      clarifyGoalDaily: nullableInt(str(formData, `${tier}_clarifyGoalDaily`), fieldErrors, `${tier}_clarifyGoalDaily`),
      assistantMessagesDaily: nullableInt(str(formData, `${tier}_assistantMessagesDaily`), fieldErrors, `${tier}_assistantMessagesDaily`),
      reviewSummariesMonthly: nullableInt(str(formData, `${tier}_reviewSummariesMonthly`), fieldErrors, `${tier}_reviewSummariesMonthly`),
      emailReminders: bool(formData, `${tier}_emailReminders`),
    };
  }

  const limitsRaw = { free: readTier("free"), paid: readTier("paid") };

  const priceRaw = str(formData, "edition_price").trim();
  let priceMinor: number | null = null;
  if (priceRaw) {
    const major = Number(priceRaw);
    if (!Number.isFinite(major) || major < 0 || major > 100_000_000) {
      fieldErrors.edition_price = "Enter the price in naira, e.g. 7500, or leave blank";
    } else {
      priceMinor = Math.round(major * 100);
    }
  }

  const editionRaw = {
    year: Number(str(formData, "edition_year")),
    productKey: str(formData, "edition_productKey").trim(),
    title: str(formData, "edition_title").trim(),
    priceMinor,
    currency: str(formData, "edition_currency").trim().toUpperCase(),
  };

  const limitsParsed = limitsSettingsSchema.safeParse(limitsRaw);
  const editionParsed = editionSettingsSchema.safeParse(editionRaw);
  if (!limitsParsed.success) {
    for (const issue of limitsParsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
  }
  if (!editionParsed.success) {
    for (const issue of editionParsed.error.issues) {
      const key = `edition_${String(issue.path[0] ?? "form")}`;
      if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
  }
  if (Object.keys(fieldErrors).length > 0 || !limitsParsed.success || !editionParsed.success) {
    return formError(
      fieldErrors.edition_currency ?? "Check the highlighted values. Enter limits as whole numbers, or leave blank for unlimited.",
      { fieldErrors },
    );
  }

  try {
    const admin = await createAdminClient();
    const now = new Date().toISOString();
    const { error } = await admin.from("app_settings").upsert(
      [
        { key: "limits", value: limitsParsed.data, updated_at: now, updated_by: actor.id },
        { key: "edition", value: editionParsed.data, updated_at: now, updated_by: actor.id },
      ],
      { onConflict: "key" },
    );
    if (error) {
      log("error", "admin_settings_save_failed", { code: error.code ?? "unknown" });
      return formError("We couldn't save the settings. Please try again.");
    }
    await audit(actor.id, "settings_updated", null, { limits: limitsParsed.data, edition: editionParsed.data });
    revalidatePath("/", "layout");
    return formSuccess("Settings saved. New limits and edition details apply immediately.");
  } catch (error) {
    log("error", "admin_settings_save_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't save the settings. Please try again.");
  }
}
