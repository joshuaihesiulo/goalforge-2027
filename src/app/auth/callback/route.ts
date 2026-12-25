import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { EmailOtpType } from "@supabase/supabase-js";
import { isDemoMode, isFirebaseMode, requirePublicSupabaseEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/site-url";

/**
 * Handles Supabase auth redirects: OAuth/PKCE `code` exchange, email
 * confirmation, password recovery and magic-link `token_hash` verification.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = safeNextPath(searchParams.get("next"), "/home");

  if (isDemoMode() || isFirebaseMode()) {
    return NextResponse.redirect(new URL(next, request.url));
  }

  let env: { url: string; anonKey: string };
  try {
    env = requirePublicSupabaseEnv();
  } catch {
    return NextResponse.redirect(new URL("/login?error=configuration", request.url));
  }

  if (!code && !(tokenHash && type)) {
    return NextResponse.redirect(new URL("/login?error=link_invalid", request.url));
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Cookie writes from a Server Component render are read-only; the
          // session was already persisted by the proxy or auth action.
        }
      },
    },
  });

  let error: unknown = null;
  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else if (tokenHash && type) {
    ({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType }));
  }

  if (error) {
    return NextResponse.redirect(new URL("/login?error=link_invalid", request.url));
  }

  return NextResponse.redirect(new URL(next, request.url));
}
