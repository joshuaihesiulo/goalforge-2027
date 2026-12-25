import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  CircleDot,
  ListTodo,
  NotebookPen,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
} from "lucide-react";
import { GoalCard } from "@/components/goals/GoalCard";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Alert } from "@/components/ui/Alert";
import { Badge, ProgressBar } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState, PageHeader, StatTile } from "@/components/ui/Layout";
import {
  addDays,
  formatDateLong,
  formatDateShort,
  formatTimestampInZone,
  todayInTimeZone,
} from "@/lib/domain/dates";
import { weeklyPeriodFor } from "@/lib/domain/periods";
import { priorityRank, statusRank } from "@/lib/format";
import { averageProgress, computeGoalProgress } from "@/lib/domain/progress";
import { requireProfile } from "@/server/auth";
import { getCheckIn } from "@/server/services/reviews";
import { listGoalsWithMilestones } from "@/server/services/goals";
import { listNotifications } from "@/server/services/notifications";
import { listGoalTitles, listTasks } from "@/server/services/tasks";

export const metadata: Metadata = {
  title: "Home",
  description: "Your daily dashboard: what matters today, top priorities and your week at a glance.",
};

const NOTIFICATION_ICON: Record<string, typeof Bell> = {
  due_task: ListTodo,
  weekly_checkin: NotebookPen,
  monthly_review: CalendarRange,
  system: Bell,
  entitlement: Sparkles,
};

