import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { obstacleLabel, weeklyTimeLabel } from "@/lib/domain/categories";
import { computeGoalProgress } from "@/lib/domain/progress";
import type { Goal, Milestone, OnboardingResponse, Task } from "@/lib/db/types";

function clip(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

export interface OnboardingContext {
  areas: string[];
  ambitions: string;
  motivation: string;
  experienceLevel: string | null;
  weeklyMinutes: number | null;
  resources: string;
  obstacles: string[];
  obstacleOther: string;
}

export async function getOnboardingContext(userId: string): Promise<OnboardingContext> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("onboarding_responses")
      .select("areas, ambitions, motivation, experience_level, weekly_minutes, resources, obstacles, obstacle_other")
      .eq("user_id", userId)
      .maybeSingle();
    const row = data as Partial<OnboardingResponse> | null;
    const obstacles = (row?.obstacles ?? []).map((value) => obstacleLabel(value));
    const other = (row?.obstacle_other ?? "").trim();
    if (obstacles.includes("Something else") && other) {
      obstacles[obstacles.indexOf("Something else")] = `Something else: ${other}`;
    }
    return {
      areas: row?.areas ?? [],
      ambitions: row?.ambitions ?? "",
      motivation: row?.motivation ?? "",
      experienceLevel: row?.experience_level ?? null,
      weeklyMinutes: row?.weekly_minutes ?? null,
      resources: row?.resources ?? "",
      obstacles,
      obstacleOther: other,
    };
  } catch {
    return {
      areas: [],
      ambitions: "",
      motivation: "",
      experienceLevel: null,
      weeklyMinutes: null,
      resources: "",
      obstacles: [],
      obstacleOther: "",
    };
  }
}

export function describeWeeklyMinutes(minutes: number | null): string | null {
  return minutes === null ? null : weeklyTimeLabel(minutes);
}

export interface GuideContext {
  today: string;
  timezone: string;
  user: {
    name: string;
    onboarding: {
      areas: string[];
      ambitions: string;
      motivation: string;
      experienceLevel: string | null;
      weeklyMinutes: number | null;
      resources: string;
      obstacles: string[];
    };
  };
  summary: {
    activeGoals: number;
    completedGoals: number;
    openTasks: number;
    overdueTasks: number;
    tasksDueNext7Days: number;
    tasksCompletedLast7Days: number;
    topPriorityCount: number;
  };
  goals: {
    title: string;
    category: string;
    status: string;
    priority: string;
    isTopPriority: boolean;
    targetDate: string | null;
    progressPercent: number;
    completedMilestones: number;
    totalMilestones: number;
    openTasks: number;
    overdueTasks: number;
    nextMilestone: string | null;
    manualProgress: string | null;
  }[];
  upcomingTasks: {
    title: string;
    goal: string | null;
    dueDate: string | null;
    priority: string;
    status: string;
    overdue: boolean;
  }[];
  reviews: {
    latestWeekly: { periodStart: string; periodEnd: string; completed: boolean; wentWell: string; wasDifficult: string; nextSteps: string; aiSummary: string } | null;
    latestMonthly: { periodStart: string; periodEnd: string; completed: boolean; wentWell: string; wasDifficult: string; nextSteps: string; aiSummary: string } | null;
  };
}

/**
 * Builds the AI Guide's context strictly from the signed-in user's saved
 * records. Every string is clipped to keep prompts small and focused.
 * Nothing from other users, admin notes or secrets is included.
 */
