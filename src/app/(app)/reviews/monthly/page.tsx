import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarRange, ChevronLeft, ChevronRight, NotebookPen } from "lucide-react";
import { CheckInHistory } from "@/components/reviews/CheckInHistory";
import { ReviewEditor } from "@/components/reviews/ReviewEditor";
import { ReviewStatsPanel } from "@/components/reviews/ReviewStatsPanel";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import {
  formatDateWithYear,
  formatMonthYear,
  formatTimestampInZone,
  todayInTimeZone,
} from "@/lib/domain/dates";
import {
  monthlyPeriodForMonthKey,
  nextMonthKey,
  previousMonthKey,
} from "@/lib/domain/periods";
import { requireProfile } from "@/server/auth";
import { checkAiQuota } from "@/server/services/ai-quota";
import { buildReviewStats, getCheckIn, listCheckIns } from "@/server/services/reviews";

export const metadata: Metadata = {
  title: "Monthly review",
  description: "Zoom out: completed goals, tasks that slipped and your next priorities for the month ahead.",
};

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function MonthlyReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { user, profile } = await requireProfile();
  const query = await searchParams;
  const today = todayInTimeZone(profile.timezone);
  const currentMonthKey = today.slice(0, 7);
  const defaultMonthKey = previousMonthKey(currentMonthKey);
  const requested =
    query.month && MONTH_KEY_RE.test(query.month) && query.month <= currentMonthKey
      ? query.month
      : defaultMonthKey;
  const monthKey = requested;
  const isDefault = monthKey === defaultMonthKey;
  const period = monthlyPeriodForMonthKey(monthKey);
  const prevKey = previousMonthKey(monthKey);
  const nextKey = nextMonthKey(monthKey);
  const canGoNext = nextKey <= currentMonthKey;

  const [checkIn, historyAll, stats, quota] = await Promise.all([
    getCheckIn(user.id, "monthly", period.start),
    listCheckIns(user.id, "monthly", 36),
    buildReviewStats(user.id, { start: period.start, end: period.end, asOf: today }),
    checkAiQuota("review_summary", user.id, profile.timezone),
  ]);

  const history = historyAll.filter((item) => item.period_start !== period.start);
  const completedLabel = checkIn?.completed_at
    ? formatTimestampInZone(checkIn.completed_at, profile.timezone)
    : null;
  const monthLabel = formatMonthYear(monthKey);

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Zoom out"
        title="Monthly review"
        description={`${formatDateWithYear(period.start)} – ${formatDateWithYear(period.end)} · See what moved, what slipped and what deserves your attention next.`}
        actions={
          <Link href="/reviews" className={buttonClasses("outline", "md")}>
            <NotebookPen aria-hidden className="h-4 w-4" />
            Weekly check-in
          </Link>
        }
      />

      <nav aria-label="Review type" className="flex flex-wrap gap-2">
        <Link href="/reviews" className={buttonClasses("outline", "sm")}>
          <NotebookPen aria-hidden className="h-3.5 w-3.5" />
          Weekly check-in
        </Link>
        <Link href="/reviews/monthly" aria-current="page" className={buttonClasses("dark", "sm")}>
          <CalendarRange aria-hidden className="h-3.5 w-3.5" />
          Monthly review
        </Link>
      </nav>

      {/* Month switcher */}
      <nav
        aria-label="Choose review month"
        className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-paper px-4 py-3"
      >
        <div className="flex items-center gap-1.5">
          <Link href={`/reviews/monthly?month=${prevKey}`} className={buttonClasses("outline", "sm")}>
            <ChevronLeft aria-hidden className="h-4 w-4" />
            {formatMonthYear(prevKey)}
          </Link>
          {canGoNext ? (
            <Link href={`/reviews/monthly?month=${nextKey}`} className={buttonClasses("outline", "sm")}>
              {formatMonthYear(nextKey)}
              <ChevronRight aria-hidden className="h-4 w-4" />
            </Link>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] font-bold text-muted">Reviewing {monthLabel}</span>
          {!isDefault ? (
            <Link href="/reviews/monthly" className={buttonClasses("subtle", "sm")}>
              Last month
            </Link>
          ) : null}
        </div>
      </nav>

      {isDefault ? (
        <Alert tone="info">
          Each month&apos;s review opens on the 1st for the month just ended. You&apos;re looking at {monthLabel} — write
          what you notice, and let the numbers refresh your memory.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        <ReviewEditor
          key={monthKey}
          kind="monthly"
          periodStart={period.start}
          periodEnd={period.end}
          periodLabel={monthLabel}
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

        <aside aria-label={`${monthLabel} in numbers`} className="grid gap-3">
          <div>
            <p className="eyebrow flex items-center gap-2 text-muted">
              <span aria-hidden className="h-0.5 w-5 bg-gold" />
              {monthLabel} in numbers
            </p>
            <h2 className="mt-1 font-heading text-xl font-extrabold text-ink">What the month added up to</h2>
          </div>
          <ReviewStatsPanel stats={stats} />
        </aside>
      </div>

      <section aria-labelledby="past-monthly-heading" className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow text-muted">Archive</p>
            <h2 id="past-monthly-heading" className="mt-1 font-heading text-xl font-extrabold text-ink">
              Earlier monthly reviews
            </h2>
          </div>
          <Link href="/reviews" className={buttonClasses("ghost", "sm")}>
            <ArrowLeft aria-hidden className="h-3.5 w-3.5" />
            Back to weekly check-ins
            <ArrowRight aria-hidden className="h-3.5 w-3.5" />
          </Link>
        </div>
        <CheckInHistory
          checkIns={history}
          timezone={profile.timezone}
          emptyText="No earlier monthly reviews yet. Pick a month above to look back on it."
        />
      </section>
    </div>
  );
}
