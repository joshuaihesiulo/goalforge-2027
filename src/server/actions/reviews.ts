"use server";

import { revalidatePath } from "next/cache";
import { aiFriendlyMessage } from "@/lib/ai/gemini";
import { AiError } from "@/lib/ai/types";
import { todayInTimeZone } from "@/lib/domain/dates";
import { checkInInputSchema } from "@/lib/validation";
import { formError, formSuccess, type FormState } from "@/lib/forms";
import { log, errorMessage } from "@/lib/server/logger";
import type { CheckInKind } from "@/lib/db/types";
import { requireProfile } from "@/server/auth";
import { summariseReviewWithAi } from "@/server/services/ai";
import { logAiGeneration } from "@/server/services/ai-log";
import { checkAiQuota } from "@/server/services/ai-quota";
import { trackEvent } from "@/server/services/analytics";
import { buildReviewStats } from "@/server/services/reviews";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface ReviewSubmission {
  kind: CheckInKind;
  periodStart: string;
  periodEnd: string;
  wentWell: string;
  wasDifficult: string;
  nextSteps: string;
}

function revalidateAll(): void {
  revalidatePath("/", "layout");
}

function kindLabel(kind: CheckInKind): string {
  return kind === "weekly" ? "weekly check-in" : "monthly review";
}

/** Saves a check-in draft or marks it complete. Returns state; never redirects. */
export async function saveReviewAction(input: ReviewSubmission & { complete: boolean }): Promise<FormState> {
  const { user, profile } = await requireProfile();
  const parsed = checkInInputSchema.safeParse({
    kind: input.kind,
    period_start: input.periodStart,
    period_end: input.periodEnd,
    went_well: input.wentWell,
    was_difficult: input.wasDifficult,
    next_steps: input.nextSteps,
    complete: input.complete,
  });
  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Please check your review and try again.");
  }
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const asOf = todayInTimeZone(profile.timezone);
    const stats = await buildReviewStats(user.id, { start: data.period_start, end: data.period_end, asOf });
    const completedAt = data.complete ? new Date().toISOString() : null;

    const record: Record<string, unknown> = {
      user_id: user.id,
      kind: data.kind,
      period_start: data.period_start,
      period_end: data.period_end,
      went_well: data.went_well,
      was_difficult: data.was_difficult,
      next_steps: data.next_steps,
      stats,
    };
    if (completedAt) record.completed_at = completedAt;

    const { error } = await supabase
      .from("check_ins")
      .upsert(record, { onConflict: "user_id,kind,period_start" });
    if (error) {
      log("error", "review_save_failed", { code: error.code ?? "unknown" });
      return formError(`We couldn't save your ${kindLabel(data.kind)}. Please try again.`);
    }

    if (data.complete) {
      await trackEvent(user.id, data.kind === "weekly" ? "weekly_checkin_completed" : "monthly_review_completed", {
        period_start: data.period_start,
      });
    } else {
      await trackEvent(user.id, data.kind === "weekly" ? "weekly_checkin_saved" : "monthly_review_saved", {
        period_start: data.period_start,
      });
    }

    revalidateAll();
    return formSuccess(
      data.complete
        ? `Your ${kindLabel(data.kind)} is complete. It's saved with a snapshot of your progress for the period.`
        : `Draft saved. You can keep writing and complete your ${kindLabel(data.kind)} whenever you're ready.`,
    );
  } catch (error) {
    log("error", "review_save_failed", { reason: errorMessage(error).slice(0, 120) });
    return formError(`We couldn't save your ${kindLabel(data.kind)}. Please try again.`);
  }
}

/**
 * Saves the current reflection text first (so nothing is lost), then asks the
 * AI for a short summary grounded in the period's stats. Quota-checked.
 */
export async function generateReviewSummaryAction(input: ReviewSubmission): Promise<FormState> {
  const { user, profile } = await requireProfile();
  const parsed = checkInInputSchema.safeParse({
    kind: input.kind,
    period_start: input.periodStart,
    period_end: input.periodEnd,
    went_well: input.wentWell,
    was_difficult: input.wasDifficult,
    next_steps: input.nextSteps,
    complete: false,
  });
  if (!parsed.success) {
    return formError(parsed.error.issues[0]?.message ?? "Please check your review and try again.");
  }
  const data = parsed.data;

  const quota = await checkAiQuota("review_summary", user.id, profile.timezone);
  if (!quota.allowed) return formError(quota.message, { upgrade: quota.upgrade });

  const supabase = await createSupabaseServerClient();
  const startedAt = Date.now();
  let model = "";
  let stats: Awaited<ReturnType<typeof buildReviewStats>> | null = null;

  try {
    const asOf = todayInTimeZone(profile.timezone);
    stats = await buildReviewStats(user.id, { start: data.period_start, end: data.period_end, asOf });

    // Persist the reflection text before calling AI; failures keep the draft.
    const { error: saveError } = await supabase.from("check_ins").upsert(
      {
        user_id: user.id,
        kind: data.kind,
        period_start: data.period_start,
        period_end: data.period_end,
        went_well: data.went_well,
        was_difficult: data.was_difficult,
        next_steps: data.next_steps,
        stats,
      },
      { onConflict: "user_id,kind,period_start" },
    );
    if (saveError) throw new Error(`REVIEW_SAVE_FAILED:${saveError.code ?? "unknown"}`);

    const result = await summariseReviewWithAi({
      kind: data.kind,
      periodStart: data.period_start,
      periodEnd: data.period_end,
      stats,
      wentWell: data.went_well,
      wasDifficult: data.was_difficult,
      nextSteps: data.next_steps,
    });
    model = result.model;

    const { error: summaryError } = await supabase
      .from("check_ins")
      .update({ ai_summary: result.summary })
      .eq("user_id", user.id)
      .eq("kind", data.kind)
      .eq("period_start", data.period_start);
    if (summaryError) throw new Error(`SUMMARY_SAVE_FAILED:${summaryError.code ?? "unknown"}`);

    await logAiGeneration({
      userId: user.id,
      kind: "review_summary",
      status: "success",
      model,
      latencyMs: result.latencyMs,
    });
    await trackEvent(user.id, "review_summary_generated", { kind: data.kind, period_start: data.period_start });
    revalidateAll();
    return formSuccess("Summary ready. It's based only on your saved records and what you wrote.", {
      aiSummary: result.summary,
    });
  } catch (error) {
    const isAiFailure = error instanceof AiError;
    const code = isAiFailure ? error.code : "AI_UNAVAILABLE";
    if (!(error instanceof Error && error.message.startsWith("REVIEW_SAVE_FAILED"))) {
      await logAiGeneration({
        userId: user.id,
        kind: "review_summary",
        status: "error",
        model,
        errorCode: code,
        latencyMs: Date.now() - startedAt,
      });
    }
    log("warn", "review_summary_failed", { code, reason: errorMessage(error).slice(0, 120) });
    if (isAiFailure) return formError(aiFriendlyMessage(error));
    if (error instanceof Error && error.message.startsWith("REVIEW_SAVE_FAILED")) {
      return formError("We couldn't save your review before summarising it. Please try again.");
    }
    return formError("Your draft was saved, but the summary couldn't be saved. Please try again.");
  }
}
