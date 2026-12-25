import Link from "next/link";
import clsx from "clsx";
import { CalendarDays, Flag, Lock } from "lucide-react";
import { Badge, ProgressBar } from "@/components/ui/Badge";
import type { Goal, Milestone } from "@/lib/db/types";
import { categoryLabel } from "@/lib/domain/categories";
import { formatDateWithYear } from "@/lib/domain/dates";
import { computeGoalProgress } from "@/lib/domain/progress";
import { goalStatusLabel, goalStatusTone, priorityLabel, priorityTone } from "@/lib/format";

export interface GoalCardGoal extends Goal {
  milestones: Pick<Milestone, "id" | "status">[];
}

/** Compact goal summary used on the goals list and home dashboard. */
export function GoalCard({
  goal,
  today,
  featured = false,
  className,
}: {
  goal: GoalCardGoal;
  today: string;
  featured?: boolean;
  className?: string;
}) {
  const progress = computeGoalProgress(goal, goal.milestones);
  const overdue = Boolean(goal.target_date && goal.target_date < today && goal.status !== "completed" && !goal.archived_at);
  const progressDetail =
    progress.mode === "manual"
      ? goal.manual_target !== null
        ? `${Number(goal.manual_current).toLocaleString("en-NG")} of ${Number(goal.manual_target).toLocaleString("en-NG")} ${goal.manual_unit || ""}`.trim()
        : "Manual progress"
      : progress.totalMilestones > 0
        ? `${progress.completedMilestones} of ${progress.totalMilestones} milestones`
        : "No milestones yet";

  return (
    <article
      className={clsx(
        "group relative flex h-full flex-col rounded-card border bg-paper p-4 transition-colors sm:p-5",
        featured ? "border-ink" : "border-line hover:border-line-strong",
        goal.archived_at && "bg-sand/50",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={goalStatusTone(goal.status)}>{goalStatusLabel(goal.status)}</Badge>
        <Badge tone={priorityTone(goal.priority)}>{priorityLabel(goal.priority)}</Badge>
        {goal.is_top_priority && goal.status !== "completed" ? (
          <Badge tone="dark" icon={<Lock aria-hidden className="h-3 w-3 text-gold" />}>
            Top priority
          </Badge>
        ) : null}
        {goal.archived_at ? <Badge tone="outline">Archived</Badge> : null}
      </div>

      <p className="mt-3 text-[11.5px] font-extrabold uppercase tracking-[0.1em] text-muted">
        {categoryLabel(goal.category, goal.custom_category)}
      </p>
      <h3 className="mt-1 font-heading text-[17px] font-bold leading-snug text-ink">
        <Link href={`/goals/${goal.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
          {goal.title}
        </Link>
      </h3>
      {goal.target_outcome ? (
        <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-5 text-muted">{goal.target_outcome}</p>
      ) : null}

      <div className="mt-auto grid gap-2 pt-4">
        <ProgressBar value={progress.percent} label={`${goal.title} progress`} size="sm" showValue />
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] text-muted">
          <span>{progressDetail}</span>
          {goal.target_date ? (
            <span className={clsx("inline-flex items-center gap-1 font-bold", overdue ? "text-danger" : "text-muted")}>
              <CalendarDays aria-hidden className="h-3.5 w-3.5" />
              {overdue ? "Was due " : "Target "}
              {formatDateWithYear(goal.target_date)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <Flag aria-hidden className="h-3.5 w-3.5" />
              Open-ended
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
