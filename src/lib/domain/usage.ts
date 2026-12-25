import type { TierLimits } from "./access";

export type AiQuotaKind = "clarify_goal" | "generate_plan" | "regenerate_plan" | "assistant_chat" | "review_summary";

export interface UsageSnapshot {
  planGenerationsTotal: number;
  planRegenerationsTotal: number;
  planGenerationsToday: number;
  planRegenerationsToday: number;
  clarifyToday: number;
  assistantToday: number;
  reviewSummariesThisMonth: number;
}

export const EMPTY_USAGE: UsageSnapshot = {
  planGenerationsTotal: 0,
  planRegenerationsTotal: 0,
  planGenerationsToday: 0,
  planRegenerationsToday: 0,
  clarifyToday: 0,
  assistantToday: 0,
  reviewSummariesThisMonth: 0,
};

export type AllowanceBlock = {
  allowed: false;
  period: "total" | "daily" | "monthly";
  limit: number;
};

export type AllowanceResult = { allowed: true } | AllowanceBlock;

function blocked(limit: number | null | undefined, used: number, period: AllowanceBlock["period"]): AllowanceResult {
  if (limit !== null && limit !== undefined && used >= limit) {
    return { allowed: false, period, limit };
  }
  return { allowed: true };
}

/** Decides whether one more AI request of `kind` fits within the user's limits. */
export function checkAiAllowance(kind: AiQuotaKind, limits: TierLimits, usage: UsageSnapshot): AllowanceResult {
  switch (kind) {
    case "clarify_goal":
      return blocked(limits.clarifyGoalDaily, usage.clarifyToday, "daily");
    case "generate_plan":
      return blocked(limits.planGenerationsTotal, usage.planGenerationsTotal, "total").allowed
        ? blocked(limits.planGenerationsDaily, usage.planGenerationsToday, "daily")
        : blocked(limits.planGenerationsTotal, usage.planGenerationsTotal, "total");
    case "regenerate_plan":
      return blocked(limits.planRegenerationsTotal, usage.planRegenerationsTotal, "total").allowed
        ? blocked(limits.planRegenerationsDaily, usage.planRegenerationsToday, "daily")
        : blocked(limits.planRegenerationsTotal, usage.planRegenerationsTotal, "total");
    case "assistant_chat":
      return blocked(limits.assistantMessagesDaily, usage.assistantToday, "daily");
    case "review_summary":
      return blocked(limits.reviewSummariesMonthly, usage.reviewSummariesThisMonth, "monthly");
  }
}
