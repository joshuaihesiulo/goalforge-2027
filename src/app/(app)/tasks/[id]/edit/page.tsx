import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TaskEditorForm } from "@/components/tasks/TaskEditorForm";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { safeNextPath } from "@/lib/site-url";
import { requireProfile } from "@/server/auth";
import { listGoalOptions } from "@/server/services/goals";
import { getTask, listMilestoneOptions } from "@/server/services/tasks";

export const metadata: Metadata = {
  title: "Edit task",
  description: "Update a task's details, due date, priority or repeat rule.",
};

function withError(path: string, code: string): string {
  const [base, hash] = path.split("#");
  const [pathname, query = ""] = (base ?? path).split("?");
  const params = new URLSearchParams(query);
  params.set("error", code);
  return `${pathname}?${params.toString()}${hash ? `#${hash}` : ""}`;
}

export default async function EditTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ return_to?: string }>;
}) {
  const { user } = await requireProfile();
  const { id } = await params;
  const query = await searchParams;
  const returnTo = safeNextPath(query.return_to, "/today");

  const task = await getTask(user.id, id);
  if (!task) redirect(withError(returnTo, "task_missing"));

  const [goals, milestones] = await Promise.all([
    listGoalOptions(user.id, { includeCompleted: true, includeArchived: true }),
    listMilestoneOptions(user.id),
  ]);

  // Keep the task's own linked goal/milestone selectable even if it has since
  // been archived, completed or had its milestone removed.
  const goalOptions = goals.map((goal) => ({ id: goal.id, title: goal.title }));
  if (task.goal_id && !goalOptions.some((goal) => goal.id === task.goal_id)) {
    goalOptions.push({ id: task.goal_id, title: "Linked goal" });
  }
  const milestoneOptions = milestones.map((milestone) => ({
    id: milestone.id,
    goal_id: milestone.goal_id,
    title: milestone.title,
  }));

  return (
    <div className="grid gap-6">
      <div>
        <Link href={returnTo} className={buttonClasses("ghost", "sm", "-ml-2")}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Back
        </Link>
      </div>

      <PageHeader
        eyebrow="Edit task"
        title={task.title}
        description="Change the action, timing, priority or repeat. Updates apply right away."
      />

      <TaskEditorForm
        mode="edit"
        taskId={task.id}
        initial={{
          title: task.title,
          notes: task.notes,
          priority: task.priority,
          due_date: task.due_date ?? "",
          estimate_minutes: task.estimate_minutes === null ? "" : String(task.estimate_minutes),
          recurrence_rule: task.recurrence_rule,
          goal_id: task.goal_id ?? "",
          milestone_id: task.milestone_id ?? "",
        }}
        goals={goalOptions}
        milestones={milestoneOptions}
        returnTo={returnTo}
        cancelHref={returnTo}
      />
    </div>
  );
}
