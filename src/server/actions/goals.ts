"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { bool, formError, formSuccess, lines, str, zodFailure, type FormState } from "@/lib/forms";
import { log, errorCode, errorMessage } from "@/lib/server/logger";
import { todayInTimeZone } from "@/lib/domain/dates";
import {
  canAddActiveGoal,
  canSetTopPriority,
  countHighPriorityActive,
  HIGH_PRIORITY_NUDGE_THRESHOLD,
} from "@/lib/domain/priorities";
import { ROUTINE_DAYS } from "@/lib/domain/plans";
import { isManualTargetReached } from "@/lib/domain/progress";
import { buildTemplateDraft, getTemplate } from "@/lib/domain/templates";
import {
  goalInputSchema,
  goalStatusSchema,
  milestoneInputSchema,
  progressUpdateSchema,
  uuidSchema,
} from "@/lib/validation";
import type { Goal, Milestone } from "@/lib/db/types";
import type { PriorityGoalLike } from "@/lib/domain/priorities";
import { requireProfile } from "@/server/auth";
import { trackEvent } from "@/server/services/analytics";
import { getAccessContext } from "@/server/services/access";

type GoalLite = PriorityGoalLike & { id: string; priority: string };

function revalidateAll(): void {
  revalidatePath("/", "layout");
}

function parseGoalForm(formData: FormData) {
  return goalInputSchema.safeParse({
    title: str(formData, "title"),
    category: str(formData, "category"),
    custom_category: str(formData, "custom_category"),
    description: str(formData, "description"),
    target_outcome: str(formData, "target_outcome"),
    success_definition: str(formData, "success_definition"),
    target_date: str(formData, "target_date"),
    priority: str(formData, "priority"),
    is_top_priority: bool(formData, "is_top_priority"),
    progress_mode: str(formData, "progress_mode") || "milestones",
    manual_start: str(formData, "manual_start"),
    manual_current: str(formData, "manual_current"),
    manual_target: str(formData, "manual_target"),
    manual_unit: str(formData, "manual_unit"),
  });
}

function dbErrorState(error: unknown, fallback: string): FormState {
  const message = errorMessage(error);
  const code = errorCode(error);
  if (message.includes("TOP_PRIORITY_LIMIT")) {
    return formError("You already have three top priorities. Remove one of them first, then try again.");
  }
  if (code === "23514" && /manual_target/.test(message)) {
    return formError("The target value must be different from the starting value.", {
      fieldErrors: { manual_target: "Target must differ from the starting value" },
    });
  }
  log("error", "goal_db_error", { code: code ?? "unknown", reason: message.slice(0, 120) });
  return formError(fallback);
}

