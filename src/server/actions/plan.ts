"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { aiFriendlyMessage } from "@/lib/ai/gemini";
import { AiError } from "@/lib/ai/types";
import { categoryLabel } from "@/lib/domain/categories";
import { diffDays, todayInTimeZone, addDays } from "@/lib/domain/dates";
import { PLAN_LIMITS, buildDraftFromAi, planDraftPayloadSchema, type ClarifyResult } from "@/lib/domain/plans";
import { allStrings, formError, formSuccess, str, zodFailure, type FormState } from "@/lib/forms";
import { log, errorCode, errorMessage } from "@/lib/server/logger";
import { clarifyRequestSchema, uuidSchema } from "@/lib/validation";
import type { AiGenerationKind, Goal, PlanDraft } from "@/lib/db/types";
import { requireProfile } from "@/server/auth";
import { clarifyGoalWithAi, generatePlanWithAi } from "@/server/services/ai";
import { checkAiQuota } from "@/server/services/ai-quota";
import { logAiGeneration } from "@/server/services/ai-log";
import { trackEvent } from "@/server/services/analytics";
import { getOnboardingContext } from "@/server/services/context";

function revalidateAll(): void {
  revalidatePath("/", "layout");
}

function isNextFlowError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("digest" in error)) return false;
  const digest = String((error as { digest?: unknown }).digest ?? "");
  return digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND");
}

function parseAnswers(raw: string): { question: string; answer: string }[] {
  if (!raw.trim()) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (item): item is { question: string; answer: string } =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as { question?: unknown }).question === "string" &&
          typeof (item as { answer?: unknown }).answer === "string",
      )
      .slice(0, 2);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Goal clarifier
// ---------------------------------------------------------------------------

export async function clarifyGoalAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, profile } = await requireProfile();

  const parsed = clarifyRequestSchema.safeParse({
    idea: str(formData, "idea"),
    areas: allStrings(formData, "areas"),
    weekly_minutes: str(formData, "weekly_minutes") || null,
    obstacles: allStrings(formData, "obstacles"),
    experience_level: str(formData, "experience_level") || null,
    answers: parseAnswers(str(formData, "answers")),
  });
  if (!parsed.success) return zodFailure(parsed.error);

  const quota = await checkAiQuota("clarify_goal", user.id, profile.timezone);
  if (!quota.allowed) return formError(quota.message, { upgrade: quota.upgrade });

  const onboarding = await getOnboardingContext(user.id);
  const input = parsed.data;
  const startedAt = Date.now();
  try {
    const { result, model, latencyMs } = await clarifyGoalWithAi({
      idea: input.idea,
      areas: input.areas.length ? input.areas : onboarding.areas,
      weeklyMinutes: input.weekly_minutes ?? onboarding.weeklyMinutes,
      obstacles: input.obstacles.length ? input.obstacles : onboarding.obstacles,
      experienceLevel: input.experience_level ?? onboarding.experienceLevel,
      answers: input.answers,
    });
    await logAiGeneration({ userId: user.id, kind: "clarify_goal", status: "success", model, latencyMs });
    await trackEvent(user.id, "goal_clarified", { outcome: result.type });
    return { status: "success", clarify: result satisfies ClarifyResult };
  } catch (error) {
    const code = error instanceof AiError ? error.code : "AI_UNAVAILABLE";
    await logAiGeneration({
      userId: user.id,
      kind: "clarify_goal",
      status: "error",
      errorCode: code,
      latencyMs: Date.now() - startedAt,
    });
    return formError(aiFriendlyMessage(error));
  }
}

// ---------------------------------------------------------------------------
// Plan generation / regeneration
// ---------------------------------------------------------------------------

