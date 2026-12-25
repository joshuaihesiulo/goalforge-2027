import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Layers,
  Plus,
  Target,
} from "lucide-react";
import { PlannerNotices } from "@/components/tasks/PlannerNotices";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import {
  formatDateLong,
  formatMonthYear,
  formatWeekday,
  getMonthRange,
  getWeekRange,
  todayInTimeZone,
} from "@/lib/domain/dates";
import { monthGridDates, nextMonthKey, previousMonthKey } from "@/lib/domain/periods";
import type { Milestone, Task } from "@/lib/db/types";
import { requireProfile } from "@/server/auth";
import { listGoalsWithMilestones } from "@/server/services/goals";
import { listGoalTitles, listTasks } from "@/server/services/tasks";

export const metadata: Metadata = {
  title: "Month",
  description: "Your month at a glance — tasks by day, carried-over items and anything unscheduled.",
};

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const WEEKDAY_INITIALS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function MonthPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; task_deleted?: string; error?: string }>;
}) {
  const { user, profile } = await requireProfile();
  const query = await searchParams;
  const today = todayInTimeZone(profile.timezone);
  const currentMonthKey = today.slice(0, 7);
  const monthKey = query.month && MONTH_KEY_RE.test(query.month) ? query.month : currentMonthKey;
  const isCurrentMonth = monthKey === currentMonthKey;
  const { start, end } = getMonthRange(`${monthKey}-01`);
  const returnTo = isCurrentMonth ? "/month" : `/month?month=${monthKey}`;

  const [tasks, goalTitles, goalsWithMilestones] = await Promise.all([
    listTasks(user.id),
    listGoalTitles(user.id),
    listGoalsWithMilestones(user.id),
  ]);

  type MonthMarker = {
    date: string;
    kind: "goal" | "milestone";
    title: string;
    subtitle: string;
    status?: string;
    goalId: string;
  };
  const markers: MonthMarker[] = [];
  for (const goal of goalsWithMilestones) {
    if (goal.deleted_at || goal.archived_at) continue;
    if (goal.target_date && goal.target_date >= start && goal.target_date <= end) {
      markers.push({
        date: goal.target_date,
        kind: "goal",
        title: goal.title,
        subtitle: "Goal target date",
        status: goal.status,
        goalId: goal.id,
      });
    }
    for (const milestone of goal.milestones as Milestone[]) {
      if (milestone.due_date && milestone.due_date >= start && milestone.due_date <= end) {
        markers.push({
          date: milestone.due_date,
          kind: "milestone",
          title: milestone.title,
          subtitle: goal.title,
          status: milestone.status,
          goalId: goal.id,
        });
      }
    }
  }
  markers.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
  const markersByDay = new Map<string, MonthMarker[]>();
  for (const marker of markers) {
    const list = markersByDay.get(marker.date) ?? [];
    list.push(marker);
    markersByDay.set(marker.date, list);
  }

  const open = tasks.filter((task) => task.status !== "completed");
  const carriedOver = open.filter((task) => task.due_date !== null && task.due_date < start);
  const monthTasks = tasks.filter(
    (task) => task.due_date !== null && task.due_date >= start && task.due_date <= end,
  );
  const undated = open.filter((task) => task.due_date === null);

  const byDay = new Map<string, Task[]>();
  const openCountByDay = new Map<string, number>();
  for (const task of monthTasks) {
    const key = task.due_date!;
    const list = byDay.get(key) ?? [];
    list.push(task);
    byDay.set(key, list);
    if (task.status !== "completed") {
      openCountByDay.set(key, (openCountByDay.get(key) ?? 0) + 1);
    }
  }
  const dayKeys = [...byDay.keys()].sort();

  const completedThisMonth = monthTasks.filter((task) => task.status === "completed");
  const openThisMonth = monthTasks.filter((task) => task.status !== "completed").length;
  const totalThisMonth = monthTasks.length;

  const grid = monthGridDates(monthKey);
  const prevKey = previousMonthKey(monthKey);
  const nextKey = nextMonthKey(monthKey);

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Month view"
        title={formatMonthYear(monthKey)}
        description={`${openThisMonth} open of ${totalThisMonth} ${totalThisMonth === 1 ? "task" : "tasks"} scheduled this month. Tasks stay grouped by day so you can see the shape of the month.`}
        actions={
          <Link
            href={`/tasks/new?return_to=${encodeURIComponent(returnTo)}`}
            className={buttonClasses("primary", "md")}
          >
            <Plus aria-hidden className="h-4 w-4" />
            Add task
          </Link>
        }
      />

      {/* Month switcher */}
      <nav aria-label="Choose month" className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Link href={`/month?month=${prevKey}`} className={buttonClasses("outline", "sm")} aria-label="Previous month">
            <ChevronLeft aria-hidden className="h-4 w-4" />
            Previous
          </Link>
          <Link href={`/month?month=${nextKey}`} className={buttonClasses("outline", "sm")} aria-label="Next month">
            Next
            <ChevronRight aria-hidden className="h-4 w-4" />
          </Link>
        </div>
        <div className="flex items-center gap-2">
          {isCurrentMonth ? (
            <Badge tone="gold">This month</Badge>
          ) : (
            <Link href="/month" className={buttonClasses("subtle", "sm")}>
              <CalendarRange aria-hidden className="h-3.5 w-3.5" />
              Jump to this month
            </Link>
          )}
          <span className="text-[12.5px] font-bold text-muted">Today is {formatDateLong(today)}</span>
        </div>
      </nav>

      <PlannerNotices deleted={query.task_deleted === "1"} error={query.error} returnTo={returnTo} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="grid gap-5">
          {/* Goals, milestones and important deadlines */}
          {markers.length > 0 ? (
            <section className="rounded-card border border-line bg-paper p-4 sm:p-5" aria-labelledby="month-deadlines">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-gold-soft text-ink">
                    <Target aria-hidden className="h-4 w-4" />
                  </span>
                  <h2 id="month-deadlines" className="font-heading text-base font-bold text-ink">
                    Goals &amp; milestones this month
                  </h2>
                </div>
                <span className="rounded-full bg-sand px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">
                  {markers.length}
                </span>
              </div>
              <ul className="mt-3.5 grid gap-2.5">
                {markers.map((marker, index) => (
                  <li
                    key={`${marker.kind}-${marker.goalId}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-sand/40 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-[14px] font-bold text-ink">
                        {marker.kind === "goal" ? (
                          <Target aria-hidden className="h-3.5 w-3.5 shrink-0 text-gold-strong" />
                        ) : (
                          <Flag aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />
                        )}
                        {marker.title}
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-muted">
                        {formatDateLong(marker.date)} · {marker.kind === "goal" ? "Goal deadline" : "Milestone"} ·{" "}
                        <Link href={`/goals/${marker.goalId}`} className="font-bold underline-offset-2 hover:underline">
                          {marker.subtitle}
                        </Link>
                      </p>
                    </div>
                    {marker.status ? (
                      <Badge tone={marker.status === "completed" ? "success" : "gold"}>
                        {marker.status === "not_started" ? "Not started" : marker.status === "in_progress" ? "In progress" : marker.status === "paused" ? "Paused" : "Completed"}
                      </Badge>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Carried over */}
          {carriedOver.length > 0 ? (
            <section className="rounded-card border border-danger/25 bg-danger-soft/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-danger-soft text-danger">
                  <Layers aria-hidden className="h-4 w-4" />
                </span>
                <h2 className="font-heading text-base font-bold text-danger">Still open from earlier</h2>
                <span className="rounded-full bg-paper/70 px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-danger">
                  {carriedOver.length}
                </span>
              </div>
              <p className="mt-2 text-[13px] leading-5 text-ink-soft">
                These were due before {formatMonthYear(monthKey)} began. Reschedule them into this month or tick them off.
              </p>
              <div className="mt-3.5 grid gap-2.5">
                {carriedOver.map((task) => (
                  <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
                ))}
              </div>
            </section>
          ) : null}

          {/* Day groups */}
          {dayKeys.length > 0 ? (
            <div className="grid gap-3">
              {dayKeys.map((day) => {
                const dayTasks = byDay.get(day) ?? [];
                const isToday = day === today;
                const isPast = day < today;
                const weekend = formatWeekday(day) === "Saturday" || formatWeekday(day) === "Sunday";
                return (
                  <section
                    key={day}
                    id={`day-${day}`}
                    aria-labelledby={`day-heading-${day}`}
                    className={
                      isToday
                        ? "scroll-mt-24 rounded-card border-2 border-ink bg-paper p-4 sm:p-5"
                        : weekend
                          ? "scroll-mt-24 rounded-card border border-line bg-sand/50 p-4 sm:p-5"
                          : "scroll-mt-24 rounded-card border border-line bg-paper p-4 sm:p-5"
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-hidden
                          className={
                            isToday
                              ? "grid h-9 w-9 place-items-center rounded-lg bg-ink font-heading text-sm font-extrabold text-gold"
                              : isPast
                                ? "grid h-9 w-9 place-items-center rounded-lg bg-sand-deep font-heading text-sm font-extrabold text-muted"
                                : "grid h-9 w-9 place-items-center rounded-lg bg-gold-soft font-heading text-sm font-extrabold text-ink"
                          }
                        >
                          {day.slice(8, 10)}
                        </span>
                        <h2 id={`day-heading-${day}`} className="font-heading text-base font-bold text-ink">
                          {formatWeekday(day)}
                          <span className="ml-2 text-[13px] font-bold text-muted">{formatDateLong(day).replace(/^[A-Za-z]+,?\s*/, "")}</span>
                        </h2>
                        {isToday ? <Badge tone="gold">Today</Badge> : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[12.5px] font-bold text-muted">
                          {dayTasks.filter((task) => task.status !== "completed").length} open · {dayTasks.length} total
                        </span>
                        <Link
                          href={`/tasks/new?due_date=${day}&return_to=${encodeURIComponent(returnTo)}`}
                          className={buttonClasses("ghost", "sm", "h-8")}
                          aria-label={`Add a task for ${formatDateLong(day)}`}
                        >
                          <Plus aria-hidden className="h-3.5 w-3.5" />
                          Add
                        </Link>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-2.5">
                      {dayTasks.map((task) => (
                        <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : markers.length > 0 ? null : (
            <EmptyState
              icon={<CalendarRange aria-hidden className="h-5 w-5" />}
              title={carriedOver.length > 0 ? "Nothing scheduled inside this month yet" : `Nothing scheduled in ${formatMonthYear(monthKey)}`}
              description="Add a task with a date in this month, or open the week view to look day by day. Undated tasks stay available every day."
              action={
                <>
                  <Link
                    href={`/tasks/new?return_to=${encodeURIComponent(returnTo)}`}
                    className={buttonClasses("primary", "md")}
                  >
                    <Plus aria-hidden className="h-4 w-4" />
                    Add a task
                  </Link>
                  <Link href="/week" className={buttonClasses("outline", "md")}>
                    Open week view
                  </Link>
                </>
              }
            />
          )}

          {/* Completed this month */}
          {completedThisMonth.length > 0 ? (
            <section className="rounded-card border border-line bg-paper p-4 sm:p-5">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-success-soft text-success">
                    <CheckCircle2 aria-hidden className="h-4 w-4" />
                  </span>
                  <h2 className="font-heading text-base font-bold text-ink">Completed this month</h2>
                  <span className="rounded-full bg-sand px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">
                    {completedThisMonth.length}
                  </span>
                  <span className="ml-auto text-[12.5px] font-bold text-muted group-open:hidden">Show</span>
                  <span className="ml-auto hidden text-[12.5px] font-bold text-muted group-open:inline">Hide</span>
                </summary>
                <div className="mt-3.5 grid gap-2.5">
                  {completedThisMonth.map((task) => (
                    <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
                  ))}
                </div>
              </details>
            </section>
          ) : null}
        </div>

        {/* Side column: calendar + undated */}
        <aside className="grid gap-5">
          <section aria-labelledby="month-calendar-heading" className="rounded-card border border-line bg-paper p-4 sm:p-5">
            <h2 id="month-calendar-heading" className="font-heading text-base font-bold text-ink">
              {formatMonthYear(monthKey)} calendar
            </h2>
            <p className="mt-0.5 text-[12.5px] leading-5 text-muted">
              Markers: <strong className="font-bold text-ink">T</strong> open tasks,{" "}
              <strong className="font-bold text-ink">M</strong> milestones,{" "}
              <strong className="font-bold text-ink">G</strong> goal deadlines. Pick a day to jump to its tasks.
            </p>
            <div className="mt-3.5 grid grid-cols-7 gap-1 text-center" aria-hidden>
              {WEEKDAY_INITIALS.map((label) => (
                <span key={label} className="pb-1 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-muted">
                  {label.slice(0, 1)}
                </span>
              ))}
            </div>
            <ol className="grid grid-cols-7 gap-1" aria-label={`${formatMonthYear(monthKey)} days`}>
              {grid.map((day, index) => {
                if (!day) {
                  return <li key={`empty-${index}`} aria-hidden className="h-9 rounded-lg" />;
                }
                const count = openCountByDay.get(day) ?? 0;
                const dayTasks = byDay.get(day) ?? [];
                const dayMarkers = markersByDay.get(day) ?? [];
                const hasMilestone = dayMarkers.some((marker) => marker.kind === "milestone");
                const hasGoalDeadline = dayMarkers.some((marker) => marker.kind === "goal");
                const markerLabel = [hasGoalDeadline ? "G" : "", hasMilestone ? "M" : "", count > 0 ? "T" : ""]
                  .filter(Boolean)
                  .join(" ");
                const isToday = day === today;
                const isPast = day < today;
                const cellClass = isToday
                  ? "border-ink bg-ink text-gold"
                  : count > 0
                    ? "border-gold-strong/50 bg-gold-soft text-ink"
                    : isPast
                      ? "border-transparent bg-sand/50 text-muted"
                      : "border-transparent bg-sand text-ink-soft";
                const content = (
                  <>
                    <span className="font-heading text-[12.5px] font-extrabold tabular-nums">{Number(day.slice(8, 10))}</span>
                    {markerLabel ? (
                      <span
                        aria-hidden
                        className={
                          isToday
                            ? "mt-0.5 text-[8px] font-extrabold leading-none text-gold"
                            : "mt-0.5 text-[8px] font-extrabold leading-none text-ink"
                        }
                      >
                        {markerLabel}
                      </span>
                    ) : (
                      <span aria-hidden className="mt-0.5 h-1 w-1 rounded-full bg-transparent" />
                    )}
                  </>
                );
                return (
                  <li key={day}>
                    {dayTasks.length > 0 ? (
                      <a
                        href={`#day-${day}`}
                        aria-label={`${formatDateLong(day)}: ${dayTasks.length} ${dayTasks.length === 1 ? "task" : "tasks"}${dayMarkers.length ? `, ${dayMarkers.length} goal or milestone deadline${dayMarkers.length === 1 ? "" : "s"}` : ""}`}
                        className={`flex h-9 flex-col items-center justify-center rounded-lg border text-center transition-colors hover:border-ink ${cellClass}`}
                      >
                        {content}
                      </a>
                    ) : (
                      <span
                        className={`flex h-9 flex-col items-center justify-center rounded-lg border text-center ${cellClass}`}
                        aria-label={`${formatDateLong(day)}: no tasks${dayMarkers.length ? `, ${dayMarkers.length} goal or milestone deadline${dayMarkers.length === 1 ? "" : "s"}` : ""}`}
                      >
                        {content}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3.5">
              <Link href={`/week?start=${getWeekRange(today).start}`} className={buttonClasses("outline", "sm")}>
                This week
              </Link>
              <Link href="/today" className={buttonClasses("outline", "sm")}>
                Today
              </Link>
            </div>
          </section>

          {undated.length > 0 ? (
            <section className="rounded-card border border-line bg-sand/60 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-base font-bold text-ink">Anytime</h2>
                <span className="rounded-full bg-paper px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">
                  {undated.length}
                </span>
              </div>
              <p className="mt-0.5 text-[12.5px] leading-5 text-muted">
                Open tasks with no due date — pick one up when there&apos;s room.
              </p>
              <div className="mt-3 grid gap-2.5">
                {undated.map((task) => (
                  <TaskItem key={task.id} task={task} today={today} returnTo={returnTo} goalTitles={goalTitles} />
                ))}
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
