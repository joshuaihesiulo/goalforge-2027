import { computeGoalProgress, type ProgressGoalLike, type ProgressMilestoneLike } from "./progress";
import { isGoalActive } from "./priorities";

export interface StatsGoal extends ProgressGoalLike {
  id: string;
  title: string;
  priority: string;
  is_top_priority: boolean;
  archived_at: string | null;
  deleted_at: string | null;
  completed_at: string | null;
}

export interface StatsMilestone extends ProgressMilestoneLike {
  id: string;
  goal_id: string;
  title: string;
  due_date: string | null;
  completed_at: string | null;
}

export interface StatsTask {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  completed_at: string | null;
}

export interface ReviewStats {
  periodStart: string;
  periodEnd: string;
  asOf: string;
  tasksCompleted: number;
  tasksCompletedInPeriod: number;
  milestonesCompletedInPeriod: number;
  goalsCompletedInPeriod: number;
  completedGoalTitles: string[];
  activeGoals: number;
  delayedTasks: { title: string; dueDate: string }[];
  topPriorities: { title: string; percent: number }[];
}

function completionDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = iso.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

function inRange(date: string | null, start: string, end: string): boolean {
  return date !== null && date >= start && date <= end;
}

export function computePeriodStats(input: {
  goals: StatsGoal[];
  milestones: StatsMilestone[];
  tasks: StatsTask[];
  start: string;
  end: string;
  asOf: string;
}): ReviewStats {
  const { goals, milestones, tasks, start, end, asOf } = input;

  const tasksCompleted = tasks.filter((t) => t.status === "completed").length;
  const tasksCompletedInPeriod = tasks.filter(
    (t) => t.status === "completed" && inRange(completionDate(t.completed_at), start, end),
  ).length;

  const milestonesCompletedInPeriod = milestones.filter(
    (m) => m.status === "completed" && inRange(completionDate(m.completed_at), start, end),
  ).length;

  const goalsCompleted = goals.filter(
    (g) => g.status === "completed" && inRange(completionDate(g.completed_at), start, end),
  );

  const delayedTasks = tasks
    .filter((t) => t.status !== "completed" && t.due_date !== null && t.due_date < asOf)
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""))
    .slice(0, 5)
    .map((t) => ({ title: t.title, dueDate: t.due_date as string }));

  const topPriorities = goals
    .filter((g) => g.is_top_priority && isGoalActive(g))
    .slice(0, 3)
    .map((g) => {
      const goalMilestones = milestones.filter((m) => m.goal_id === g.id);
      return { title: g.title, percent: computeGoalProgress(g, goalMilestones).percent };
    });

  return {
    periodStart: start,
    periodEnd: end,
    asOf,
    tasksCompleted,
    tasksCompletedInPeriod,
    milestonesCompletedInPeriod,
    goalsCompletedInPeriod: goalsCompleted.length,
    completedGoalTitles: goalsCompleted.map((g) => g.title),
    activeGoals: goals.filter((g) => isGoalActive(g)).length,
    delayedTasks,
    topPriorities,
  };
}
