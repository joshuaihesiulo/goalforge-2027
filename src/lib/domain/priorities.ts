export const TOP_PRIORITY_LIMIT = 3;
export const HIGH_PRIORITY_NUDGE_THRESHOLD = 3;

export interface PriorityGoalLike {
  id?: string;
  status: string;
  priority: string;
  is_top_priority: boolean;
  archived_at: string | null;
  deleted_at: string | null;
}

/**
 * A goal that still counts for top-priority slots and overall standing.
 * Mirrors the database trigger: completed, archived and deleted goals do not
 * hold a slot; paused goals keep theirs.
 */
export function isGoalActive(goal: Pick<PriorityGoalLike, "status" | "archived_at" | "deleted_at">): boolean {
  return goal.archived_at === null && goal.deleted_at === null && goal.status !== "completed";
}

/** A goal that is being worked on right now (used for active-goal plan limits). */
export function isGoalInProgress(goal: Pick<PriorityGoalLike, "status" | "archived_at" | "deleted_at">): boolean {
  return goal.archived_at === null && goal.deleted_at === null && (goal.status === "not_started" || goal.status === "in_progress");
}

export function countTopPriorities(goals: PriorityGoalLike[], excludeGoalId?: string): number {
  return goals.filter((g) => g.id !== excludeGoalId && g.is_top_priority && isGoalActive(g)).length;
}

export function canSetTopPriority(goals: PriorityGoalLike[], goalId?: string): boolean {
  return countTopPriorities(goals, goalId) < TOP_PRIORITY_LIMIT;
}

export function countInProgressGoals(goals: PriorityGoalLike[], excludeGoalId?: string): number {
  return goals.filter((g) => g.id !== excludeGoalId && isGoalInProgress(g)).length;
}

/** Checks the plan's active-goal allowance. A null limit means unlimited. */
export function canAddActiveGoal(goals: PriorityGoalLike[], limit: number | null | undefined, excludeGoalId?: string): boolean {
  if (limit === null || limit === undefined) return true;
  return countInProgressGoals(goals, excludeGoalId) < limit;
}

/** Count of active goals marked high priority (used for the realism nudge). */
export function countHighPriorityActive(goals: PriorityGoalLike[], excludeGoalId?: string): number {
  return goals.filter((g) => g.id !== excludeGoalId && g.priority === "high" && isGoalActive(g)).length;
}

export function shouldNudgeHighPriority(goals: PriorityGoalLike[], excludeGoalId?: string): boolean {
  return countHighPriorityActive(goals, excludeGoalId) > HIGH_PRIORITY_NUDGE_THRESHOLD;
}