function firstName(displayName: string, email: string): string {
  const source = displayName.trim() || email.split("@")[0] || "there";
  return source.split(/\s+/)[0] || "there";
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ password?: string; welcome?: string }>;
}) {
  const { user, profile } = await requireProfile();
  const query = await searchParams;
  const today = todayInTimeZone(profile.timezone);
  const week = weeklyPeriodFor(today);
  const weekAgo = addDays(today, -6);

  const [goals, tasks, goalTitles, notifications, weeklyCheckIn] = await Promise.all([
    listGoalsWithMilestones(user.id),
    listTasks(user.id),
    listGoalTitles(user.id),
    listNotifications(user.id, 4),
    getCheckIn(user.id, "weekly", week.start),
  ]);

  const activeGoals = goals.filter((goal) => goal.archived_at === null);
  const openGoals = activeGoals.filter((goal) => goal.status !== "completed");
  const completedGoals = activeGoals.filter((goal) => goal.status === "completed");

  const openTasks = tasks.filter((task) => task.status !== "completed");
  const overdueTasks = openTasks.filter((task) => task.due_date !== null && task.due_date < today);
  const dueToday = openTasks.filter((task) => task.due_date === today);
  const sortByPriority = (a: (typeof openTasks)[number], b: (typeof openTasks)[number]) =>
    priorityRank(a.priority) - priorityRank(b.priority) ||
    (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31") ||
    a.title.localeCompare(b.title);
  const nextThreeActions = [
    ...[...overdueTasks].sort(sortByPriority),
    ...[...dueToday].sort(sortByPriority),
    ...[...openTasks.filter((task) => task.due_date === null || task.due_date > today)].sort(sortByPriority),
  ].slice(0, 3);
  const focusTasks = nextThreeActions;

  // Aggregate progress snapshot + upcoming deadlines (next 14 days)
  const horizon = addDays(today, 14);
  const progressByGoal = openGoals.map((goal) =>
    computeGoalProgress(goal, goal.milestones),
  );
  const overallProgress = averageProgress(progressByGoal.map((p) => p.percent));
  const milestonesReached = activeGoals.reduce(
    (sum, goal) => sum + goal.milestones.filter((m) => m.status === "completed").length,
    0,
  );
  type Deadline = { date: string; kind: "task" | "milestone" | "goal"; title: string; detail: string; href: string };
  const deadlines: Deadline[] = [
    ...openTasks
      .filter((task) => task.due_date !== null && task.due_date <= horizon)
      .map((task) => ({
        date: task.due_date!,
        kind: "task" as const,
        title: task.title,
        detail: task.due_date! < today ? "Overdue task" : "Task due",
        href: "/today",
      })),
    ...activeGoals.flatMap((goal) => [
      ...(goal.target_date && goal.target_date >= today && goal.target_date <= horizon
        ? [{ date: goal.target_date, kind: "goal" as const, title: goal.title, detail: "Goal deadline", href: `/goals/${goal.id}` }]
        : []),
      ...goal.milestones
        .filter((m) => m.status !== "completed" && m.due_date && m.due_date >= today && m.due_date <= horizon)
        .map((m) => ({
          date: m.due_date!,
          kind: "milestone" as const,
          title: m.title,
          detail: goal.title,
          href: `/goals/${goal.id}`,
        })),
    ]),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const upcomingDeadlines = deadlines.slice(0, 6);
  const doneLast7 = tasks.filter(
    (task) =>
      task.status === "completed" &&
      task.completed_at !== null &&
      todayInTimeZone(profile.timezone, new Date(task.completed_at)) >= weekAgo &&
      todayInTimeZone(profile.timezone, new Date(task.completed_at)) <= today,
  );

  const topPriorities = openGoals
    .filter((goal) => goal.is_top_priority)
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority))
    .slice(0, 3);
  const highlightGoals = (
    topPriorities.length > 0
      ? topPriorities
      : [...openGoals].sort((a, b) => {
          const s = statusRank(a.status) - statusRank(b.status);
          if (s !== 0) return s;
          const p = priorityRank(a.priority) - priorityRank(b.priority);
          return p !== 0 ? p : b.created_at.localeCompare(a.created_at);
        })
  ).slice(0, 3);

  const weeklyDone = Boolean(weeklyCheckIn?.completed_at);
  const unreadCount = notifications.filter((notification) => notification.read_at === null).length;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={formatDateLong(today)}
        title={`Welcome back, ${firstName(profile.display_name, profile.email)}.`}
        description="Here's what matters most today. Pick one meaningful step and let the rest wait its turn."
        actions={
          <>
            <Link href="/goals/new" className={buttonClasses("outline", "md")}>
              <Target aria-hidden className="h-4 w-4" />
              New goal
            </Link>
            <Link href="/tasks/new?return_to=%2Fhome" className={buttonClasses("primary", "md")}>
              <Plus aria-hidden className="h-4 w-4" />
              Add task
            </Link>
          </>
        }
      />

      {query.password === "updated" ? (
        <Alert tone="success">Password updated. Use your new password the next time you log in on another device.</Alert>
      ) : null}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          label="Active goals"
          value={openGoals.length}
          hint={completedGoals.length > 0 ? `${completedGoals.length} completed` : "Keep it to a focused few"}
        />
        <StatTile
          label="Open tasks"
          value={openTasks.length}
          hint={overdueTasks.length > 0 ? `${overdueTasks.length} overdue` : "Nothing overdue"}
        />
        <StatTile
          label="Due today"
          value={dueToday.length}
          hint={overdueTasks.length > 0 ? `${overdueTasks.length} carried over` : "For today"}
        />
        <StatTile
          label="Done in 7 days"
          value={doneLast7.length}
          hint="Tasks completed"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="grid gap-5">
          {/* Today's focus */}
          <section aria-labelledby="home-focus-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
                  <Sun aria-hidden className="h-4 w-4" />
                </span>
                <div>
                  <h2 id="home-focus-heading" className="font-heading text-lg font-bold text-ink">
                    Your next 3 actions
                  </h2>
                  <p className="mt-0.5 text-sm leading-6 text-muted">
                    {nextThreeActions.length > 0
                      ? `${dueToday.length} due today${overdueTasks.length > 0 ? ` · ${overdueTasks.length} overdue` : ""}. Pick one meaningful step to start.`
                      : "Nothing needs your attention right now."}
                  </p>
                </div>
              </div>
              <Link href="/today" className={buttonClasses("outline", "sm")}>
                Open Today
                <ArrowRight aria-hidden className="h-3.5 w-3.5" />
              </Link>
            </div>

            {focusTasks.length > 0 ? (
              <div className="mt-4 grid gap-2.5">
                {focusTasks.map((task) => (
                  <TaskItem key={task.id} task={task} today={today} returnTo="/home" goalTitles={goalTitles} />
                ))}
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-2 rounded-xl border border-dashed border-line-strong bg-sand/40 px-4 py-4 text-sm leading-6 text-muted sm:flex-row sm:items-center sm:justify-between">
                <span>
                  A clear day. {openTasks.length > 0 ? `${openTasks.length} open ${openTasks.length === 1 ? "task is" : "tasks are"} waiting elsewhere in your planner.` : "Add a small task if something's on your mind."}
                </span>
                <Link href="/today" className="shrink-0 text-[13px] font-bold text-ink underline underline-offset-2">
                  Browse today&apos;s list
                </Link>
              </div>
            )}
          </section>

          {/* Goals */}
          <section aria-labelledby="home-goals-heading" className="grid gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow flex items-center gap-2 text-muted">
                  <span aria-hidden className="h-0.5 w-5 bg-gold" />
                  {topPriorities.length > 0 ? "Top priorities" : "Your goals"}
                </p>
                <h2 id="home-goals-heading" className="mt-1 font-heading text-xl font-extrabold text-ink">
                  {topPriorities.length > 0 ? "Pinned first" : "What you're working toward"}
                </h2>
              </div>
              <Link href="/goals" className={buttonClasses("ghost", "sm")}>
                All goals
                <ArrowRight aria-hidden className="h-3.5 w-3.5" />
              </Link>
            </div>

            {highlightGoals.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {highlightGoals.map((goal) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    today={today}
                    featured={goal.is_top_priority && goal.status !== "completed"}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Target aria-hidden className="h-5 w-5" />}
                title="No active goals yet"
                description="Start with one meaningful outcome. Describe it in your own words, pick a starter template, or write it yourself — every detail stays editable."
                action={
                  <Link href="/goals/new" className={buttonClasses("primary", "md")}>
                    <Plus aria-hidden className="h-4 w-4" />
                    Create your first goal
                  </Link>
                }
              />
            )}
          </section>
        </div>

        {/* Side column */}
        <div className="grid gap-5">
          {/* Small progress snapshot */}
          <section aria-labelledby="home-progress-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 id="home-progress-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <TrendingUp aria-hidden className="h-4 w-4 text-muted" />
                Progress snapshot
              </h2>
              <Link href="/reviews" className="text-[12.5px] font-bold text-ink underline underline-offset-2">
                Review
              </Link>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="text-[13px] text-muted">Average across {openGoals.length} active {openGoals.length === 1 ? "goal" : "goals"}</span>
              <span className="font-heading text-xl font-extrabold tabular-nums text-ink">{overallProgress}%</span>
            </div>
            <ProgressBar value={overallProgress} label="Average progress across active goals" showValue={false} />
            <p className="mt-2.5 text-[12.5px] leading-5 text-muted">
              {milestonesReached} milestone{milestonesReached === 1 ? "" : "s"} reached · {doneLast7.length} task{doneLast7.length === 1 ? "" : "s"} done in 7 days
            </p>
          </section>

          {/* Upcoming deadlines */}
          <section aria-labelledby="home-deadlines-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 id="home-deadlines-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <CalendarRange aria-hidden className="h-4 w-4 text-muted" />
                Upcoming deadlines
              </h2>
              <Link href="/month" className="text-[12.5px] font-bold text-ink underline underline-offset-2">
                Month view
              </Link>
            </div>
            {upcomingDeadlines.length > 0 ? (
              <ul className="mt-3.5 grid gap-2">
                {upcomingDeadlines.map((deadline, index) => (
                  <li key={`${deadline.kind}-${deadline.href}-${deadline.date}-${index}`} className="rounded-xl border border-line bg-sand/40 px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={deadline.href} className="truncate text-[13.5px] font-bold text-ink hover:underline">
                        {deadline.title}
                      </Link>
                      <span className="shrink-0 text-[11.5px] font-bold text-muted">{formatDateShort(deadline.date)}</span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted">{deadline.detail}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3.5 text-[13px] leading-5 text-muted">
                No task, milestone or goal deadline in the next 14 days.
              </p>
            )}
          </section>

          {/* Weekly check-in */}
          <section
            aria-labelledby="home-checkin-heading"
            className={
              weeklyDone
                ? "rounded-card border border-line bg-paper p-5 sm:p-6"
                : "rounded-card border border-ink bg-paper p-5 sm:p-6"
            }
          >
            <div className="flex items-start gap-3">
              <span
                className={
                  weeklyDone
                    ? "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-success-soft text-success"
                    : "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold text-ink"
                }
              >
                {weeklyDone ? <CheckCircle2 aria-hidden className="h-4 w-4" /> : <NotebookPen aria-hidden className="h-4 w-4" />}
              </span>
              <div className="min-w-0">
                <p className="eyebrow text-muted">Weekly check-in</p>
                <h2 id="home-checkin-heading" className="mt-1 font-heading text-lg font-bold leading-snug text-ink">
                  {weeklyDone ? "This week's check-in is done" : "How did this week go?"}
                </h2>
                <p className="mt-1 text-[13.5px] leading-6 text-muted">
                  {formatDateShort(week.start)} – {formatDateShort(week.end)}
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted">
              {weeklyDone
                ? "Take a moment to revisit what you wrote, or look ahead to next week. You can update your answers any time."
                : "A few minutes to note what went well, what was difficult and your next step. It's just for you."}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link href="/reviews" className={buttonClasses(weeklyDone ? "outline" : "primary", "md")}>
                {weeklyDone ? "View check-in" : "Start check-in"}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
              <Link href="/reviews/monthly" className={buttonClasses("ghost", "sm")}>
                Monthly review
              </Link>
            </div>
          </section>

          {/* Recent notifications */}
          <section aria-labelledby="home-notifications-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 id="home-notifications-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <Bell aria-hidden className="h-4 w-4 text-muted" />
                Notifications
              </h2>
              <div className="flex items-center gap-2">
                {unreadCount > 0 ? <Badge tone="gold">{unreadCount} new</Badge> : null}
                <Link href="/notifications" className="text-[12.5px] font-bold text-ink underline underline-offset-2">
                  View all
                </Link>
              </div>
            </div>
            {notifications.length > 0 ? (
              <ul className="mt-3.5 grid gap-2">
                {notifications.map((notification) => {
                  const Icon = NOTIFICATION_ICON[notification.kind] ?? Bell;
                  const unread = notification.read_at === null;
                  return (
                    <li
                      key={notification.id}
                      className={
                        unread
                          ? "rounded-xl border border-gold-strong/40 bg-gold-soft/60 px-3.5 py-3"
                          : "rounded-xl border border-line bg-sand/40 px-3.5 py-3"
                      }
                    >
                      <div className="flex items-start gap-2.5">
                        <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13.5px] font-bold leading-5 text-ink">
                            {notification.link ? (
                              <Link href={notification.link} className="hover:underline">
                                {notification.title}
                              </Link>
                            ) : (
                              notification.title
                            )}
                          </p>
                          <p className="mt-0.5 text-[12px] text-muted">
                            {formatTimestampInZone(notification.created_at, profile.timezone)}
                          </p>
                        </div>
                        {unread ? <span aria-label="Unread" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold-strong" /> : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3.5 rounded-xl border border-dashed border-line-strong bg-sand/40 px-4 py-5 text-center text-[13px] leading-5 text-muted">
                No notifications yet. Reminders about due tasks, weekly check-ins and monthly reviews will appear here.
              </p>
            )}
          </section>

          {/* AI Guide prompt */}
          <section className="rounded-card border border-ink bg-ink p-5 text-white sm:p-6">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-gold text-ink">
              <Sparkles aria-hidden className="h-4 w-4" />
            </span>
            <h2 className="mt-3 font-heading text-lg font-bold text-white">Stuck or planning ahead?</h2>
            <p className="mt-1 text-sm leading-6 text-white/70">
              The AI Guide works from your own saved goals, tasks and reviews to help you choose a next step. Suggestions are
              clearly framed — you decide what fits.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/guide" className={buttonClasses("primary", "sm")}>
                Ask the AI Guide
                <ArrowRight aria-hidden className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/week"
                className={buttonClasses("outline", "sm", "border-white/25 bg-transparent text-white hover:bg-white/10")}
              >
                <CalendarDays aria-hidden className="h-3.5 w-3.5" />
                Plan the week
              </Link>
            </div>
          </section>

          {/* Quick tip */}
          <div className="flex items-start gap-2.5 rounded-card border border-line bg-sand/70 p-4 text-[13px] leading-5 text-muted">
            <TrendingUp aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
            <p>
              {topPriorities.length === 0 && openGoals.length > 0 ? (
                <>
                  Pin up to three goals as top priorities on the{" "}
                  <Link href="/goals" className="font-bold text-ink underline underline-offset-2">
                    Goals page
                  </Link>{" "}
                  so your most important work stays front and centre.
                </>
              ) : overdueTasks.length > 0 ? (
                <>
                  Overdue tasks aren&apos;t failures — they&apos;re information.{" "}
                  <Link href="/today" className="font-bold text-ink underline underline-offset-2">
                    Reschedule what no longer fits
                  </Link>{" "}
                  and keep the list honest.
                </>
              ) : (
                <>
                  Making progress?{" "}
                  <Link href="/goals" className="font-bold text-ink underline underline-offset-2">
                    Log a milestone or update a goal&apos;s progress
                  </Link>{" "}
                  so your reviews reflect the real picture.
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Footer quick links */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-sand/70 px-4 py-3.5">
        <p className="flex items-center gap-2 text-[13px] font-bold text-ink-soft">
          <CircleDot aria-hidden className="h-3.5 w-3.5 text-gold-strong" />
          Looking for something else?
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Link href="/week" className={buttonClasses("ghost", "sm", "h-8")}>
            <CalendarDays aria-hidden className="h-3.5 w-3.5" />
            Week
          </Link>
          <Link href="/month" className={buttonClasses("ghost", "sm", "h-8")}>
            <CalendarRange aria-hidden className="h-3.5 w-3.5" />
            Month
          </Link>
          <Link href="/reviews" className={buttonClasses("ghost", "sm", "h-8")}>
            <NotebookPen aria-hidden className="h-3.5 w-3.5" />
            Reviews
          </Link>
          <Link href="/settings" className={buttonClasses("ghost", "sm", "h-8")}>
            <Settings aria-hidden className="h-3.5 w-3.5" />
            Settings
          </Link>
        </div>
      </div>
    </div>
  );
}
