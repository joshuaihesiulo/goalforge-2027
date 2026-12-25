"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formError, str, zodFailure, type FormState } from "@/lib/forms";
import { log, errorMessage } from "@/lib/server/logger";
import { todayInTimeZone } from "@/lib/domain/dates";
import { nextOccurrence } from "@/lib/domain/recurrence";
import { safeNextPath } from "@/lib/site-url";
import {
  optionalDateSchema,
  ruleFromTaskInput,
  taskInputSchema,
  uuidSchema,
} from "@/lib/validation";
import type { Goal, Milestone, Task } from "@/lib/db/types";
import { requireProfile } from "@/server/auth";
import { trackEvent } from "@/server/services/analytics";

function revalidateAll(): void {
  revalidatePath("/", "layout");
}

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function parseTaskForm(formData: FormData) {
  return taskInputSchema.safeParse({
    goal_id: str(formData, "goal_id"),
    milestone_id: str(formData, "milestone_id"),
    title: str(formData, "title"),
    notes: str(formData, "notes"),
    priority: str(formData, "priority") || "medium",
    due_date: str(formData, "due_date"),
    estimate_minutes: str(formData, "estimate_minutes"),
    recurrence_preset: str(formData, "recurrence_preset") || "none",
    recurrence_until: str(formData, "recurrence_until"),
  });
}

/** Verifies the chosen goal/milestone belong to the user and each other. */
async function resolveTaskLinks(
  supabase: Supabase,
  userId: string,
  goalId: string | null,
  milestoneId: string | null,
): Promise<{ ok: true; goalId: string | null; milestoneId: string | null } | { ok: false; error: string; field: string }> {
  let finalGoalId = goalId;
  const finalMilestoneId = milestoneId;

  if (finalGoalId) {
    const { data: goalData } = await supabase
      .from("goals")
      .select("id")
      .eq("id", finalGoalId)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!goalData) return { ok: false, error: "That goal could not be found.", field: "goal_id" };
  }

  if (finalMilestoneId) {
    const { data: milestoneData } = await supabase
      .from("milestones")
      .select("id, goal_id")
      .eq("id", finalMilestoneId)
      .eq("user_id", userId)
      .maybeSingle();
    const milestone = milestoneData as Pick<Milestone, "id" | "goal_id"> | null;
    if (!milestone) return { ok: false, error: "That milestone could not be found.", field: "milestone_id" };
    if (!finalGoalId) {
      finalGoalId = milestone.goal_id;
    } else if (milestone.goal_id !== finalGoalId) {
      return { ok: false, error: "That milestone belongs to a different goal.", field: "milestone_id" };
    }
  }

  return { ok: true, goalId: finalGoalId, milestoneId: finalMilestoneId };
}

async function nextPosition(supabase: Supabase, userId: string): Promise<number> {
  const { data } = await supabase
    .from("tasks")
    .select("position")
    .eq("user_id", userId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  return ((data as { position: number } | null)?.position ?? -1) + 1;
}

function returnPath(formData: FormData, fallback: string): string {
  return safeNextPath(str(formData, "return_to"), fallback);
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------

export async function createTaskAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireProfile();
  const parsed = parseTaskForm(formData);
  if (!parsed.success) return zodFailure(parsed.error);
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const links = await resolveTaskLinks(supabase, user.id, data.goal_id, data.milestone_id);
    if (!links.ok) return formError(links.error, { fieldErrors: { [links.field]: links.error } });

    const rule = ruleFromTaskInput(data);
    const position = await nextPosition(supabase, user.id);

    const { error } = await supabase.from("tasks").insert({
      user_id: user.id,
      goal_id: links.goalId,
      milestone_id: links.milestoneId,
      title: data.title,
      notes: data.notes,
      priority: data.priority,
      status: "not_started",
      due_date: data.due_date,
      estimate_minutes: data.estimate_minutes,
      recurrence_rule: rule,
      source: "manual",
      user_edited: true,
      position,
    });
    if (error) throw error;

    await trackEvent(user.id, "task_created", {
      has_goal: Boolean(links.goalId),
      has_due_date: Boolean(data.due_date),
      recurring: Boolean(rule),
      priority: data.priority,
    });
    revalidateAll();
    redirect(returnPath(formData, "/today"));
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) {
      const digest = String((error as { digest?: unknown }).digest ?? "");
      if (digest.startsWith("NEXT_REDIRECT")) throw error;
    }
    log("error", "task_create_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't save the task. Please try again.");
  }
}

export async function updateTaskAction(taskId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsedId = uuidSchema.safeParse(taskId);
  if (!parsedId.success) return formError("That task link is invalid.");
  const { user } = await requireProfile();
  const parsed = parseTaskForm(formData);
  if (!parsed.success) return zodFailure(parsed.error);
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const { data: existingData } = await supabase
      .from("tasks")
      .select("id")
      .eq("id", taskId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!existingData) return formError("This task could not be found. It may have been deleted.");

    const links = await resolveTaskLinks(supabase, user.id, data.goal_id, data.milestone_id);
    if (!links.ok) return formError(links.error, { fieldErrors: { [links.field]: links.error } });

    const rule = ruleFromTaskInput(data);
    const { error } = await supabase
      .from("tasks")
      .update({
        goal_id: links.goalId,
        milestone_id: links.milestoneId,
        title: data.title,
        notes: data.notes,
        priority: data.priority,
        due_date: data.due_date,
        estimate_minutes: data.estimate_minutes,
        recurrence_rule: rule,
        user_edited: true,
      })
      .eq("id", taskId)
      .eq("user_id", user.id);
    if (error) throw error;

    await trackEvent(user.id, "task_updated", { task_id: taskId, recurring: Boolean(rule) });
    revalidateAll();
    redirect(returnPath(formData, "/today"));
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) {
      const digest = String((error as { digest?: unknown }).digest ?? "");
      if (digest.startsWith("NEXT_REDIRECT")) throw error;
    }
    log("error", "task_update_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't save your changes. Please try again.");
  }
}