export async function generatePlanAction(goalId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(goalId);
  if (!parsedId.success) return formError("That goal link is invalid.");
  const { user, profile } = await requireProfile();
  const mode = str(formData, "mode") === "regenerate" ? "regenerate" : "initial";
  const quotaKind: AiGenerationKind = mode === "regenerate" ? "regenerate_plan" : "generate_plan";

  const quota = await checkAiQuota(quotaKind, user.id, profile.timezone);
  if (!quota.allowed) return formError(quota.message, { upgrade: quota.upgrade });

  const supabase = await createSupabaseServerClient();
  const onboarding = await getOnboardingContext(user.id);
  try {
    const { data: goalData } = await supabase
      .from("goals")
      .select("*")
      .eq("id", goalId)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .maybeSingle();
    const goal = (goalData as Goal | null) ?? null;
    if (!goal) return formError("This goal could not be found. It may have been deleted.");
    if (goal.archived_at) return formError("Restore this goal from the archive before generating a plan.");

    const today = todayInTimeZone(profile.timezone);
    const soon = addDays(today, 7);
    const [goalsRes, milestonesRes, tasksRes] = await Promise.all([
      supabase.from("goals").select("id, status, archived_at, deleted_at").eq("user_id", user.id),
      supabase.from("milestones").select("id").eq("goal_id", goal.id).eq("user_id", user.id),
      supabase
        .from("tasks")
        .select("id")
        .eq("user_id", user.id)
        .neq("status", "completed")
        .not("due_date", "is", null)
        .lte("due_date", soon),
    ]);

    const goals = (goalsRes.data as { status: string; archived_at: string | null; deleted_at: string | null }[] | null) ?? [];
    const workload = {
      activeGoals: goals.filter((g) => g.deleted_at === null && g.archived_at === null && g.status !== "completed").length,
      openTasksDueSoon: (tasksRes.data ?? []).length,
      existingMilestones: (milestonesRes.data ?? []).length,
    };

    const targetDays = goal.target_date ? diffDays(goal.target_date, today) : null;
    const horizonDays =
      targetDays !== null && targetDays > 0 ? Math.max(7, Math.min(PLAN_LIMITS.maxHorizonDays, targetDays)) : 90;
    const effectiveTarget = targetDays !== null && targetDays > 0 ? goal.target_date : null;

    const { plan, model, latencyMs } = await generatePlanWithAi({
      today,
      horizonDays,
      goal: {
        title: goal.title,
        category: categoryLabel(goal.category, goal.custom_category),
        description: goal.description,
        targetOutcome: goal.target_outcome,
        successDefinition: goal.success_definition,
        targetDate: effectiveTarget,
        priority: goal.priority,
      },
      context: {
        areas: onboarding.areas,
        experienceLevel: onboarding.experienceLevel,
        weeklyMinutes: onboarding.weeklyMinutes,
        resources: onboarding.resources,
        obstacles: onboarding.obstacles,
        motivation: onboarding.motivation,
      },
      workload,
    });

    const built = buildDraftFromAi(plan, { today, targetDate: effectiveTarget });
    const payloadParsed = planDraftPayloadSchema.safeParse(built);
    if (!payloadParsed.success) throw new AiError("AI_INVALID_OUTPUT");

    // A new draft replaces any older pending draft for this goal.
    await supabase
      .from("plan_drafts")
      .update({ status: "superseded" })
      .eq("user_id", user.id)
      .eq("goal_id", goal.id)
      .eq("status", "pending");

    const { data: created, error: insertError } = await supabase
      .from("plan_drafts")
      .insert({
        user_id: user.id,
        goal_id: goal.id,
        mode,
        payload: payloadParsed.data,
        status: "pending",
      })
      .select("id")
      .single();
    if (insertError || !created) throw new Error(`DRAFT_INSERT_FAILED:${insertError?.code ?? "unknown"}`);

    await logAiGeneration({ userId: user.id, kind: quotaKind, status: "success", model, latencyMs });
    await trackEvent(user.id, "plan_generated", { goal_id: goal.id, mode });

    revalidateAll();
    redirect(`/goals/${goal.id}/draft/${(created as { id: string }).id}`);
  } catch (error) {
    if (isNextFlowError(error)) throw error;
    const code = error instanceof AiError ? error.code : "AI_UNAVAILABLE";
    if (!(error instanceof Error && error.message.startsWith("DRAFT_INSERT_FAILED"))) {
      await logAiGeneration({ userId: user.id, kind: quotaKind, status: "error", errorCode: code });
    }
    log("warn", "plan_generation_failed", { code });
    if (error instanceof AiError) return formError(aiFriendlyMessage(error));
    return formError("We couldn't create your plan draft. Nothing was changed — please try again.");
  }
}

// ---------------------------------------------------------------------------
// Draft review: save edits or apply atomically
// ---------------------------------------------------------------------------

function readDraftPayload(formData: FormData) {
  const raw = str(formData, "payload");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false as const, state: formError("The plan changes couldn't be read. Reload the page and try again.") };
  }
  const parsed = planDraftPayloadSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false as const,
      state: formError(
        first?.message
          ? `Please check the plan before continuing: ${first.message}.`
          : "Please check the plan before continuing.",
      ),
    };
  }
  return { ok: true as const, payload: parsed.data };
}

