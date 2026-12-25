import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarRange, NotebookPen } from "lucide-react";
import { CheckInHistory } from "@/components/reviews/CheckInHistory";
import { ReviewEditor } from "@/components/reviews/ReviewEditor";
import { ReviewStatsPanel } from "@/components/reviews/ReviewStatsPanel";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import {
  formatDateWithYear,
  formatTimestampInZone,
  todayInTimeZone,
} from "@/lib/domain/dates";
import { weeklyPeriodFor } from "@/lib/domain/periods";
import { requireProfile } from "@/server/auth";
import { checkAiQuota } from "@/server/services/ai-quota";
import { buildReviewStats, getCheckIn, listCheckIns } from "@/server/services/reviews";

export const metadata: Metadata = {
  title: "Weekly check-in",
  description: "Reflect on your week: what went well, what was difficult and your next step.",
};

export default async function ReviewsPage() {
  const { user, profile } = await requireProfile();
  const today = todayInTimeZone(profile.timezone);
  const period = weeklyPeriodFor(today);

  const [checkIn, historyAll, stats, quota] = await Promise.all([
    getCheckIn(user.id, "weekly", period.start),
    listCheckIns(user.id, "weekly", 40),
    buildReviewStats(user.id, { start: period.start, end: period.end, asOf: today }),
    checkAiQuota("review_summary", user.id, profile.timezone),
  ]);

  const history = historyAll.filter((item) => item.period_start !== period.start);
  const completedLabel = checkIn?.completed_at
    ? formatTimestampInZone(checkIn.completed_at, profile.timezone)
    : null;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Reflect & adjust"
        title="Weekly check-in"
        description={`${formatDateWithYear(period.start)} – ${formatDateWithYear(period.end)} · A short, honest look at the week behind you and the one ahead. It's just for you.`}
        actions={
          <>
            <Link href="/reviews/monthly" className={buttonClasses("outline", "md")}>
              <CalendarRange aria-hidden className="h-4 w-4" />
              Monthly review
            </Link>
          </>
        }
      />

      <nav aria-label="Review type" className="flex flex-wrap gap-2">
        <Link href="/reviews" aria-current="page" className={buttonClasses("dark", "sm")}>
          <NotebookPen aria-hidden className="h-3.5 w-3.5" />
          Weekly check-in
        </Link>
        <Link href="/reviews/monthly" className={buttonClasses("outline", "sm")}>
          <CalendarRange aria-hidden className="h-3.5 w-3.5" />
          Monthly review
        </Link>
      </nav>

      <Alert tone="info">
        A fresh check-in opens every Monday, covering the week in progress. Your words save as a draft automatically, and
        your progress numbers are pulled from your own saved goals and tasks.
      </Alert>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        <ReviewEditor
          kind="weekly"
          periodStart={period.start}
          periodEnd={period.end}
          periodLabel={`Week of ${formatDateWithYear(period.start)}`}
          initial={{
            wentWell: checkIn?.went_well ?? "",
            wasDifficult: checkIn?.was_difficult ?? "",
            nextSteps: checkIn?.next_steps ?? "",
            aiSummary: checkIn?.ai_summary ?? null,
            completed: Boolean(checkIn?.completed_at),
          }}
          completedLabel={completedLabel}
          summaryQuota={
            quota.allowed
              ? { allowed: true }
              : { allowed: false, message: quota.message, upgrade: quota.upgrade }
          }
        />

        <aside aria-label="This week in numbers" className="grid gap-3">
          <div>
            <p className="eyebrow flex items-center gap-2 text-muted">
              <span aria-hidden className="h-0.5 w-5 bg-gold" />
              This week so far
            </p>
            <h2 className="mt-1 font-heading text-xl font-extrabold text-ink">The numbers behind the week</h2>
          </div>
          <ReviewStatsPanel stats={stats} />
        </aside>
      </div>

      <section aria-labelledby="past-checkins-heading" className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow text-muted">Look back</p>
            <h2 id="past-checkins-heading" className="mt-1 font-heading text-xl font-extrabold text-ink">
              Past weekly check-ins
            </h2>
          </div>
          <Link href="/reviews/monthly" className={buttonClasses("ghost", "sm")}>
            See monthly reviews
            <ArrowRight aria-hidden className="h-3.5 w-3.5" />
          </Link>
        </div>
        <CheckInHistory
          checkIns={history}
          timezone={profile.timezone}
          emptyText="No earlier weekly check-ins yet. This week's will be the first one in your archive."
        />
      </section>
    </div>
  );
}
