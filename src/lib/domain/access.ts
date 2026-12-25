import { z } from "zod";

export const PRODUCT_KEY = "goal_force_2027";
export const EDITION_YEAR = 2027;

export const tierLimitsSchema = z.object({
  maxActiveGoals: z.number().int().min(0).nullable(),
  planGenerationsTotal: z.number().int().min(0).nullable(),
  planGenerationsDaily: z.number().int().min(0).nullable(),
  planRegenerationsTotal: z.number().int().min(0).nullable(),
  planRegenerationsDaily: z.number().int().min(0).nullable(),
  clarifyGoalDaily: z.number().int().min(0).nullable(),
  assistantMessagesDaily: z.number().int().min(0).nullable(),
  reviewSummariesMonthly: z.number().int().min(0).nullable(),
  emailReminders: z.boolean(),
});

export type TierLimits = z.infer<typeof tierLimitsSchema>;

export const limitsSettingsSchema = z.object({
  free: tierLimitsSchema,
  paid: tierLimitsSchema,
});

export type LimitsSettings = z.infer<typeof limitsSettingsSchema>;

export const editionSettingsSchema = z.object({
  year: z.number().int(),
  productKey: z.string().min(1),
  title: z.string().min(1),
  priceMinor: z.number().int().min(0).nullable(),
  currency: z.string().min(3).max(3),
});

export type EditionSettings = z.infer<typeof editionSettingsSchema>;

export const DEFAULT_LIMITS_SETTINGS: LimitsSettings = {
  free: {
    maxActiveGoals: 2,
    planGenerationsTotal: 1,
    planGenerationsDaily: 1,
    planRegenerationsTotal: 0,
    planRegenerationsDaily: 0,
    clarifyGoalDaily: 3,
    assistantMessagesDaily: 0,
    reviewSummariesMonthly: 0,
    emailReminders: false,
  },
  paid: {
    maxActiveGoals: null,
    planGenerationsTotal: null,
    planGenerationsDaily: 10,
    planRegenerationsTotal: null,
    planRegenerationsDaily: 5,
    clarifyGoalDaily: 15,
    assistantMessagesDaily: 30,
    reviewSummariesMonthly: 8,
    emailReminders: true,
  },
};

export const DEFAULT_EDITION_SETTINGS: EditionSettings = {
  year: EDITION_YEAR,
  productKey: PRODUCT_KEY,
  title: "GOAL-FORCE 2027",
  priceMinor: null,
  currency: "NGN",
};

export type Tier = "free" | "paid";

export interface LimitOverrides {
  planGenerationsDaily?: number | null;
  planRegenerationsDaily?: number | null;
  clarifyGoalDaily?: number | null;
  assistantMessagesDaily?: number | null;
  reviewSummariesMonthly?: number | null;
}

type OverridableLimit =
  | "planGenerationsDaily"
  | "planRegenerationsDaily"
  | "clarifyGoalDaily"
  | "assistantMessagesDaily"
  | "reviewSummariesMonthly";

const OVERRIDABLE_LIMITS: OverridableLimit[] = [
  "planGenerationsDaily",
  "planRegenerationsDaily",
  "clarifyGoalDaily",
  "assistantMessagesDaily",
  "reviewSummariesMonthly",
];

/** Applies per-user overrides on top of the limits for the user's tier. */
export function resolveLimits(
  tier: Tier,
  settings: LimitsSettings,
  overrides?: LimitOverrides | null,
): TierLimits {
  const base = tier === "paid" ? settings.paid : settings.free;
  const resolved: TierLimits = { ...base };
  if (overrides) {
    for (const key of OVERRIDABLE_LIMITS) {
      const override = overrides[key];
      if (override !== null && override !== undefined) resolved[key] = override;
    }
  }
  return resolved;
}

export interface EntitlementLike {
  product_key: string;
  status: "active" | "revoked";
  expires_at: string | null;
}

export function isEntitlementActive(
  entitlement: EntitlementLike | null | undefined,
  productKey: string = PRODUCT_KEY,
  now: Date = new Date(),
): boolean {
  if (!entitlement) return false;
  if (entitlement.product_key !== productKey) return false;
  if (entitlement.status !== "active") return false;
  if (entitlement.expires_at) {
    const expires = new Date(entitlement.expires_at).getTime();
    if (Number.isFinite(expires) && expires <= now.getTime()) return false;
  }
  return true;
}

export function tierFor(entitled: boolean): Tier {
  return entitled ? "paid" : "free";
}

/** True when `used` has reached or exceeded a limit. A null limit means unlimited. */
export function hasReachedLimit(limit: number | null | undefined, used: number): boolean {
  if (limit === null || limit === undefined) return false;
  return used >= limit;
}

/** Format an integer minor-unit amount. Returns null when no price is configured. */
export function formatMoneyMinor(amountMinor: number | null | undefined, currency: string): string | null {
  if (amountMinor === null || amountMinor === undefined) return null;
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amountMinor / 100);
  } catch {
    return `${currency} ${Math.round(amountMinor / 100).toLocaleString("en-NG")}`;
  }
}
