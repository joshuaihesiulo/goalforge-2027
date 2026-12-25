import type { Metadata } from "next";
import { Activity, BarChart3, Target, TrendingUp } from "lucide-react";
import { AdminNav } from "@/components/admin/AdminShared";
import { PageHeader, StatTile } from "@/components/ui/Layout";
import { requireAdmin } from "@/server/auth";
import { getAnalyticsReport } from "@/server/services/analytics-report";

export const metadata: Metadata = {
  title: "Analytics",
  description: "Aggregate product success metrics for GOAL-FORCE 2027.",
};

export default async function AdminAnalyticsPage() {
  await requireAdmin();
  const report = await getAnalyticsReport();

  const metrics = [
    { label: "Registration → onboarding", value: `${report.registrationToOnboardingRate}%`, hint: `${report.onboardedUsers} of ${report.totalUsers} profiles onboarded` },
    { label: "Created ≥1 goal", value: `${report.usersWithGoalRate}%`, hint: "Of registered users" },
    { label: "Saved an action plan", value: `${report.usersWithSavedPlanRate}%`, hint: "Plan applied to a goal" },
    { label: "Weekly active users", value: report.weeklyActiveUsers, hint: "Active in the last 7 days" },
    { label: "Repeat planning sessions", value: report.repeatPlanningSessions, hint: "Active on 2+ different days" },
    { label: "Tasks completed", value: report.tasksCompleted, hint: `${report.milestonesReached} milestones reached` },
    { label: "Weekly check-ins", value: report.weeklyCheckinsCompleted, hint: `${report.monthlyReviewsCompleted} monthly reviews` },
    { label: "AI success rate", value: `${report.aiSuccessRate}%`, hint: `Avg ${report.aiAverageLatencyMs} ms response time` },
    { label: "Paid conversion", value: `${report.paidConversionRate}%`, hint: `${report.retainedPaidUsers} retained paying users` },
    { label: "Refunds", value: report.refunds, hint: `${report.eventCount} analytics events recorded` },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Staff only"
        title="Product analytics"
        description="Aggregate PRD success metrics from event counters. Private goals, notes, check-ins and AI messages are never displayed here."
      />
      <AdminNav current="analytics" />

      <section aria-label="Primary success metrics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label="Goal → plan → action" value={`${report.usersWithSavedPlanRate}%`} hint="Primary success measure: saved a practical plan" />
        <StatTile label="Weekly active users" value={report.weeklyActiveUsers} hint="Last 7 days" />
        <StatTile label="Tasks completed" value={report.tasksCompleted} hint={`${report.milestonesReached} milestones reached`} />
        <StatTile label="AI success rate" value={`${report.aiSuccessRate}%`} hint={`Average ${report.aiAverageLatencyMs} ms`} />
      </section>

      <section aria-labelledby="analytics-all" className="rounded-card border border-line bg-paper">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <BarChart3 aria-hidden className="h-4 w-4 text-muted" />
          <h2 id="analytics-all" className="font-heading text-base font-bold text-ink">
            All PRD §13 metrics
          </h2>
        </div>
        {report.eventCount === 0 && report.totalUsers === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">
            No analytics recorded yet. Metrics appear as users register, plan and take action.
          </p>
        ) : (
          <dl className="grid gap-px bg-line sm:grid-cols-2">
            {metrics.map((metric) => (
              <div key={metric.label} className="flex items-start justify-between gap-4 bg-paper px-4 py-3.5 sm:px-5">
                <div>
                  <dt className="text-[13.5px] font-bold text-ink">{metric.label}</dt>
                  <dd className="mt-0.5 text-[12px] text-muted">{metric.hint}</dd>
                </div>
                <span className="shrink-0 font-heading text-lg font-extrabold tabular-nums text-ink">{metric.value}</span>
              </div>
            ))}
          </dl>
        )}
      </section>

      <div className="flex items-start gap-2.5 rounded-card border border-line bg-sand/70 p-4 text-[12.5px] leading-5 text-muted">
        <Activity aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
        <p className="flex items-start gap-2">
          <Target aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-strong" />
          <span>
            <strong className="font-bold text-ink">Primary success measure:</strong> the percentage of users who create a
            goal, save a practical plan and return to take action on it (tracked through <code>app_opened</code>,{" "}
            <code>plan_saved</code> and <code>task_completed</code>).
          </span>
        </p>
      </div>
      <p className="flex items-center gap-1.5 text-[12px] text-muted">
        <TrendingUp aria-hidden className="h-3.5 w-3.5" />
        Event counters are aggregated across the most recent 5,000 records per source.
      </p>
    </div>
  );
}
