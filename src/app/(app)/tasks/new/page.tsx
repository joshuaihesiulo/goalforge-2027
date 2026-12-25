import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TaskEditorForm } from "@/components/tasks/TaskEditorForm";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { isDateOnly } from "@/lib/domain/dates";
import { safeNextPath } from "@/lib/site-url";
import { uuidSchema } from "@/lib/validation";
import { requireProfile } from "@/server/auth";
import { listGoalOptions } from "@/server/services/goals";
import { listMilestoneOptions } from "@/server/services/tasks";

export const metadata: Metadata = {
  title: "New task",
  description: "Add a task to your GOAL-FORCE planner.",
};

export default async function NewTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string; goal_id?: string; milestone_id?: string; due_date?: string }>;
}) {
  const { user } = await requireProfile();
  const query = await searchParams;
  const returnTo = safeNextPath(query.return_to, "/today");
  const presetDueDate = query.due_date && isDateOnly(query.due_date) ? query.due_date : "";

  const [goals, milestones] = await Promise.all([listGoalOptions(user.id), listMilestoneOptions(user.id)]);

  const goalIds = new Set(goals.map((goal) => goal.id));
  const requestedGoal = query.goal_id && uuidSchema.safeParse(query.goal_id).success && goalIds.has(query.goal_id) ? query.goal_id : "";
  const matchingMilestone =
    query.milestone_id && uuidSchema.safeParse(query.milestone_id).success
      ? milestones.find((milestone) => milestone.id === query.milestone_id)
      : undefined;
  // A milestone implies its goal; only honour it when the goal is selectable.
  const goalId = requestedGoal || (matchingMilestone && goalIds.has(matchingMilestone.goal_id) ? matchingMilestone.goal_id : "");
  const milestoneId = matchingMilestone && matchingMilestone.goal_id === goalId ? matchingMilestone.id : "";

  return (
    <div className="grid gap-6">
      <div>
        <Link href={returnTo} className={buttonClasses("ghost", "sm", "-ml-2")}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Back
        </Link>
      </div>

      <PageHeader
        eyebrow="New task"
        title="What needs doing?"
        description="One clear action. Give it a date if timing matters, or leave it undated to pick up whenever you have room."
      />

      <TaskEditorForm
        mode="create"
        initial={{
          title: "",
          notes: "",
          priority: "medium",
          due_date: presetDueDate,
          estimate_minutes: "",
          recurrence_rule: null,
          goal_id: goalId,
          milestone_id: milestoneId,
        }}
        goals={goals.map((goal) => ({ id: goal.id, title: goal.title }))}
        milestones={milestones.map((milestone) => ({
          id: milestone.id,
          goal_id: milestone.goal_id,
          title: milestone.title,
        }))}
        returnTo={returnTo}
        cancelHref={returnTo}
      />
    </div>
  );
}
