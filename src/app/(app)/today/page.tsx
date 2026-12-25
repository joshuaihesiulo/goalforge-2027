import type { Metadata } from "next";
import Link from "next/link";
import {
  AlarmClock,
  ArrowRight,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  CircleDot,
  ListTodo,
  Plus,
  Sun,
} from "lucide-react";
import { PlannerNotices } from "@/components/tasks/PlannerNotices";
import { TaskItem } from "@/components/tasks/TaskItem";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import { addDays, formatDateLong, todayInTimeZone } from "@/lib/domain/dates";
import { requireProfile } from "@/server/auth";
import { listGoalTitles, listTasks } from "@/server/services/tasks";
import type { Task } from "@/lib/db/types";

export const metadata: Metadata = {
  title: "Today",
  description: "What needs your attention today: overdue tasks, due today and anything ready to pick up.",
};

function SectionHeading({
  id,
  icon,
  title,
  count,
  tone = "default",
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  count: number;
  tone?: "default" | "danger" | "muted";
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className={
          tone === "danger"
            ? "grid h-7 w-7 place-items-center rounded-lg bg-danger-soft text-danger"
            : tone === "muted"
              ? "grid h-7 w-7 place-items-center rounded-lg bg-sand text-muted"
              : "grid h-7 w-7 place-items-center rounded-lg bg-gold-soft text-ink"
        }
      >
        {icon}
      </span>
      <h2
        id={id}
        className={
          tone === "danger"
            ? "font-heading text-base font-bold text-danger"
            : tone === "muted"
              ? "font-heading text-base font-bold text-ink-soft"
              : "font-heading text-base font-bold text-ink"
        }
      >
        {title}
      </h2>
      <span className="rounded-full bg-sand px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">{count}</span>
    </div>
  );
}

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ task_deleted?: string; error?: string }>;
}) {
  const { user, profile } = await requireProfile();
  const query = await searchParams;
  const today = todayInTimeZone(profile.timezone);
  const [tasks, goalTitles] = await Promise.all([listTasks(user.id), listGoalTitles(user.id)]);

  const priorityRank = (task: Task) =>
    task.priority === "high" ? 0 : task.priority === "medium" ? 1 : 2;
  const byPriorityThenDate = (a: Task, b: Task) =>
    priorityRank(a) - priorityRank(b) ||
    (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31") ||
    a.title.localeCompare(b.title);

  const open = tasks.filter((task) => task.status !== "completed");
  const overdue = open
    .filter((task) => task.due_date !== null && task.due_date < today)
    .sort(byPriorityThenDate);
  const dueToday = open.filter((task) => task.due_date === today).sort(byPriorityThenDate);
  const anytime = open.filter((task) => task.due_date === null).sort(byPriorityThenDate);
  const completedToday = tasks.filter(
    (task) =>
      task.status === "completed" &&
      task.completed_at !== null &&
      todayInTimeZone(profile.timezone, new Date(task.completed_at)) === today,
  );
  const upcoming = open.filter((task) => task.due_date !== null && task.due_date > today);
  const nextSeven = upcoming.filter((task) => task.due_date! <= addDays(today, 7));

  const returnTo = "/today";
  const nothingOpen = overdue.length === 0 && dueToday.length === 0 && anytime.length === 0;

  function renderList(items: Task[]) {
    return (
      <div className="grid gap-2.5">
        {items.map((task) => (
          <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={formatDateLong(today)}
        title="Today"
        description="A short list for the day. Overdue tasks rise to the top so nothing slips quietly — adjust dates whenever life changes."
        actions={
          <>
            <Link href="/week" className={buttonClasses("outline", "md")}>
              <CalendarDays aria-hidden className="h-4 w-4" />
              Week
            </Link>
            <Link href={`/tasks/new?return_to=${encodeURIComponent(returnTo)}`} className={buttonClasses("primary", "md")}>
              <Plus aria-hidden className="h-4 w-4" />
              Add task
            </Link>
          </>
        }
      />

      <PlannerNotices deleted={query.task_deleted === "1"} error={query.error} returnTo={returnTo} />

      {/* Overdue */}
      {overdue.length > 0 ? (
        <section aria-labelledby="overdue-heading" className="rounded-card border border-danger/25 bg-danger-soft/40 p-4 sm:p-5">
          <SectionHeading
            id="overdue-heading"
            icon={<AlarmClock aria-hidden className="h-4 w-4" />}
            title="Overdue"
            count={overdue.length}
            tone="danger"
          />
          <p className="mt-2 text-[13px] leading-5 text-ink-soft">
            These were due before today. Complete them, or open the task menu to reschedule and keep moving.
          </p>
          <div className="mt-3.5">{renderList(overdue)}</div>
        </section>
      ) : null}

      {/* Due today */}
      <section aria-labelledby="today-heading" className="rounded-card border border-line bg-paper p-4 sm:p-5">
        <SectionHeading id="today-heading" icon={<Sun aria-hidden className="h-4 w-4" />} title="Due today" count={dueToday.length} />
        {dueToday.length > 0 ? (
          <div className="mt-3.5">{renderList(dueToday)}</div>
        ) : (
          <p className="mt-3 rounded-xl border border-dashed border-line-strong bg-sand/40 px-4 py-5 text-sm leading-6 text-muted">
            Nothing due today. Add a task, or pick something from Anytime below.
          </p>
        )}
      </section>

      {/* Anytime */}
      {anytime.length > 0 ? (
        <section aria-labelledby="anytime-heading" className="rounded-card border border-line bg-paper p-4 sm:p-5">
          <SectionHeading
            id="anytime-heading"
            icon={<CircleDot aria-hidden className="h-4 w-4" />}
            title="Anytime"
            count={anytime.length}
            tone="muted"
          />
          <p className="mt-2 text-[13px] leading-5 text-muted">
            No due date yet. Pick one up when you have a window, or open its menu to schedule it.
          </p>
          <div className="mt-3.5">{renderList(anytime)}</div>
        </section>
      ) : null}

      {nothingOpen ? (
        <EmptyState
          icon={<CheckCircle2 aria-hidden className="h-5 w-5" />}
          title={completedToday.length > 0 ? "All clear for today" : "Your day is a blank page"}
          description={
            completedToday.length > 0
              ? "Everything on today's list is done. Add something small if you have room, or look ahead to the week."
              : "Add a task with a due date for today, or start from a goal and let the plan suggest next steps."
          }
          action={
            <>
              <Link href={`/tasks/new?return_to=${encodeURIComponent(returnTo)}`} className={buttonClasses("primary", "md")}>
                <Plus aria-hidden className="h-4 w-4" />
                Add task
              </Link>
              <Link href="/goals" className={buttonClasses("outline", "md")}>
                View goals
              </Link>
            </>
          }
        />
      ) : null}

      {/* Completed today */}
      {completedToday.length > 0 ? (
        <section className="rounded-card border border-line bg-paper p-4 sm:p-5">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-success-soft text-success">
                <CheckCircle2 aria-hidden className="h-4 w-4" />
              </span>
              <h2 className="font-heading text-base font-bold text-ink">Completed today</h2>
              <span className="rounded-full bg-sand px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">
                {completedToday.length}
              </span>
              <span className="ml-auto text-[12.5px] font-bold text-muted group-open:hidden">Show</span>
              <span className="ml-auto hidden text-[12.5px] font-bold text-muted group-open:inline">Hide</span>
            </summary>
            <div className="mt-3.5">{renderList(completedToday)}</div>
          </details>
        </section>
      ) : null}

      {/* Looking ahead */}
      <section className="flex flex-col gap-4 rounded-card border border-line bg-sand/70 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ink text-gold">
            <CalendarRange aria-hidden className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-heading text-base font-bold text-ink">Looking ahead</h2>
            <p className="mt-0.5 text-sm leading-6 text-muted">
              {nextSeven.length === 0
                ? "Nothing else is due in the next seven days."
                : `${nextSeven.length} ${nextSeven.length === 1 ? "task is" : "tasks are"} due in the next seven days.`}{" "}
              {upcoming.length > nextSeven.length
                ? `Later on, ${upcoming.length - nextSeven.length} more ${upcoming.length - nextSeven.length === 1 ? "task is" : "tasks are"} scheduled.`
                : ""}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href="/week" className={buttonClasses("dark", "sm")}>
            <ListTodo aria-hidden className="h-3.5 w-3.5" />
            See the week
            <ArrowRight aria-hidden className="h-3.5 w-3.5" />
          </Link>
          <Link href="/month" className={buttonClasses("outline", "sm")}>
            Month view
          </Link>
        </div>
      </section>
    </div>
  );
}
