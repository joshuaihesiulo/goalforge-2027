import Link from "next/link";
import clsx from "clsx";
import { CalendarDays, Check, ChevronDown, Clock, Pencil, Repeat, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import type { Task } from "@/lib/db/types";
import { addDays, formatDateWithYear } from "@/lib/domain/dates";
import { describeRecurrenceRule } from "@/lib/domain/recurrence";
import { formatMinutes, priorityLabel, priorityTone } from "@/lib/format";
import {
  deleteTaskAction,
  rescheduleTaskAction,
  setTaskProgressStatusAction,
  toggleTaskCompleteAction,
} from "@/server/actions/tasks";

function dueLabel(task: Task, today: string): { label: string; tone: "neutral" | "warning" | "danger" | "outline" } {
  if (!task.due_date) return { label: "No due date", tone: "outline" };
  const completed = task.status === "completed";
  if (completed) return { label: formatDateWithYear(task.due_date), tone: "neutral" };
  if (task.due_date === today) return { label: "Due today", tone: "warning" };
  if (task.due_date === addDays(today, 1)) return { label: "Due tomorrow", tone: "neutral" };
  if (task.due_date < today) {
    return { label: `Overdue · ${formatDateWithYear(task.due_date)}`, tone: "danger" };
  }
  return { label: formatDateWithYear(task.due_date), tone: "neutral" };
}

function editHref(taskId: string, returnTo: string): string {
  return `/tasks/${taskId}/edit?return_to=${encodeURIComponent(returnTo)}`;
}

/**
 * One task with its completion control, badges, and a disclosure for
 * rescheduling, status, editing and confirmed deletion. Works without JS.
 */
export function TaskItem({
  task,
  today,
  returnTo,
  goalTitles,
}: {
  task: Task;
  today: string;
  returnTo: string;
  goalTitles?: Record<string, string>;
}) {
  const completed = task.status === "completed";
  const due = dueLabel(task, today);
  const goalTitle = task.goal_id ? goalTitles?.[task.goal_id] : undefined;

  return (
    <article
      className={clsx(
        "rounded-xl border bg-paper px-3.5 py-3.5 sm:px-4",
        completed ? "border-line/80" : "border-line",
      )}
    >
      <div className="flex items-start gap-3">
        <form action={toggleTaskCompleteAction.bind(null, task.id)} className="shrink-0">
          <input type="hidden" name="return_to" value={returnTo} />
          <button
            type="submit"
            aria-label={completed ? `Reopen task: ${task.title}` : `Complete task: ${task.title}`}
            title={completed ? "Reopen task" : "Mark complete"}
            className={clsx(
              "mt-0.5 grid h-7 w-7 place-items-center rounded-lg border-2 transition-colors",
              completed
                ? "border-success bg-success text-white hover:bg-success/90"
                : "border-line-strong bg-paper text-transparent hover:border-ink hover:text-ink",
            )}
          >
            <Check aria-hidden className="h-4 w-4" strokeWidth={3} />
          </button>
        </form>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
            <h3
              className={clsx(
                "min-w-0 text-[15px] font-bold leading-6 text-ink",
                completed && "text-muted line-through decoration-muted/60",
              )}
            >
              {task.title}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {!completed ? (
                <Badge tone={priorityTone(task.priority)}>{priorityLabel(task.priority)} priority</Badge>
              ) : null}
              <Badge tone={due.tone} icon={<CalendarDays aria-hidden className="h-3 w-3" />}>
                {due.label}
              </Badge>
            </div>
          </div>

          {task.notes ? (
            <p className="mt-1.5 whitespace-pre-line text-[13px] leading-5 text-muted">{task.notes}</p>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
            {goalTitle && task.goal_id ? (
              <Link
                href={`/goals/${task.goal_id}`}
                className="inline-flex items-center gap-1 font-bold text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink"
              >
                {goalTitle}
              </Link>
            ) : null}
            {task.recurrence_rule ? (
              <span className="inline-flex items-center gap-1">
                <Repeat aria-hidden className="h-3.5 w-3.5" />
                {describeRecurrenceRule(task.recurrence_rule)}
              </span>
            ) : null}
            {task.estimate_minutes ? (
              <span className="inline-flex items-center gap-1">
                <Clock aria-hidden className="h-3.5 w-3.5" />
                {formatMinutes(task.estimate_minutes)}
              </span>
            ) : null}
            {task.status === "in_progress" && !completed ? <Badge tone="gold">In progress</Badge> : null}
            {task.status === "paused" && !completed ? <Badge tone="warning">Paused</Badge> : null}
          </div>

          <details className="group mt-2.5">
            <summary className="inline-flex list-none items-center gap-1 rounded-md px-1 py-0.5 text-[12.5px] font-bold text-muted transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
              <ChevronDown aria-hidden className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
              Reschedule, edit or remove
            </summary>
            <div className="mt-2.5 grid gap-2.5 rounded-lg border border-line bg-sand/60 p-3">
              <div className="flex flex-wrap items-end gap-2">
                <form action={rescheduleTaskAction.bind(null, task.id)} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="return_to" value={returnTo} />
                  <label className="grid gap-1 text-[11.5px] font-bold text-muted">
                    Due date
                    <input
                      type="date"
                      name="due_date"
                      defaultValue={task.due_date ?? ""}
                      className="h-8 rounded-lg border border-line-strong bg-paper px-2.5 text-[13px] font-normal text-ink"
                    />
                  </label>
                  <button type="submit" className={buttonClasses("outline", "sm", "h-8")}>
                    Reschedule
                  </button>
                </form>

                {!completed ? (
                  <form action={setTaskProgressStatusAction.bind(null, task.id)} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="return_to" value={returnTo} />
                    <label className="grid gap-1 text-[11.5px] font-bold text-muted">
                      Status
                      <select
                        name="status"
                        defaultValue={task.status === "paused" || task.status === "in_progress" ? task.status : "not_started"}
                        className="h-8 rounded-lg border border-line-strong bg-paper px-2 text-[13px] font-normal text-ink"
                      >
                        <option value="not_started">Not started</option>
                        <option value="in_progress">In progress</option>
                        <option value="paused">Paused</option>
                      </select>
                    </label>
                    <button type="submit" className={buttonClasses("outline", "sm", "h-8")}>
                      Update status
                    </button>
                  </form>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
                <Link href={editHref(task.id, returnTo)} className={buttonClasses("ghost", "sm", "h-8")}>
                  <Pencil aria-hidden className="h-3.5 w-3.5" />
                  Edit task
                </Link>
                <ConfirmButton
                  title="Delete this task?"
                  description="This removes the task from your planner. If it repeats, future occurrences stop being created. This can't be undone."
                  confirmLabel="Delete task"
                  triggerLabel={
                    <>
                      <Trash2 aria-hidden className="h-3.5 w-3.5" />
                      Delete
                    </>
                  }
                  triggerVariant="ghost"
                  triggerClassName="h-8 text-danger hover:bg-danger-soft"
                  action={deleteTaskAction.bind(null, task.id, returnTo)}
                />
              </div>
            </div>
          </details>
        </div>
      </div>
    </article>
  );
}
