import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseEnv, getServerEnv, isDemoMode, isFirebaseConfigured, isFirebaseMode } from "@/lib/env";
import { createDemoClient } from "@/lib/demo/client";

/**
 * Service-role client. Bypasses RLS, so it is only allowed in trusted server
 * code: payment webhooks, cron jobs, admin pages and account export/deletion.
 * Async so the Firebase adapter is loaded only when Firebase is selected.
 */
export async function createAdminClient(): Promise<SupabaseClient> {
  if (isFirebaseMode()) {
    const { createFirebaseClient } = await import("@/lib/firebase/client");
    return createFirebaseClient("admin", null) as unknown as SupabaseClient;
  }
  if (isDemoMode()) return createDemoClient("admin", null) as unknown as SupabaseClient;
  const { url, serviceRoleKey } = { url: getPublicSupabaseEnv().url, serviceRoleKey: getServerEnv().serviceRoleKey };
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_ADMIN_NOT_CONFIGURED");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function isAdminConfigured(): boolean {
  if (isFirebaseMode()) return isFirebaseConfigured();
  if (isDemoMode()) return true;
  const { url } = getPublicSupabaseEnv();
  return Boolean(url && getServerEnv().serviceRoleKey);
}