export async function saveDraftAction(draftId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(draftId);
  if (!parsedId.success) return formError("That draft link is invalid.");
  const { user } = await requireProfile();
  const read = readDraftPayload(formData);
  if (!read.ok) return read.state;

  const supabase = await createSupabaseServerClient();
  try {
    const { data: draftData } = await supabase
      .from("plan_drafts")
      .select("id, goal_id, status")
      .eq("id", draftId)
      .eq("user_id", user.id)
      .maybeSingle();
    const draft = draftData as Pick<PlanDraft, "id" | "goal_id" | "status"> | null;
    if (!draft) return formError("This draft could not be found.");
    if (draft.status !== "pending") return formError("This draft has already been applied or replaced. Refresh to see the latest plan.");

    const { error } = await supabase
      .from("plan_drafts")
      .update({ payload: read.payload })
      .eq("id", draft.id)
      .eq("user_id", user.id)
      .eq("status", "pending");
    if (error) throw error;

    await trackEvent(user.id, "plan_draft_saved", { goal_id: draft.goal_id });
    revalidateAll();
    return formSuccess("Draft saved. Come back and apply it whenever you're ready.");
  } catch (error) {
    log("error", "draft_save_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't save your draft changes. Please try again.");
  }
}

export async function applyDraftAction(draftId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(draftId);
  if (!parsedId.success) return formError("That draft link is invalid.");
  const { user } = await requireProfile();
  const read = readDraftPayload(formData);
  if (!read.ok) return read.state;

  const supabase = await createSupabaseServerClient();
  try {
    const { data: draftData } = await supabase
      .from("plan_drafts")
      .select("id, goal_id, mode, status")
      .eq("id", draftId)
      .eq("user_id", user.id)
      .maybeSingle();
    const draft = draftData as Pick<PlanDraft, "id" | "goal_id" | "mode" | "status"> | null;
    if (!draft) return formError("This draft could not be found.");
    if (draft.status !== "pending") return formError("This draft has already been applied or replaced. Refresh to see the latest plan.");

    const { data: result, error } = await supabase.rpc("apply_plan_draft", {
      p_draft_id: draft.id,
      p_payload: read.payload,
    });
    if (error) {
      if (/DRAFT_NOT_PENDING|DRAFT_NOT_FOUND/.test(error.message)) {
        return formError("This draft has already been applied or replaced. Refresh to see the latest plan.");
      }
      log("error", "draft_apply_failed", { code: error.code ?? "unknown", reason: error.message.slice(0, 100) });
      return formError("We couldn't apply the plan. Nothing was changed — please try again.");
    }

    const summary = (result ?? {}) as {
      milestonesAdded?: number;
      tasksAdded?: number;
      milestonesRemoved?: number;
      tasksRemoved?: number;
    };
    await trackEvent(user.id, "plan_saved", {
      goal_id: draft.goal_id,
      mode: draft.mode,
      milestones_added: summary.milestonesAdded ?? 0,
      tasks_added: summary.tasksAdded ?? 0,
      milestones_removed: summary.milestonesRemoved ?? 0,
      tasks_removed: summary.tasksRemoved ?? 0,
    });

    revalidateAll();
    redirect(`/goals/${draft.goal_id}?plan=applied`);
  } catch (error) {
    if (isNextFlowError(error)) throw error;
    log("error", "draft_apply_failed", { reason: errorMessage(error).slice(0, 100), code: errorCode(error) ?? "unknown" });
    return formError("We couldn't apply the plan. Nothing was changed — please try again.");
  }
}

export async function discardDraftAction(draftId: string): Promise<void> {
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { data: draftData } = await supabase
    .from("plan_drafts")
    .select("id, goal_id, status")
    .eq("id", draftId)
    .eq("user_id", user.id)
    .maybeSingle();
  const draft = draftData as Pick<PlanDraft, "id" | "goal_id" | "status"> | null;
  if (!draft) redirect("/goals?error=missing");

  if (draft.status === "pending") {
    const { error } = await supabase
      .from("plan_drafts")
      .update({ status: "discarded" })
      .eq("id", draft.id)
      .eq("user_id", user.id)
      .eq("status", "pending");
    if (error) log("warn", "draft_discard_failed", { code: error.code });
  }
  revalidateAll();
  redirect(`/goals/${draft.goal_id}?draft=discarded`);
}
