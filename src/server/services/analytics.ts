import "server-only";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { log } from "@/lib/server/logger";

/** Records a product analytics event. Never throws into the caller. */
export async function trackEvent(
  userId: string | null,
  event: string,
  properties: Record<string, unknown> = {},
): Promise<void> {
  if (!isAdminConfigured()) return;
  try {
    const admin = await createAdminClient();
    const { error } = await admin.from("analytics_events").insert({ user_id: userId, event, properties });
    if (error) log("warn", "analytics_insert_failed", { event, code: error.code });
  } catch {
    log("warn", "analytics_track_failed", { event });
  }
}
