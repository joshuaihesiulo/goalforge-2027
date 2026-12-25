import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { computePeriodStats, type ReviewStats, type StatsGoal, type StatsMilestone, type StatsTask } from "@/lib/domain/review-stats";
import type { CheckIn } from "@/lib/db/types";

/** Computes the review statistics for a period from the user's own rows. */
export async function buildReviewStats(
  userId: string,
  period: { start: string; end: string; asOf: string },
): Promise<ReviewStats> {
  const supabase = await createSupabaseServerClient();
  const [goalsRes, milestonesRes, tasksRes] = await Promise.all([
    supabase
      .from("goals")
      .select("id, title, status, priority, is_top_priority, progress_mode, manual_start, manual_current, manual_target, archived_at, deleted_at, completed_at")
      .eq("user_id", userId)
      .is("deleted_at", null),
    supabase
      .from("milestones")
      .select("id, goal_id, title, status, due_date, completed_at")
      .eq("user_id", userId),
    supabase
      .from("tasks")
      .select("id, title, status, due_date, completed_at")
      .eq("user_id", userId),
  ]);

  const goals = (goalsRes.data as StatsGoal[] | null) ?? [];
  const milestones = (milestonesRes.data as StatsMilestone[] | null) ?? [];
  const tasks = (tasksRes.data as StatsTask[] | null) ?? [];

  return computePeriodStats({
    goals,
    milestones,
    tasks,
    start: period.start,
    end: period.end,
    asOf: period.asOf,
  });
}

export async function getCheckIn(
  userId: string,
  kind: "weekly" | "monthly",
  periodStart: string,
): Promise<CheckIn | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("check_ins")
    .select("*")
    .eq("user_id", userId)
    .eq("kind", kind)
    .eq("period_start", periodStart)
    .maybeSingle();
  return (data as CheckIn | null) ?? null;
}

export async function listCheckIns(
  userId: string,
  kind?: "weekly" | "monthly",
  limit = 30,
): Promise<CheckIn[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("check_ins")
    .select("*")
    .eq("user_id", userId)
    .order("period_start", { ascending: false })
    .limit(limit);
  if (kind) query = query.eq("kind", kind);
  const { data } = await query;
  return (data as CheckIn[] | null) ?? [];
}