async function loadGoalsLite(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>): Promise<GoalLite[]> {
  const { data } = await supabase
    .from("goals")
    .select("id, status, priority, is_top_priority, archived_at, deleted_at")
    .order("created_at", { ascending: false });
  return (data as GoalLite[] | null) ?? [];
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createGoalAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, profile } = await requireProfile();
  const parsed = parseGoalForm(formData);
  if (!parsed.success) return zodFailure(parsed.error);
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const [access, goals] = await Promise.all([getAccessContext(user.id), loadGoalsLite(supabase)]);

    if (!canAddActiveGoal(goals, access.limits.maxActiveGoals)) {
      return formError(
        `Your current plan includes up to ${access.limits.maxActiveGoals} active goals. Complete, pause or archive one, or unlock full access for unlimited goals.`,
        { upgrade: true },
      );
    }

    if (data.is_top_priority && !canSetTopPriority(goals)) {
      return formError("You already have three top priorities. Turn one off first, then mark this goal.");
    }

    const manual = data.progress_mode === "manual";
    const insert = {
      user_id: user.id,
      edition_year: access.settings.edition.year,
      title: data.title,
      category: data.category,
      custom_category: data.category === "other" ? data.custom_category : null,
      description: data.description,
      target_outcome: data.target_outcome,
      success_definition: data.success_definition,
      target_date: data.target_date,
      priority: data.priority,
      status: "not_started" as const,
      is_top_priority: data.is_top_priority,
      progress_mode: data.progress_mode,
      manual_start: manual ? (data.manual_start ?? 0) : 0,
      manual_current: manual ? (data.manual_current ?? 0) : 0,
      manual_target: manual ? data.manual_target : null,
      manual_unit: manual ? data.manual_unit : "",
      source: "manual" as const,
    };

    const { data: created, error } = await supabase.from("goals").insert(insert).select("id").single();
    if (error || !created) return dbErrorState(error, "We couldn't save your goal. Please try again.");
    const goalId = (created as { id: string }).id;

    const highPriorityCount = countHighPriorityActive(goals) + (data.priority === "high" ? 1 : 0);
    const nudge = data.priority === "high" && highPriorityCount > 3;

    await trackEvent(user.id, "goal_created", {
      category: data.category,
      priority: data.priority,
      is_top_priority: data.is_top_priority,
      has_target_date: Boolean(data.target_date),
      progress_mode: data.progress_mode,
    });

    // Optional starter template: created as a pending draft so the user
    // reviews the milestones and tasks before anything is applied.
    const template = getTemplate(str(formData, "template_id"));
    if (template) {
      const today = todayInTimeZone(profile.timezone);
      const draftPayload = buildTemplateDraft(template, today, { targetDate: data.target_date });
      const { data: draft, error: draftError } = await supabase
        .from("plan_drafts")
        .insert({ user_id: user.id, goal_id: goalId, mode: "initial", payload: draftPayload, status: "pending" })
        .select("id")
        .single();
      if (draftError || !draft) {
        log("warn", "template_draft_failed", { code: draftError?.code ?? "unknown" });
        revalidateAll();
        redirect(`/goals/${goalId}?created=1&template_failed=1`);
      }
      await trackEvent(user.id, "template_draft_created", { template: template.id, goal_id: goalId });
      revalidateAll();
      redirect(`/goals/${goalId}/draft/${(draft as { id: string }).id}`);
    }

    revalidateAll();
    redirect(`/goals/${goalId}?created=1${nudge ? "&nudge=priority" : ""}`);
  } catch (error) {
    // Re-throw Next.js redirect/not-found control-flow errors.
    if (error && typeof error === "object" && "digest" in error) {
      const digest = String((error as { digest?: unknown }).digest ?? "");
      if (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND")) throw error;
    }
    return dbErrorState(error, "We couldn't save your goal. Please try again.");
  }
}

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------

export async function updateGoalAction(goalId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(goalId);
  if (!parsedId.success) return formError("That goal link is invalid.");
  const { user } = await requireProfile();
  const parsed = parseGoalForm(formData);
  if (!parsed.success) return zodFailure(parsed.error);
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const { data: existingData, error: readError } = await supabase
      .from("goals")
      .select("*")
      .eq("id", goalId)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (readError) throw readError;
    const existing = existingData as Goal | null;
    if (!existing) return formError("This goal could not be found. It may have been deleted.");

    const goals = await loadGoalsLite(supabase);
    const goalIsActive = existing.status !== "completed" && existing.archived_at === null;
    const wantTop = data.is_top_priority && goalIsActive;

    if (wantTop && !existing.is_top_priority && !canSetTopPriority(goals, existing.id)) {
      return formError("You already have three top priorities. Turn one off first, then mark this goal.", {
        fieldErrors: { is_top_priority: "All three top-priority slots are in use" },
      });
    }

    const manual = data.progress_mode === "manual";
    const update: Record<string, unknown> = {
      title: data.title,
      category: data.category,
      custom_category: data.category === "other" ? data.custom_category : null,
      description: data.description,
      target_outcome: data.target_outcome,
      success_definition: data.success_definition,
      target_date: data.target_date,
      priority: data.priority,
      is_top_priority: wantTop,
      progress_mode: data.progress_mode,
    };
    if (manual) {
      update.manual_start = data.manual_start ?? 0;
      update.manual_current = data.manual_current ?? 0;
      update.manual_target = data.manual_target;
      update.manual_unit = data.manual_unit;
    }

    const { error } = await supabase.from("goals").update(update).eq("id", existing.id).eq("user_id", user.id);
    if (error) return dbErrorState(error, "We couldn't save your changes. Please try again.");

    const projectedHighPriority =
      countHighPriorityActive(goals, existing.id) + (data.priority === "high" && goalIsActive ? 1 : 0);
    const nudge = projectedHighPriority > HIGH_PRIORITY_NUDGE_THRESHOLD ? "&nudge=priority" : "";

    await trackEvent(user.id, "goal_updated", { goal_id: existing.id, progress_mode: data.progress_mode });
    revalidateAll();
    redirect(`/goals/${existing.id}?updated=1${nudge}`);
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) {
      const digest = String((error as { digest?: unknown }).digest ?? "");
      if (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND")) throw error;
    }
    return dbErrorState(error, "We couldn't save your changes. Please try again.");
  }
}

