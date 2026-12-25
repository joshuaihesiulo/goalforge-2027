import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseEnv, getServerEnv, isDemoMode } from "@/lib/env";
import { createDemoClient } from "@/lib/demo/client";

/**
 * Service-role client. Bypasses RLS, so it is only allowed in trusted server
 * code: payment webhooks, cron jobs, admin pages and account export/deletion.
 */
export function createAdminClient() {
  if (isDemoMode()) return createDemoClient("admin", null) as unknown as SupabaseClient;
  const { url } = getPublicSupabaseEnv();
  const { serviceRoleKey } = getServerEnv();
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_ADMIN_NOT_CONFIGURED");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function isAdminConfigured(): boolean {
  if (isDemoMode()) return true;
  const { url } = getPublicSupabaseEnv();
  return Boolean(url && getServerEnv().serviceRoleKey);
}
