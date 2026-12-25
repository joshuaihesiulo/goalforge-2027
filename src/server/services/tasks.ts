import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { log } from "@/lib/server/logger";
import { uuidSchema } from "@/lib/validation";
import type { Task } from "@/lib/db/types";

/** All tasks for the signed-in user, soonest due first (undated last). */
export async function listTasks(userId: string): Promise<Task[]> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true });
    if (error) log("warn", "tasks_list_failed", { code: error.code });
    return (data as Task[] | null) ?? [];
  } catch {
    log("warn", "tasks_list_failed");
    return [];
  }
}

export async function getTask(userId: string, taskId: string): Promise<Task | null> {
  if (!uuidSchema.safeParse(taskId).success) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .eq("id", taskId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) log("warn", "task_read_failed", { code: error.code });
    return (data as Task | null) ?? null;
  } catch {
    return null;
  }
}

export interface MilestoneOption {
  id: string;
  goal_id: string;
  title: string;
  due_date: string | null;
}

export async function listMilestoneOptions(userId: string): Promise<MilestoneOption[]> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("milestones")
      .select("id, goal_id, title, due_date")
      .eq("user_id", userId)
      .order("position", { ascending: true });
    if (error) log("warn", "milestone_options_failed", { code: error.code });
    return (data as MilestoneOption[] | null) ?? [];
  } catch {
    return [];
  }
}

/** Titles of every non-deleted goal, keyed by id, for task labels. */
export async function listGoalTitles(userId: string): Promise<Record<string, string>> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("goals")
      .select("id, title")
      .eq("user_id", userId)
      .is("deleted_at", null);
    if (error) log("warn", "goal_titles_failed", { code: error.code });
    const map: Record<string, string> = {};
    for (const row of (data as { id: string; title: string }[] | null) ?? []) {
      map[row.id] = row.title;
    }
    return map;
  } catch {
    return {};
  }
}
