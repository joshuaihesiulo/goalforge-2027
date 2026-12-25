import "server-only";
import {
  checkAiAllowance,
  type AiQuotaKind,
  type AllowanceBlock,
} from "@/lib/domain/usage";
import type { AccessContext } from "./access";
import { getAccessContext, getUsageSummary } from "./access";

const FEATURE_LABEL: Record<AiQuotaKind, string> = {
  clarify_goal: "goal clarification",
  generate_plan: "AI plan generation",
  regenerate_plan: "plan regeneration",
  assistant_chat: "AI Guide messages",
  review_summary: "AI review summaries",
};

/**
 * Human-friendly explanation when a quota is reached, with a nudge toward
 * full access when the free tier (or an admin override) is the reason.
 */
export function allowanceMessage(kind: AiQuotaKind, block: AllowanceBlock, tier: "free" | "paid"): string {
  const feature = FEATURE_LABEL[kind];
  const isFeatureGate = block.limit === 0;
  if (isFeatureGate) {
    return `${capitalise(feature)} isn't included in your current plan. Unlock full access for the 2027 edition to use it.`;
  }
  if (block.period === "total") {
    return `You've used all ${block.limit} ${feature}${block.limit === 1 ? "" : "s"} included in your plan. Unlock full access for more.`;
  }
  if (block.period === "monthly") {
    return `You've reached this month's limit of ${block.limit} ${feature}${block.limit === 1 ? "" : "s"}. ${
      tier === "free" ? "Full access raises this limit." : "It resets at the start of next month."
    }`;
  }
  return `You've reached today's limit of ${block.limit} ${feature}${block.limit === 1 ? "" : "s"}. ${
    tier === "free" ? "Full access raises this limit, or try again tomorrow." : "Try again tomorrow."
  }`;
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export type QuotaCheck =
  | { allowed: true; access: AccessContext }
  | { allowed: false; message: string; upgrade: boolean };

/**
 * Checks the signed-in user's AI allowance for `kind`. Reads the entitlement,
 * admin overrides and recent usage via the service-role helpers.
 */
export async function checkAiQuota(kind: AiQuotaKind, userId: string, timezone: string): Promise<QuotaCheck> {
  const [access, usage] = await Promise.all([getAccessContext(userId), getUsageSummary(userId, timezone)]);
  const allowance = checkAiAllowance(kind, access.limits, usage);
  if (allowance.allowed) return { allowed: true, access };
  return {
    allowed: false,
    message: allowanceMessage(kind, allowance, access.tier),
    upgrade: true,
  };
}
