import "server-only";
import { cache } from "react";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import {
  DEFAULT_EDITION_SETTINGS,
  DEFAULT_LIMITS_SETTINGS,
  PRODUCT_KEY,
  editionSettingsSchema,
  isEntitlementActive,
  limitsSettingsSchema,
  resolveLimits,
  tierFor,
  type EditionSettings,
  type LimitOverrides,
  type LimitsSettings,
  type Tier,
  type TierLimits,
} from "@/lib/domain/access";
import { zonedDayBoundsUtc, zonedMonthBoundsUtc } from "@/lib/domain/dates";
import { EMPTY_USAGE, type UsageSnapshot } from "@/lib/domain/usage";
import type { Entitlement, UserLimitOverride } from "@/lib/db/types";
import { log } from "@/lib/server/logger";

export interface AppSettings {
  limits: LimitsSettings;
  edition: EditionSettings;
}

/** Reads configurable limits/edition settings with safe defaults. */
export const getAppSettings = cache(async (): Promise<AppSettings> => {
  if (!isAdminConfigured()) {
    return { limits: DEFAULT_LIMITS_SETTINGS, edition: DEFAULT_EDITION_SETTINGS };
  }
  try {
    const admin = await createAdminClient();
    const { data } = await admin.from("app_settings").select("key, value").in("key", ["limits", "edition"]);
    const rows = (data ?? []) as { key: string; value: unknown }[];
    const limitsRaw = rows.find((r) => r.key === "limits")?.value;
    const editionRaw = rows.find((r) => r.key === "edition")?.value;
    const limitsParsed = limitsSettingsSchema.safeParse(limitsRaw);
    const editionParsed = editionSettingsSchema.safeParse(editionRaw);
    if (!limitsParsed.success) log("warn", "settings_invalid", { key: "limits" });
    if (!editionParsed.success) log("warn", "settings_invalid", { key: "edition" });
    return {
      limits: limitsParsed.success ? limitsParsed.data : DEFAULT_LIMITS_SETTINGS,
      edition: editionParsed.success ? editionParsed.data : DEFAULT_EDITION_SETTINGS,
    };
  } catch {
    return { limits: DEFAULT_LIMITS_SETTINGS, edition: DEFAULT_EDITION_SETTINGS };
  }
});

export interface AccessContext {
  tier: Tier;
  entitled: boolean;
  entitlement: Entitlement | null;
  limits: TierLimits;
  overrides: LimitOverrides | null;
  settings: AppSettings;
}

function overridesFromRow(row: UserLimitOverride | null): LimitOverrides | null {
  if (!row) return null;
  return {
    planGenerationsDaily: row.plan_generations_daily,
    planRegenerationsDaily: row.plan_regenerations_daily,
    clarifyGoalDaily: row.clarify_goal_daily,
    assistantMessagesDaily: row.assistant_messages_daily,
    reviewSummariesMonthly: row.review_summaries_monthly,
  };
}

export const getAccessContext = cache(async (userId: string, productKey: string = PRODUCT_KEY): Promise<AccessContext> => {
  const settings = await getAppSettings();
  let entitlement: Entitlement | null = null;
  let overrides: LimitOverrides | null = null;

  if (isAdminConfigured()) {
    try {
      const admin = await createAdminClient();
      const [{ data: entitlementRow }, { data: overrideRow }] = await Promise.all([
        admin
          .from("entitlements")
          .select("*")
          .eq("user_id", userId)
          .eq("product_key", productKey)
          .eq("status", "active")
          .order("granted_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin.from("user_limit_overrides").select("*").eq("user_id", userId).maybeSingle(),
      ]);
      entitlement = (entitlementRow as Entitlement | null) ?? null;
      overrides = overridesFromRow((overrideRow as UserLimitOverride | null) ?? null);
    } catch {
      log("warn", "access_lookup_failed", { user: userId.slice(0, 8) });
    }
  }

  const entitled = isEntitlementActive(entitlement, productKey);
  const tier = tierFor(entitled);
  return {
    tier,
    entitled,
    entitlement: entitled ? entitlement : null,
    limits: resolveLimits(tier, settings.limits, overrides),
    overrides,
    settings,
  };
});

export const getUsageSummary = cache(async (userId: string, timezone: string): Promise<UsageSnapshot> => {
  if (!isAdminConfigured()) return EMPTY_USAGE;
  try {
    const admin = await createAdminClient();
    const now = new Date();
    const day = zonedDayBoundsUtc(timezone, now);
    const month = zonedMonthBoundsUtc(timezone, now);
    const dayStart = day.start.toISOString();
    const monthStart = month.start.toISOString();

    async function count(kind: string, options: { gte?: string; status?: "success" } = {}): Promise<number> {
      let query = admin
        .from("ai_generations")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("kind", kind);
      if (options.gte) query = query.gte("created_at", options.gte);
      if (options.status) query = query.eq("status", options.status);
      const { count: value, error } = await query;
      if (error) {
        log("warn", "usage_count_failed", { kind, code: error.code });
        return 0;
      }
      return value ?? 0;
    }

    const [
      planGenerationsTotal,
      planRegenerationsTotal,
      planGenerationsToday,
      planRegenerationsToday,
      clarifyToday,
      assistantToday,
      reviewSummariesThisMonth,
    ] = await Promise.all([
      count("generate_plan", { status: "success" }),
      count("regenerate_plan", { status: "success" }),
      count("generate_plan", { gte: dayStart, status: "success" }),
      count("regenerate_plan", { gte: dayStart, status: "success" }),
      count("clarify_goal", { gte: dayStart }),
      count("assistant_chat", { gte: dayStart }),
      count("review_summary", { gte: monthStart, status: "success" }),
    ]);

    return {
      planGenerationsTotal,
      planRegenerationsTotal,
      planGenerationsToday,
      planRegenerationsToday,
      clarifyToday,
      assistantToday,
      reviewSummariesThisMonth,
    };
  } catch {
    return EMPTY_USAGE;
  }
});
