import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { isDemoMode, isFirebaseMode, requirePublicSupabaseEnv } from "@/lib/env";
import { createDemoClient } from "@/lib/demo/client";

/**
 * Request-scoped Supabase client that acts as the signed-in user, so every
 * query is subject to row-level security. In keyless demo mode, returns the
 * PGlite-backed local client with the same RLS policies.
 */
export async function createSupabaseServerClient() {
  if (isFirebaseMode()) {
    const { createFirebaseClient } = await import("@/lib/firebase/client");
    const client = createFirebaseClient("user", null);
    const { data } = await client.auth.getUser();
    return createFirebaseClient("user", data.user?.id ?? null) as unknown as SupabaseClient;
  }
  if (isDemoMode()) {
    const demo = createDemoClient("user", null);
    const { data } = await demo.auth.getUser();
    // Cast keeps the exact Supabase client type for all downstream callers.
    return createDemoClient("user", data.user?.id ?? null) as unknown as SupabaseClient;
  }
  const cookieStore = await cookies();
  const { url, anonKey } = requirePublicSupabaseEnv();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component where cookies are read-only. The
          // proxy refreshes the session before rendering, so this is safe.
        }
      },
    },
  });
}
