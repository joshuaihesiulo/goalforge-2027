import { AlertTriangle, CalendarDays, CheckCircle2, Flag, ListTodo, Target, TrendingUp } from "lucide-react";
import { Badge, ProgressBar } from "@/components/ui/Badge";
import { StatTile } from "@/components/ui/Layout";
import { formatDateWithYear } from "@/lib/domain/dates";
import type { ReviewStats } from "@/lib/domain/review-stats";

/**
 * Snapshot of the period's numbers, computed from the user's own saved
 * records. Shown beside the reflection so answers stay grounded in reality.
 */
export function ReviewStatsPanel({ stats }: { stats: ReviewStats }) {
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3">
        <StatTile
          label="Tasks done"
          value={stats.tasksCompletedInPeriod}
          hint={`${stats.tasksCompleted} completed all time`}
        />
        <StatTile
          label="Milestones done"
          value={stats.milestonesCompletedInPeriod}
          hint="In this period"
        />
        <StatTile
          label="Goals completed"
          value={stats.goalsCompletedInPeriod}
          hint="In this period"
        />
        <StatTile
          label="Active goals"
          value={stats.activeGoals}
          hint="Right now"
        />
      </div>

      <section className="rounded-card border border-line bg-paper p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-heading text-base font-bold text-ink">
          <Flag aria-hidden className="h-4 w-4 text-muted" />
          Top priorities at a glance
        </h3>
        {stats.topPriorities.length > 0 ? (
          <ul className="mt-3 grid gap-3">
            {stats.topPriorities.map((priority) => (
              <li key={priority.title}>
                <div className="flex items-center justify-between gap-2 text-[13.5px]">
                  <span className="min-w-0 truncate font-bold text-ink">{priority.title}</span>
                  <span className="shrink-0 font-heading text-xs font-extrabold tabular-nums text-ink">
                    {priority.percent}%
                  </span>
                </div>
                <ProgressBar value={priority.percent} label={`${priority.title} progress`} size="sm" className="mt-1.5" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[13px] leading-5 text-muted">
            No top priorities pinned right now. You can pin up to three on the Goals page.
          </p>
        )}
      </section>

      {stats.completedGoalTitles.length > 0 ? (
        <section className="rounded-card border border-success/25 bg-success-soft/40 p-4 sm:p-5">
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-success">
            <CheckCircle2 aria-hidden className="h-4 w-4" />
            Goals completed
          </h3>
          <ul className="mt-2 grid gap-1.5">
            {stats.completedGoalTitles.map((title, index) => (
              <li key={`${title}-${index}`} className="flex items-start gap-2 text-[13.5px] leading-6 text-ink-soft">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
                {title}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {stats.delayedTasks.length > 0 ? (
        <section className="rounded-card border border-line bg-paper p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <AlertTriangle aria-hidden className="h-4 w-4 text-warn" />
              Tasks that slipped
            </h3>
            <Badge tone="warning">{stats.delayedTasks.length}</Badge>
          </div>
          <p className="mt-1 text-[12.5px] leading-5 text-muted">
            Still open and past their due date. Decide whether to reschedule or let each one go.
          </p>
          <ul className="mt-3 grid gap-2">
            {stats.delayedTasks.map((task, index) => (
              <li
                key={`${task.title}-${index}`}
                className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg bg-sand/60 px-3 py-2 text-[13px]"
              >
                <span className="min-w-0 font-bold text-ink">{task.title}</span>
                <span className="inline-flex items-center gap-1 text-[12px] font-bold text-danger">
                  <CalendarDays aria-hidden className="h-3.5 w-3.5" />
                  Was due {formatDateWithYear(task.dueDate)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="flex items-start gap-2.5 rounded-card border border-line bg-paper p-4 text-[13px] leading-5 text-muted">
          <TrendingUp aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <p>No overdue tasks in your planner right now. Whatever you said you&apos;d do is either done or on schedule.</p>
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-card border border-line bg-sand/60 p-4 text-[12.5px] leading-5 text-muted">
        <Target aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
        <p>
          <ListTodo aria-hidden className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
          These numbers come straight from your saved goals, milestones and tasks for {formatDateWithYear(stats.periodStart)} –{" "}
          {formatDateWithYear(stats.periodEnd)}.
        </p>
      </div>
    </div>
  );
}