// ---------------------------------------------------------------------------
// Status, priorities, archive, delete
// ---------------------------------------------------------------------------

export async function updateGoalStatusAction(goalId: string, formData: FormData): Promise<void> {
  const id = uuidSchema.safeParse(goalId);
  const statusParsed = goalStatusSchema.safeParse(str(formData, "status"));
  if (!id.success || !statusParsed.success) redirect(`/goals/${goalId}?error=invalid`);
  const status = statusParsed.data;
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const { data: existingData } = await supabase
    .from("goals")
    .select("id, status, archived_at, deleted_at")
    .eq("id", goalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();
  const existing = existingData as Pick<Goal, "id" | "status" | "archived_at" | "deleted_at"> | null;
  if (!existing) redirect("/goals?error=missing");

  if (existing.status !== status) {
    const reactivating = (status === "not_started" || status === "in_progress") && existing.status === "completed";
    if (reactivating) {
      const [access, goals] = await Promise.all([getAccessContext(user.id), loadGoalsLite(supabase)]);
      if (!canAddActiveGoal(goals, access.limits.maxActiveGoals, existing.id)) {
        redirect(`/goals/${goalId}?error=limit`);
      }
    }

    const { error } = await supabase
      .from("goals")
      .update({
        status,
        completed_at: status === "completed" ? new Date().toISOString() : null,
        ...(status === "completed" ? { is_top_priority: false } : {}),
      })
      .eq("id", existing.id)
      .eq("user_id", user.id);

    if (error) {
      log("error", "goal_status_update_failed", { code: error.code });
      redirect(`/goals/${goalId}?error=save`);
    }
    if (status === "completed") {
      await trackEvent(user.id, "goal_completed", { goal_id: existing.id });
    }
  }

  revalidateAll();
  redirect(`/goals/${goalId}?status=${status}`);
}

export async function setTopPriorityAction(goalId: string, formData: FormData): Promise<void> {
  const { user } = await requireProfile();
  const makeTop = bool(formData, "make_top");
  const supabase = await createSupabaseServerClient();

  const { data: existingData } = await supabase
    .from("goals")
    .select("id, status, archived_at, deleted_at, is_top_priority")
    .eq("id", goalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();
  const existing = existingData as Pick<Goal, "id" | "status" | "archived_at" | "deleted_at" | "is_top_priority"> | null;
  if (!existing) redirect("/goals?error=missing");

  if (makeTop) {
    if (existing.status === "completed" || existing.archived_at !== null) {
      redirect(`/goals/${goalId}?error=inactive`);
    }
    const goals = await loadGoalsLite(supabase);
    if (!canSetTopPriority(goals, existing.id)) redirect(`/goals/${goalId}?error=top_limit`);
  }

  const { error } = await supabase
    .from("goals")
    .update({ is_top_priority: makeTop })
    .eq("id", existing.id)
    .eq("user_id", user.id);
  if (error) {
    log("warn", "goal_top_priority_failed", { code: error.code });
    redirect(`/goals/${goalId}?error=${error.message.includes("TOP_PRIORITY_LIMIT") ? "top_limit" : "save"}`);
  }

  revalidateAll();
  redirect(`/goals/${goalId}?top=${makeTop ? "1" : "0"}`);
}

export async function archiveGoalAction(goalId: string): Promise<void> {
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("goals")
    .update({ archived_at: new Date().toISOString(), is_top_priority: false })
    .eq("id", goalId)
    .eq("user_id", user.id);
  if (error) {
    log("error", "goal_archive_failed", { code: error.code });
    redirect(`/goals/${goalId}?error=save`);
  }
  await trackEvent(user.id, "goal_archived", { goal_id: goalId });
  revalidateAll();
  redirect("/goals?archived=1");
}

export async function restoreArchivedGoalAction(goalId: string): Promise<void> {
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { data: existingData } = await supabase
    .from("goals")
    .select("id, status, archived_at")
    .eq("id", goalId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();
  const existing = existingData as Pick<Goal, "id" | "status" | "archived_at"> | null;
  if (!existing) redirect("/goals?error=missing");

  if (existing.status === "not_started" || existing.status === "in_progress") {
    const [access, goals] = await Promise.all([getAccessContext(user.id), loadGoalsLite(supabase)]);
    if (!canAddActiveGoal(goals, access.limits.maxActiveGoals, existing.id)) {
      redirect("/goals?error=limit");
    }
  }

  const { error } = await supabase
    .from("goals")
    .update({ archived_at: null })
    .eq("id", existing.id)
    .eq("user_id", user.id);
  if (error) {
    log("error", "goal_restore_failed", { code: error.code });
    redirect("/goals?error=save");
  }
  revalidateAll();
  redirect(`/goals/${existing.id}?restored=1`);
}

export async function deleteGoalAction(goalId: string): Promise<void> {
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("goals")
    .update({ deleted_at: new Date().toISOString(), is_top_priority: false })
    .eq("id", goalId)
    .eq("user_id", user.id)
    .is("deleted_at", null);
  if (error) {
    log("error", "goal_delete_failed", { code: error.code });
    redirect(`/goals/${goalId}?error=save`);
  }
  await trackEvent(user.id, "goal_deleted", { goal_id: goalId });
  revalidateAll();
  redirect(`/goals?deleted=${goalId}`);
}

export async function undoDeleteGoalAction(goalId: string): Promise<void> {
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { data: existingData } = await supabase
    .from("goals")
    .select("id, status, deleted_at")
    .eq("id", goalId)
    .eq("user_id", user.id)
    .maybeSingle();
  const existing = existingData as Pick<Goal, "id" | "status" | "deleted_at"> | null;
  if (!existing || existing.deleted_at === null) redirect("/goals?error=missing");

  if (existing.status === "not_started" || existing.status === "in_progress") {
    const [access, goals] = await Promise.all([getAccessContext(user.id), loadGoalsLite(supabase)]);
    if (!canAddActiveGoal(goals, access.limits.maxActiveGoals, existing.id)) {
      redirect("/goals?error=limit");
    }
  }

  const { error } = await supabase
    .from("goals")
    .update({ deleted_at: null })
    .eq("id", existing.id)
    .eq("user_id", user.id);
  if (error) {
    log("error", "goal_undo_delete_failed", { code: error.code });
    redirect("/goals?error=save");
  }
  revalidateAll();
  redirect(`/goals/${existing.id}?restored=1`);
}

// ---------------------------------------------------------------------------
// Milestones
// ---------------------------------------------------------------------------

export async function addMilestoneAction(goalId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(goalId);
  if (!parsedId.success) return formError("That goal link is invalid.");
  const { user } = await requireProfile();
  const parsed = milestoneInputSchema.safeParse({
    title: str(formData, "title"),
    description: str(formData, "description"),
    due_date: str(formData, "due_date"),
  });
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createSupabaseServerClient();
  try {
    const { data: goal } = await supabase
      .from("goals")
      .select("id, status")
      .eq("id", goalId)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!goal) return formError("This goal could not be found.");

    const { data: last } = await supabase
      .from("milestones")
      .select("position")
      .eq("goal_id", goalId)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { error } = await supabase.from("milestones").insert({
      user_id: user.id,
      goal_id: goalId,
      title: parsed.data.title,
      description: parsed.data.description,
      due_date: parsed.data.due_date,
      position: ((last as { position: number } | null)?.position ?? -1) + 1,
      source: "manual",
      user_edited: true,
    });
    if (error) throw error;

    await trackEvent(user.id, "milestone_added", { goal_id: goalId });
    revalidateAll();
    return formSuccess("Milestone added.");
  } catch (error) {
    log("error", "milestone_add_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't add the milestone. Please try again.");
  }
}

export async function updateMilestoneAction(
  milestoneId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(milestoneId);
  if (!parsedId.success) return formError("That milestone link is invalid.");
  const { user } = await requireProfile();
  const parsed = milestoneInputSchema.safeParse({
    title: str(formData, "title"),
    description: str(formData, "description"),
    due_date: str(formData, "due_date"),
  });
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createSupabaseServerClient();
  try {
    const { data: existing } = await supabase
      .from("milestones")
      .select("id, goal_id")
      .eq("id", milestoneId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!existing) return formError("This milestone could not be found.");
    const ms = existing as Pick<Milestone, "id" | "goal_id">;

    const { error } = await supabase
      .from("milestones")
      .update({
        title: parsed.data.title,
        description: parsed.data.description,
        due_date: parsed.data.due_date,
        user_edited: true,
      })
      .eq("id", ms.id)
      .eq("user_id", user.id);
    if (error) throw error;

    revalidateAll();
    return formSuccess("Milestone updated.");
  } catch (error) {
    log("error", "milestone_update_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't update the milestone. Please try again.");
  }
}

export async function toggleMilestoneAction(milestoneId: string): Promise<void> {
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("milestones")
    .select("id, goal_id, status")
    .eq("id", milestoneId)
    .eq("user_id", user.id)
    .maybeSingle();
  const ms = existing as Pick<Milestone, "id" | "goal_id" | "status"> | null;
  if (!ms) redirect("/goals?error=missing");

  const completing = ms.status !== "completed";
  const { error } = await supabase
    .from("milestones")
    .update({
      status: completing ? "completed" : "not_started",
      completed_at: completing ? new Date().toISOString() : null,
      user_edited: true,
    })
    .eq("id", ms.id)
    .eq("user_id", user.id);

  if (error) {
    log("error", "milestone_toggle_failed", { code: error.code });
    redirect(`/goals/${ms.goal_id}?error=save`);
  }

  if (completing) {
    const { data: goalData } = await supabase
      .from("goals")
      .select("id, status")
      .eq("id", ms.goal_id)
      .eq("user_id", user.id)
      .maybeSingle();
    const goal = goalData as Pick<Goal, "id" | "status"> | null;
    if (goal && goal.status === "not_started") {
      await supabase.from("goals").update({ status: "in_progress" }).eq("id", goal.id).eq("user_id", user.id);
    }
    await trackEvent(user.id, "milestone_completed", { goal_id: ms.goal_id });
  }

  revalidateAll();
  redirect(`/goals/${ms.goal_id}#milestones`);
}

export async function deleteMilestoneAction(milestoneId: string): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("milestones").delete().eq("id", milestoneId).eq("user_id", user.id);
  if (error) {
    log("error", "milestone_delete_failed", { code: error.code });
    return { ok: false, error: "We couldn't remove the milestone. Please try again." };
  }
  revalidateAll();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Manual progress updates
// ---------------------------------------------------------------------------

export async function logProgressAction(goalId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(goalId);
  if (!parsedId.success) return formError("That goal link is invalid.");
  const { user } = await requireProfile();
  const parsed = progressUpdateSchema.safeParse({
    current_value: str(formData, "current_value"),
    note: str(formData, "note"),
  });
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createSupabaseServerClient();
  try {
    const { data: existing } = await supabase
      .from("goals")
      .select("id, progress_mode, manual_start, manual_current, manual_target, manual_unit, status, deleted_at")
      .eq("id", goalId)
      .eq("user_id", user.id)
      .maybeSingle();
    const goal = existing as Goal | null;
    if (!goal || goal.deleted_at !== null) return formError("This goal could not be found.");
    if (goal.progress_mode !== "manual") return formError("Switch this goal to manual progress tracking to log values.");
    if (goal.status === "completed") return formError("This goal is already completed. Reopen it to log more progress.");

    const { error: logError } = await supabase.from("progress_updates").insert({
      user_id: user.id,
      goal_id: goal.id,
      value: parsed.data.current_value,
      note: parsed.data.note,
    });
    if (logError) throw logError;

    const update: Record<string, unknown> = { manual_current: parsed.data.current_value };
    if (goal.status === "not_started") update.status = "in_progress";
    const { error: updateError } = await supabase.from("goals").update(update).eq("id", goal.id).eq("user_id", user.id);
    if (updateError) throw updateError;

    const reached = isManualTargetReached({ ...goal, manual_current: parsed.data.current_value });
    await trackEvent(user.id, "progress_logged", { goal_id: goal.id, target_reached: reached });
    revalidateAll();

    if (reached) {
      const unit = goal.manual_unit?.trim() ?? "";
      const targetLabel = `${Number(goal.manual_target)}${unit === "NGN" ? "" : unit ? ` ${unit}` : ""}`.trim();
      return formSuccess(
        unit === "NGN"
          ? `Progress saved. You've reached your ₦${Number(goal.manual_target).toLocaleString("en-NG")} target — mark the goal complete when you're ready.`
          : `Progress saved. You've reached your target of ${targetLabel} — mark the goal complete when you're ready.`,
      );
    }
    return formSuccess("Progress saved.");
  } catch (error) {
    log("error", "progress_log_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't save your progress update. Please try again.");
  }
}

/**
 * Edits a saved goal's assumptions, obstacles and weekly routine. Saving any of
 * these marks goal_fields_user_edited (see migration 006) so future AI plan
 * regenerations never overwrite the user's wording.
 */
export async function updateGoalPlanNotesAction(goalId: string, formData: FormData): Promise<void> {
  const parsedId = uuidSchema.safeParse(goalId);
  if (!parsedId.success) return;
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const assumptions = lines(str(formData, "assumptions")).slice(0, 6).map((line) => line.slice(0, 240));
  const obstacles = lines(str(formData, "obstacles"))
    .slice(0, 5)
    .map((line) => {
      const [obstacle, ...rest] = line.split("|");
      return { obstacle: (obstacle ?? "").trim().slice(0, 240), response: rest.join("|").trim().slice(0, 400) };
    })
    .filter((item) => item.obstacle.length >= 2 && item.response.length >= 2);
  const weeklyRoutine = lines(str(formData, "weekly_routine"))
    .slice(0, 7)
    .map((line) => {
      const [day, ...rest] = line.split("|");
      const lastBar = rest.length > 1 ? rest.pop() ?? "" : "";
      const minutes = Number.parseInt(lastBar.trim(), 10);
      return {
        day: (day ?? "").trim(),
        activity: rest.join("|").trim().slice(0, 160),
        minutes: Number.isFinite(minutes) ? Math.max(10, Math.min(480, minutes)) : 30,
      };
    })
    .filter(
      (item) =>
        (ROUTINE_DAYS as readonly string[]).includes(item.day) && item.activity.length >= 2,
    );

  const { error } = await supabase
    .from("goals")
    .update({ assumptions, obstacles, weekly_routine: weeklyRoutine })
    .eq("id", goalId)
    .eq("user_id", user.id);
  if (error) {
    log("error", "goal_plan_notes_update_failed", { code: error.code ?? "unknown" });
    redirect(`/goals/${goalId}?plan=notes-error`);
  }

  await trackEvent(user.id, "goal_updated", { goal_id: goalId, plan_notes: true });
  revalidateAll();
  redirect(`/goals/${goalId}?plan=notes-updated`);
}

// Small helper types kept purely for editor inference.
export type GoalFormParse = z.infer<typeof goalInputSchema>;
