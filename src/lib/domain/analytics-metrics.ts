/** Pure PRD §13 success-metric computation. Never receives private note text. */

export interface AnalyticsEventRow {
  user_id: string | null;
  event: string;
  created_at: string;
}

export interface AiGenerationRow {
  user_id: string;
  status: string;
  latency_ms: number | null;
  created_at: string;
}

export interface PaymentRow {
  user_id: string | null;
  status: string;
  amount_minor: number | null;
  paid_at: string | null;
  created_at: string;
}

export interface ProfileMetricRow {
  id: string;
  onboarded_at: string | null;
}

export interface AnalyticsReport {
  totalUsers: number;
  onboardedUsers: number;
  registrationToOnboardingRate: number;
  usersWithGoalRate: number;
  usersWithSavedPlanRate: number;
  weeklyActiveUsers: number;
  repeatPlanningSessions: number;
  tasksCompleted: number;
  milestonesReached: number;
  weeklyCheckinsCompleted: number;
  monthlyReviewsCompleted: number;
  aiSuccessRate: number;
  aiAverageLatencyMs: number;
  paidConversionRate: number;
  refunds: number;
  retainedPaidUsers: number;
  eventCount: number;
}

function percent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function uniqueUsers(events: AnalyticsEventRow[], names: string[]): Set<string> {
  const set = new Set<string>();
  for (const event of events) {
    if (event.user_id && names.includes(event.event)) set.add(event.user_id);
  }
  return set;
}

function countEvents(events: AnalyticsEventRow[], names: string[]): number {
  return events.filter((event) => names.includes(event.event)).length;
}

export function computeAnalyticsReport(input: {
  profiles: ProfileMetricRow[];
  events: AnalyticsEventRow[];
  aiGenerations: AiGenerationRow[];
  payments: PaymentRow[];
  now?: Date;
}): AnalyticsReport {
  const { profiles, events, aiGenerations, payments } = input;
  const now = input.now ?? new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const firstDayByUser = new Map<string, Set<string>>();

  for (const event of events) {
    if (!event.user_id) continue;
    const day = event.created_at.slice(0, 10);
    const days = firstDayByUser.get(event.user_id) ?? new Set<string>();
    days.add(day);
    firstDayByUser.set(event.user_id, days);
  }

  const totalUsers = profiles.length;
  const onboardedUsers = profiles.filter((p) => p.onboarded_at !== null).length;
  const signupUsers = uniqueUsers(events, ["signup_completed"]).size;
  const onboardingEventUsers = uniqueUsers(events, ["onboarding_completed"]).size;
  const goalUsers = uniqueUsers(events, ["goal_created"]).size;
  const planUsers = uniqueUsers(events, ["plan_saved"]).size;
  const weeklyActiveUsers = uniqueUsers(
    events.filter((e) => e.created_at >= sevenDaysAgo),
    ["app_opened", "task_completed", "goal_created", "plan_saved", "weekly_checkin_completed", "guide_message_sent"],
  ).size;
  const repeatPlanningSessions = Array.from(firstDayByUser.values()).filter((days) => days.size >= 2).length;

  const paidUserIds = new Set(
    payments.filter((payment) => payment.status === "paid" && payment.user_id).map((p) => p.user_id!),
  );
  const refundedUserIds = new Set(
    payments.filter((payment) => payment.status === "refunded" && payment.user_id).map((p) => p.user_id!),
  );
  const retainedPaidUsers = Array.from(paidUserIds).filter(
    (id) => !refundedUserIds.has(id) && (firstDayByUser.get(id)?.size ?? 0) >= 2,
  ).length;

  const succeededGenerations = aiGenerations.filter((g) => g.status === "success");
  const latencies = succeededGenerations
    .map((g) => g.latency_ms)
    .filter((ms): ms is number => typeof ms === "number" && Number.isFinite(ms) && ms >= 0);

  const onboardingBase = Math.max(totalUsers, signupUsers);

  return {
    totalUsers,
    onboardedUsers,
    registrationToOnboardingRate: percent(Math.max(onboardedUsers, onboardingEventUsers), onboardingBase),
    usersWithGoalRate: percent(goalUsers, onboardingBase),
    usersWithSavedPlanRate: percent(planUsers, onboardingBase),
    weeklyActiveUsers,
    repeatPlanningSessions,
    tasksCompleted: countEvents(events, ["task_completed"]),
    milestonesReached: countEvents(events, ["milestone_completed"]),
    weeklyCheckinsCompleted: countEvents(events, ["weekly_checkin_completed"]),
    monthlyReviewsCompleted: countEvents(events, ["monthly_review_completed"]),
    aiSuccessRate: percent(succeededGenerations.length, aiGenerations.length),
    aiAverageLatencyMs:
      latencies.length === 0 ? 0 : Math.round(latencies.reduce((sum, ms) => sum + ms, 0) / latencies.length),
    paidConversionRate: percent(paidUserIds.size, onboardingBase),
    refunds: payments.filter((p) => p.status === "refunded").length,
    retainedPaidUsers,
    eventCount: events.length,
  };
}
