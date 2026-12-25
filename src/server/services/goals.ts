import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { log } from "@/lib/server/logger";
import type { Goal, Milestone, PlanDraft, ProgressUpdate, Task } from "@/lib/db/types";

export interface GoalWithMilestones extends Goal {
  milestones: Milestone[];
}

export async function listGoalsWithMilestones(userId: string): Promise<GoalWithMilestones[]> {
  const supabase = await createSupabaseServerClient();
  const [goalsRes, milestonesRes] = await Promise.all([
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("milestones").select("*").eq("user_id", userId).order("position", { ascending: true }),
  ]);
  if (goalsRes.error) log("warn", "goals_list_failed", { code: goalsRes.error.code });
  if (milestonesRes.error) log("warn", "milestones_list_failed", { code: milestonesRes.error.code });
  const goals = (goalsRes.data as Goal[] | null) ?? [];
  const milestones = (milestonesRes.data as Milestone[] | null) ?? [];
  const byGoal = new Map<string, Milestone[]>();
  for (const milestone of milestones) {
    const list = byGoal.get(milestone.goal_id) ?? [];
    list.push(milestone);
    byGoal.set(milestone.goal_id, list);
  }
  return goals.map((goal) => ({ ...goal, milestones: byGoal.get(goal.id) ?? [] }));
}

export interface GoalDetail {
  goal: Goal;
  milestones: Milestone[];
  tasks: Task[];
  drafts: PlanDraft[];
  progressUpdates: ProgressUpdate[];
}

export async function getGoalDetail(userId: string, goalId: string): Promise<GoalDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: goalData, error } = await supabase
    .from("goals")
    .select("*")
    .eq("id", goalId)
    .eq("user_id", userId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) log("warn", "goal_detail_failed", { code: error.code });
  const goal = (goalData as Goal | null) ?? null;
  if (!goal) return null;

  const [milestonesRes, tasksRes, draftsRes, progressRes] = await Promise.all([
    supabase
      .from("milestones")
      .select("*")
      .eq("goal_id", goal.id)
      .eq("user_id", userId)
      .order("position", { ascending: true }),
    supabase
      .from("tasks")
      .select("*")
      .eq("goal_id", goal.id)
      .eq("user_id", userId)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("position", { ascending: true }),
    supabase
      .from("plan_drafts")
      .select("*")
      .eq("goal_id", goal.id)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("progress_updates")
      .select("*")
      .eq("goal_id", goal.id)
      .eq("user_id", userId)
      .order("recorded_at", { ascending: false })
      .limit(12),
  ]);

  return {
    goal,
    milestones: (milestonesRes.data as Milestone[] | null) ?? [],
    tasks: (tasksRes.data as Task[] | null) ?? [],
    drafts: (draftsRes.data as PlanDraft[] | null) ?? [],
    progressUpdates: (progressRes.data as ProgressUpdate[] | null) ?? [],
  };
}

/** Lightweight list of the user's goals for select inputs and links. */
export async function listGoalOptions(
  userId: string,
  options: { includeCompleted?: boolean; includeArchived?: boolean } = {},
): Promise<{ id: string; title: string; status: string; archived_at: string | null }[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("goals")
    .select("id, title, status, archived_at")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (!options.includeArchived) query = query.is("archived_at", null);
  if (!options.includeCompleted) query = query.neq("status", "completed");
  const { data } = await query;
  return (data as { id: string; title: string; status: string; archived_at: string | null }[] | null) ?? [];
}

/** Looks up a soft-deleted goal (used for the Undo banner on /goals). */
export async function getSoftDeletedGoal(
  userId: string,
  goalId: string,
): Promise<Pick<Goal, "id" | "title" | "deleted_at"> | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("goals")
      .select("id, title, deleted_at")
      .eq("id", goalId)
      .eq("user_id", userId)
      .not("deleted_at", "is", null)
      .maybeSingle();
    return (data as Pick<Goal, "id" | "title" | "deleted_at"> | null) ?? null;
  } catch {
    return null;
  }
}
