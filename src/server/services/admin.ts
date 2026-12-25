import "server-only";
import { log } from "@/lib/server/logger";
import { createAdminClient } from "@/lib/supabase/admin";

export interface AdminProfileLite {
  id: string;
  email: string;
  display_name: string;
  role: string;
}

/**
 * Resolves a set of user IDs to minimal profile labels for admin tables.
 * Deliberately selects only identity columns — never private user content.
 */
export async function getAdminProfileMap(
  userIds: (string | null | undefined)[],
): Promise<Map<string, AdminProfileLite>> {
  const ids = Array.from(new Set(userIds.filter((value): value is string => Boolean(value))));
  const map = new Map<string, AdminProfileLite>();
  if (ids.length === 0) return map;
  try {
    const admin = await createAdminClient();
    const { data, error } = await admin.from("profiles").select("id, email, display_name, role").in("id", ids);
    if (error) {
      log("warn", "admin_profile_lookup_failed", { code: error.code ?? "unknown" });
      return map;
    }
    for (const row of (data ?? []) as AdminProfileLite[]) {
      map.set(row.id, row);
    }
  } catch {
    log("warn", "admin_profile_lookup_failed", {});
  }
  return map;
}

export interface AdminWebhookEvent {
  id: string;
  provider: string;
  event_id: string;
  event_type: string;
  status: "received" | "processed" | "ignored" | "failed";
  error: string | null;
  received_at: string;
  processed_at: string | null;
}
