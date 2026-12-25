import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Flag, Plus, Undo2 } from "lucide-react";
import { PlannerNotices } from "@/components/tasks/PlannerNotices";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import {
  addDays,
  formatDateShort,
  formatDateWithYear,
  formatWeekday,
  getWeekRange,
  isDateOnly,
  todayInTimeZone,
} from "@/lib/domain/dates";
import type { Milestone, Task } from "@/lib/db/types";
import { requireProfile } from "@/server/auth";
import { listGoalsWithMilestones } from "@/server/services/goals";
import { listGoalTitles, listTasks } from "@/server/services/tasks";

export const metadata: Metadata = {
  title: "Week",
  description: "Your week at a glance — tasks by day, carried-over items and anything unscheduled.",
};

export default async function WeekPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string; task_deleted?: string; error?: string }>;
}) {
  const { user, profile } = await requireProfile();
  const query = await searchParams;
  const today = todayInTimeZone(profile.timezone);
  const baseDate = query.start && isDateOnly(query.start) ? query.start : today;
  const { start, end } = getWeekRange(baseDate);
  const isThisWeek = today >= start && today <= end;
  const returnTo = isThisWeek ? "/week" : `/week?start=${start}`;

  const [tasks, goalTitles, goalsWithMilestones] = await Promise.all([
    listTasks(user.id),
    listGoalTitles(user.id),
    listGoalsWithMilestones(user.id),
  ]);

  const milestonesThisWeek: { milestone: Milestone; goalTitle: string; goalId: string }[] = [];
  for (const goal of goalsWithMilestones) {
    if (goal.deleted_at || goal.archived_at) continue;
    for (const milestone of goal.milestones) {
      if (milestone.due_date && milestone.due_date >= start && milestone.due_date <= end) {
        milestonesThisWeek.push({ milestone, goalTitle: goal.title, goalId: goal.id });
      }
    }
  }
  milestonesThisWeek.sort((a, b) => (a.milestone.due_date ?? "").localeCompare(b.milestone.due_date ?? ""));

  const days = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const open = tasks.filter((task) => task.status !== "completed");

  const carriedOver = open.filter((task) => task.due_date !== null && task.due_date < start);
  const weekTasks = tasks.filter((task) => task.due_date !== null && task.due_date >= start && task.due_date <= end);
  const byDay = new Map<string, Task[]>();
  for (const task of weekTasks) {
    const list = byDay.get(task.due_date!) ?? [];
    list.push(task);
    byDay.set(task.due_date!, list);
  }
  const undated = open.filter((task) => task.due_date === null);
  const completedThisWeek = tasks.filter(
    (task) =>
      task.status === "completed" &&
      task.completed_at !== null &&
      (() => {
        const day = todayInTimeZone(profile.timezone, new Date(task.completed_at));
        return day >= start && day <= end;
      })(),
  );

  const openThisWeek = weekTasks.filter((task) => task.status !== "completed").length;
  const totalThisWeek = weekTasks.length;
  const prevStart = addDays(start, -7);
  const nextStart = addDays(start, 7);

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Week view"
        title="Your week"
        description={`${formatDateWithYear(start)} – ${formatDateWithYear(end)} · tasks grouped by day so you can see where the pressure sits.`}
        actions={
          <>
            <Link href={`/tasks/new?return_to=${encodeURIComponent(returnTo)}`} className={buttonClasses("primary", "md")}>
              <Plus aria-hidden className="h-4 w-4" />
              Add task
            </Link>
          </>
        }
      />

      {/* Week switcher */}
      <nav aria-label="Choose week" className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Link href={`/week?start=${prevStart}`} className={buttonClasses("outline", "sm")} aria-label="Previous week">
            <ChevronLeft aria-hidden className="h-4 w-4" />
            Previous
          </Link>
          <Link href={`/week?start=${nextStart}`} className={buttonClasses("outline", "sm")} aria-label="Next week">
            Next
            <ChevronRight aria-hidden className="h-4 w-4" />
          </Link>
        </div>
        <div className="flex items-center gap-2">
          {isThisWeek ? (
            <Badge tone="gold">This week</Badge>
          ) : (
            <Link href="/week" className={buttonClasses("subtle", "sm")}>
              <CalendarDays aria-hidden className="h-3.5 w-3.5" />
              Jump to this week
            </Link>
          )}
          <span className="text-[12.5px] font-bold text-muted">
            {openThisWeek} open of {totalThisWeek} due this week
          </span>
        </div>
      </nav>

      <PlannerNotices deleted={query.task_deleted === "1"} error={query.error} returnTo={returnTo} />

      {totalThisWeek === 0 && milestonesThisWeek.length === 0 && carriedOver.length === 0 && undated.length === 0 ? (
        <EmptyState
          icon={<CalendarDays aria-hidden className="h-5 w-5" />}
          title="Nothing scheduled this week"
          description="Add a task with a date in this week, or browse the next one. Unscheduled tasks stay available every day."
          action={
            <Link href={`/tasks/new?return_to=${encodeURIComponent(returnTo)}`} className={buttonClasses("primary", "md")}>
              <Plus aria-hidden className="h-4 w-4" />
              Add a task
            </Link>
          }
        />
      ) : null}

      {/* Milestones due this week */}
      {milestonesThisWeek.length > 0 ? (
        <section className="rounded-card border border-line bg-paper p-4 sm:p-5" aria-labelledby="week-milestones">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-gold-soft text-ink">
                <Flag aria-hidden className="h-4 w-4" />
              </span>
              <h2 id="week-milestones" className="font-heading text-base font-bold text-ink">
                Milestones this week
              </h2>
            </div>
            <span className="rounded-full bg-sand px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">
              {milestonesThisWeek.length}
            </span>
          </div>
          <ul className="mt-3.5 grid gap-2.5">
            {milestonesThisWeek.map(({ milestone, goalTitle, goalId }) => (
              <li
                key={milestone.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-sand/40 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-ink">{milestone.title}</p>
                  <p className="text-[12.5px] text-muted">
                    <Link href={`/goals/${goalId}`} className="font-bold underline-offset-2 hover:underline">
                      {goalTitle}
                    </Link>
                    {" · "}
                    {formatDateShort(milestone.due_date!)}
                  </p>
                </div>
                <Badge tone={milestone.status === "completed" ? "success" : milestone.status === "paused" ? "warning" : "gold"}>
                  {milestone.status === "not_started" ? "Not started" : milestone.status === "in_progress" ? "In progress" : milestone.status === "paused" ? "Paused" : "Completed"}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Carried over */}
      {carriedOver.length > 0 ? (
        <section className="rounded-card border border-danger/25 bg-danger-soft/40 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-danger-soft text-danger">
              <Undo2 aria-hidden className="h-4 w-4" />
            </span>
            <h2 className="font-heading text-base font-bold text-danger">Carried over from earlier</h2>
            <span className="rounded-full bg-paper/70 px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-danger">
              {carriedOver.length}
            </span>
          </div>
          <p className="mt-2 text-[13px] leading-5 text-ink-soft">
            Still open from before {formatDateShort(start)}. Reschedule them into this week or tick them off.
          </p>
          <div className="mt-3.5 grid gap-2.5">
            {carriedOver.map((task) => (
              <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Days */}
      <div className="grid gap-3">
        {days.map((day) => {
          const dayTasks = byDay.get(day) ?? [];
          const isToday = day === today;
          const isPast = day < today;
          const isWeekend = formatWeekday(day) === "Saturday" || formatWeekday(day) === "Sunday";
          return (
            <section
              key={day}
              aria-labelledby={`day-${day}`}
              className={
                isToday
                  ? "rounded-card border-2 border-ink bg-paper p-4 sm:p-5"
                  : isWeekend
                    ? "rounded-card border border-line bg-sand/50 p-4 sm:p-5"
                    : "rounded-card border border-line bg-paper p-4 sm:p-5"
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={
                      isToday
                        ? "grid h-9 w-9 place-items-center rounded-lg bg-ink font-heading text-sm font-extrabold text-gold"
                        : isPast
                          ? "grid h-9 w-9 place-items-center rounded-lg bg-sand-deep font-heading text-sm font-extrabold text-muted"
                          : "grid h-9 w-9 place-items-center rounded-lg bg-gold-soft font-heading text-sm font-extrabold text-ink"
                    }
                    aria-hidden
                  >
                    {day.slice(8, 10)}
                  </span>
                  <h2 id={`day-${day}`} className="font-heading text-base font-bold text-ink">
                    {formatWeekday(day)}
                    <span className="ml-2 text-[13px] font-bold text-muted">{formatDateShort(day)}</span>
                  </h2>
                  {isToday ? <Badge tone="gold">Today</Badge> : null}
                </div>
                <span className="text-[12.5px] font-bold text-muted">
                  {dayTasks.length === 0
                    ? "Nothing due"
                    : `${dayTasks.filter((task) => task.status !== "completed").length} open · ${dayTasks.length} total`}
                </span>
              </div>

              {dayTasks.length > 0 ? (
                <div className="mt-3.5 grid gap-2.5">
                  {dayTasks.map((task) => (
                    <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-[13px] leading-5 text-muted">
                  A clear day.{" "}
                  <Link
                    href={`/tasks/new?due_date=${day}&return_to=${encodeURIComponent(returnTo)}`}
                    className="font-bold text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
                  >
                    Add a task for this day
                  </Link>
                </p>
              )}
            </section>
          );
        })}
      </div>

      {/* Unscheduled */}
      {undated.length > 0 ? (
        <section className="rounded-card border border-line bg-sand/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">Anytime this week</h2>
              <p className="mt-0.5 text-[13px] leading-5 text-muted">Open tasks without a due date — pick them up when there&apos;s room.</p>
            </div>
            <span className="rounded-full bg-paper px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">{undated.length}</span>
          </div>
          <div className="mt-3.5 grid gap-2.5">
            {undated.map((task) => (
              <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Completed this week */}
      {completedThisWeek.length > 0 ? (
        <section className="rounded-card border border-line bg-paper p-4 sm:p-5">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-success-soft text-success">
                <CheckCircle2 aria-hidden className="h-4 w-4" />
              </span>
              <h2 className="font-heading text-base font-bold text-ink">Completed this week</h2>
              <span className="rounded-full bg-sand px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">
                {completedThisWeek.length}
              </span>
              <span className="ml-auto text-[12.5px] font-bold text-muted group-open:hidden">Show</span>
              <span className="ml-auto hidden text-[12.5px] font-bold text-muted group-open:inline">Hide</span>
            </summary>
            <div className="mt-3.5 grid gap-2.5">
              {completedThisWeek.map((task) => (
                <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
              ))}
            </div>
          </details>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-sand/70 px-4 py-3.5">
        <Link href={`/week?start=${prevStart}`} className={buttonClasses("ghost", "sm")}>
          <ArrowLeft aria-hidden className="h-3.5 w-3.5" />
          Previous week
        </Link>
        <Link href="/month" className={buttonClasses("outline", "sm")}>
          See the month
        </Link>
        <Link href={`/week?start=${nextStart}`} className={buttonClasses("ghost", "sm")}>
          Next week
          <ArrowRight aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