export async function buildGuideContext(params: {
  userId: string;
  displayName: string;
  timezone: string;
  today: string;
}): Promise<GuideContext> {
  const supabase = await createSupabaseServerClient();
  const [onboarding, goalsRes, milestonesRes, tasksRes, checkInsRes] = await Promise.all([
    getOnboardingContext(params.userId),
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", params.userId)
      .is("deleted_at", null)
      .order("is_top_priority", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(40),
    supabase
      .from("milestones")
      .select("id, goal_id, title, status, due_date, position")
      .eq("user_id", params.userId)
      .order("position", { ascending: true }),
    supabase
      .from("tasks")
      .select("id, goal_id, title, status, due_date, priority, completed_at")
      .eq("user_id", params.userId)
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(400),
    supabase
      .from("check_ins")
      .select("kind, period_start, period_end, went_well, was_difficult, next_steps, ai_summary, completed_at, updated_at")
      .eq("user_id", params.userId)
      .order("period_start", { ascending: false })
      .limit(12),
  ]);

  const goals = (goalsRes.data as Goal[] | null) ?? [];
  const milestones = (milestonesRes.data as Pick<Milestone, "id" | "goal_id" | "title" | "status" | "due_date" | "position">[] | null) ?? [];
  const tasks = (tasksRes.data as Pick<Task, "id" | "goal_id" | "title" | "status" | "due_date" | "priority" | "completed_at">[] | null) ?? [];
  const checkIns = (checkInsRes.data as {
    kind: "weekly" | "monthly";
    period_start: string;
    period_end: string;
    went_well: string;
    was_difficult: string;
    next_steps: string;
    ai_summary: string | null;
    completed_at: string | null;
    updated_at: string;
  }[] | null) ?? [];

  const today = params.today;
  const in7Days = addDaysLocal(today, 7);
  const ago7Days = addDaysLocal(today, -7);
  const activeGoals = goals.filter((g) => g.status !== "completed");
  const goalTitleById = new Map(goals.map((g) => [g.id, g.title]));

  const openTasks = tasks.filter((t) => t.status !== "completed");
  const overdueTasks = openTasks.filter((t) => t.due_date !== null && t.due_date < today);
  const dueSoon = openTasks.filter((t) => t.due_date !== null && t.due_date >= today && t.due_date <= in7Days);
  const completedLast7 = tasks.filter(
    (t) => t.status === "completed" && t.completed_at !== null && t.completed_at.slice(0, 10) >= ago7Days,
  );

  const goalSummaries = activeGoals
    .filter((g) => g.archived_at === null)
    .slice(0, 8)
    .map((g) => {
      const goalMilestones = milestones.filter((m) => m.goal_id === g.id);
      const progress = computeGoalProgress(g, goalMilestones);
      const nextMilestone = goalMilestones.find((m) => m.status !== "completed") ?? null;
      const goalTasks = openTasks.filter((t) => t.goal_id === g.id);
      return {
        title: clip(g.title, 90),
        category: g.category === "other" && g.custom_category ? g.custom_category : g.category,
        status: g.status,
        priority: g.priority,
        isTopPriority: g.is_top_priority,
        targetDate: g.target_date,
        progressPercent: progress.percent,
        completedMilestones: progress.completedMilestones,
        totalMilestones: progress.totalMilestones,
        openTasks: goalTasks.length,
        overdueTasks: goalTasks.filter((t) => t.due_date !== null && t.due_date < today).length,
        nextMilestone: nextMilestone ? clip(nextMilestone.title, 90) : null,
        manualProgress:
          g.progress_mode === "manual" && g.manual_target !== null
            ? `${Number(g.manual_current)} of ${Number(g.manual_target)} ${g.manual_unit || ""}`.trim()
            : null,
      };
    });

  const upcoming = [...overdueTasks, ...dueSoon].slice(0, 14).map((t) => ({
    title: clip(t.title, 90),
    goal: t.goal_id ? clip(goalTitleById.get(t.goal_id) ?? "", 90) : null,
    dueDate: t.due_date,
    priority: t.priority,
    status: t.status,
    overdue: t.due_date !== null && t.due_date < today,
  }));

  const latestOf = (kind: "weekly" | "monthly") => {
    const row = checkIns.find((c) => c.kind === kind);
    if (!row) return null;
    return {
      periodStart: row.period_start,
      periodEnd: row.period_end,
      completed: row.completed_at !== null,
      wentWell: clip(row.went_well, 400),
      wasDifficult: clip(row.was_difficult, 400),
      nextSteps: clip(row.next_steps, 400),
      aiSummary: clip(row.ai_summary ?? "", 400),
    };
  };

  return {
    today,
    timezone: params.timezone,
    user: {
      name: clip(params.displayName || "there", 60),
      onboarding: {
        areas: onboarding.areas,
        ambitions: clip(onboarding.ambitions, 500),
        motivation: clip(onboarding.motivation, 400),
        experienceLevel: onboarding.experienceLevel,
        weeklyMinutes: onboarding.weeklyMinutes,
        resources: clip(onboarding.resources, 400),
        obstacles: onboarding.obstacles,
      },
    },
    summary: {
      activeGoals: activeGoals.length,
      completedGoals: goals.filter((g) => g.status === "completed").length,
      openTasks: openTasks.length,
      overdueTasks: overdueTasks.length,
      tasksDueNext7Days: dueSoon.length,
      tasksCompletedLast7Days: completedLast7.length,
      topPriorityCount: activeGoals.filter((g) => g.is_top_priority).length,
    },
    goals: goalSummaries,
    upcomingTasks: upcoming,
    reviews: { latestWeekly: latestOf("weekly"), latestMonthly: latestOf("monthly") },
  };
}

function addDaysLocal(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}
