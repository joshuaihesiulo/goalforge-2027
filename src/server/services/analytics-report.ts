import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/server/logger";
import {
  computeAnalyticsReport,
  type AiGenerationRow,
  type AnalyticsEventRow,
  type AnalyticsReport,
  type PaymentRow,
  type ProfileMetricRow,
} from "@/lib/domain/analytics-metrics";

/** PRD §13 metrics. Reads only aggregate counters, never private notes or goals. */
export async function getAnalyticsReport(): Promise<AnalyticsReport> {
  const admin = await createAdminClient();
  const [profilesRes, eventsRes, aiRes, paymentsRes] = await Promise.all([
    admin.from("profiles").select("id, onboarded_at").limit(10000),
    admin.from("analytics_events").select("user_id, event, created_at").order("created_at", { ascending: false }).limit(5000),
    admin.from("ai_generations").select("user_id, status, latency_ms, created_at").order("created_at", { ascending: false }).limit(5000),
    admin.from("payments").select("user_id, status, amount_minor, paid_at, created_at").order("created_at", { ascending: false }).limit(5000),
  ]);

  for (const [name, error] of [
    ["profiles", profilesRes.error],
    ["analytics_events", eventsRes.error],
    ["ai_generations", aiRes.error],
    ["payments", paymentsRes.error],
  ] as const) {
    if (error) log("warn", "analytics_report_query_failed", { table: name, code: error.code });
  }

  return computeAnalyticsReport({
    profiles: (profilesRes.data as ProfileMetricRow[] | null) ?? [],
    events: (eventsRes.data as AnalyticsEventRow[] | null) ?? [],
    aiGenerations: (aiRes.data as AiGenerationRow[] | null) ?? [],
    payments: (paymentsRes.data as PaymentRow[] | null) ?? [],
  });
}
