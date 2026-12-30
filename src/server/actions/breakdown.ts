"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { str, zodFailure } from "@/lib/forms";
import { isDateOnly } from "@/lib/domain/dates";
import { uuidSchema } from "@/lib/validation";
import { requireProfile } from "@/server/auth";
import { log, errorMessage } from "@/lib/server/logger";

const breakdownSchema = z.object({
  level: z.enum(["monthly", "weekly", "daily"]),
  goal_id: z.string().trim().optional(),
  title: z.string().trim().min(2, "Give this target a short, clear title").max(160),
  notes: z.string().trim().max(400).default(""),
  due_date: z.string().refine(isDateOnly, "Choose a valid date"),
});

/** Creates a monthly milestone, weekly target or daily to-do for the signed-in user. */
export async function addBreakdownTargetAction(_prev: unknown, formData: FormData): Promise<void> {
  const { user } = await requireProfile();
  const parsed = breakdownSchema.safeParse({
    level: str(formData, "level"),
    goal_id: str(formData, "goal_id"),
    title: str(formData, "title"),
    notes: str(formData, "notes"),
    due_date: str(formData, "due_date"),
  });
  if (!parsed.success) {
    const first = Object.values(zodFailure(parsed.error).fieldErrors ?? {})[0] ?? "Check your target details.";
    redirect(`/breakdown?error=${encodeURIComponent(first)}`);
  }

  const data = parsed.data;
  const supabase = await createSupabaseServerClient();
  let goalId: string | null = null;
  if (data.goal_id) {
    const goalParsed = uuidSchema.safeParse(data.goal_id);
    if (goalParsed.success) {
      const { data: goalRow } = await supabase
        .from("goals")
        .select("id")
        .eq("id", goalParsed.data)
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .maybeSingle();
      goalId = (goalRow as { id: string } | null)?.id ?? null;
    }
  }

  try {
    if (data.level === "monthly") {
      const { error } = await supabase.from("milestones").insert({
        user_id: user.id,
        goal_id: goalId,
        title: data.title,
        description: data.notes,
        due_date: data.due_date,
        source: "manual",
        status: "not_started",
      });
      if (error) throw error;
    } else {
      const { error } = await supabase.from("tasks").insert({
        user_id: user.id,
        goal_id: goalId,
        title: data.title,
        notes: data.notes,
        due_date: data.due_date,
        priority: "medium",
        status: "not_started",
        source: "manual",
      });
      if (error) throw error;
    }
  } catch (error) {
    log("error", "breakdown_target_failed", { level: data.level, reason: errorMessage(error).slice(0, 100) });
    redirect("/breakdown?error=Couldn%27t+save+that+target.+Please+try+again.");
  }

  revalidatePath("/", "layout");
  redirect(`/breakdown?added=${data.level}`);
}