// ---------------------------------------------------------------------------
// Completion & status
// ---------------------------------------------------------------------------

export async function toggleTaskCompleteAction(taskId: string, formData: FormData): Promise<void> {
  const { user, profile } = await requireProfile();
  const fallback = "/today";
  const returnTo = returnPath(formData, fallback);
  const supabase = await createSupabaseServerClient();

  const { data: taskData } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("user_id", user.id)
    .maybeSingle();
  const task = taskData as Task | null;
  if (!task) redirect(withParam(returnTo, "error", "task_missing"));

  try {
    if (task.status === "completed") {
      // Reopen: clear completion and remove an untouched, not-yet-started next
      // occurrence so completing again doesn't create duplicates.
      const { error } = await supabase
        .from("tasks")
        .update({ status: "not_started", completed_at: null, user_edited: true })
        .eq("id", task.id)
        .eq("user_id", user.id);
      if (error) throw error;

      if (task.recurrence_rule) {
        await supabase
          .from("tasks")
          .delete()
          .eq("user_id", user.id)
          .eq("recurrence_parent_id", task.id)
          .eq("status", "not_started")
          .eq("user_edited", false);
      }
    } else {
      const today = todayInTimeZone(profile.timezone);
      const nextDue = task.recurrence_rule ? nextOccurrence(task.recurrence_rule, task.due_date ?? today) : null;
      const { error } = await supabase.rpc("complete_task_with_next", {
        p_task_id: task.id,
        p_next_due: nextDue,
      });
      if (error) throw error;

      if (task.goal_id) {
        const { data: goalData } = await supabase
          .from("goals")
          .select("id, status")
          .eq("id", task.goal_id)
          .eq("user_id", user.id)
          .maybeSingle();
        const goal = goalData as Pick<Goal, "id" | "status"> | null;
        if (goal && goal.status === "not_started") {
          await supabase.from("goals").update({ status: "in_progress" }).eq("id", goal.id).eq("user_id", user.id);
        }
      }

      await trackEvent(user.id, "task_completed", {
        task_id: task.id,
        goal_id: task.goal_id,
        recurring: Boolean(task.recurrence_rule),
        spawned_next: Boolean(nextDue),
      });
    }
  } catch (error) {
    log("error", "task_complete_failed", { reason: errorMessage(error).slice(0, 100) });
    redirect(withParam(returnTo, "error", "task_save"));
  }

  revalidateAll();
  redirect(returnTo);
}

export async function setTaskProgressStatusAction(taskId: string, formData: FormData): Promise<void> {
  const { user } = await requireProfile();
  const status = str(formData, "status");
  const returnTo = returnPath(formData, "/today");
  if (status !== "not_started" && status !== "in_progress" && status !== "paused") {
    redirect(withParam(returnTo, "error", "task_save"));
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("tasks")
    .update({ status, user_edited: true })
    .eq("id", taskId)
    .eq("user_id", user.id)
    .neq("status", "completed");
  if (error) {
    log("error", "task_status_failed", { code: error.code });
    redirect(withParam(returnTo, "error", "task_save"));
  }
  revalidateAll();
  redirect(returnTo);
}

export async function rescheduleTaskAction(taskId: string, formData: FormData): Promise<void> {
  const { user } = await requireProfile();
  const returnTo = returnPath(formData, "/today");
  const parsed = optionalDateSchema.safeParse(str(formData, "due_date"));
  if (!parsed.success) redirect(withParam(returnTo, "error", "task_date"));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("tasks")
    .update({ due_date: parsed.data, user_edited: true })
    .eq("id", taskId)
    .eq("user_id", user.id);
  if (error) {
    log("error", "task_reschedule_failed", { code: error.code });
    redirect(withParam(returnTo, "error", "task_save"));
  }
  await trackEvent(user.id, "task_rescheduled", { task_id: taskId, has_date: Boolean(parsed.data) });
  revalidateAll();
  redirect(returnTo);
}

// ---------------------------------------------------------------------------
// Delete (confirmed via ConfirmButton)
// ---------------------------------------------------------------------------

export async function deleteTaskAction(
  taskId: string,
  returnTo?: string,
): Promise<{ ok: boolean; error?: string } | void> {
  const parsedId = uuidSchema.safeParse(taskId);
  if (!parsedId.success) return { ok: false, error: "That task link is invalid." };
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("tasks").delete().eq("id", taskId).eq("user_id", user.id);
  if (error) {
    log("error", "task_delete_failed", { code: error.code });
    return { ok: false, error: "We couldn't delete the task. Please try again." };
  }
  revalidateAll();
  redirect(withParam(safeNextPath(returnTo, "/today"), "task_deleted", "1"));
}

function withParam(path: string, key: string, value: string): string {
  const [base, hash] = path.split("#");
  const [pathname, query = ""] = (base ?? path).split("?");
  const params = new URLSearchParams(query);
  params.set(key, value);
  return `${pathname}?${params.toString()}${hash ? `#${hash}` : ""}`;
}
