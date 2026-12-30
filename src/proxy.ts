import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseEnv, isDemoMode, isFirebaseMode } from "@/lib/env";
import { DEMO_SESSION_COOKIE, readDemoSession } from "@/lib/demo/session";

const PROTECTED_PREFIXES = [
  "/home",
  "/onboarding",
  "/goals",
  "/breakdown",
  "/today",
  "/week",
  "/month",
  "/reviews",
  "/guide",
  "/notifications",
  "/settings",
  "/upgrade",
  "/admin",
  "/tasks",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Refreshes the Supabase session on every request and guards private routes.
 * Route-level layouts and server actions re-check auth as defence in depth.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let hasUser = false;

  if (isFirebaseMode()) {
    try {
      const { FIREBASE_SESSION_COOKIE, verifyFirebaseSessionCookie } = await import("@/lib/firebase/rest");
      const token = request.cookies.get(FIREBASE_SESSION_COOKIE)?.value;
      hasUser = Boolean(token && (await verifyFirebaseSessionCookie(token)));
    } catch {
      hasUser = false;
    }
  } else if (isDemoMode()) {
    hasUser = Boolean(readDemoSession(request.cookies.get(DEMO_SESSION_COOKIE)?.value));
  } else {
    const { url, anonKey } = getPublicSupabaseEnv();
    if (!url || !anonKey) return response;

    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      hasUser = Boolean(user);
    } catch {
      hasUser = false;
    }
  }

  const { pathname, search } = request.nextUrl;

  if (!hasUser && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    const redirect = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  if (hasUser && (pathname === "/login" || pathname === "/signup")) {
    const nextParam = request.nextUrl.searchParams.get("next");
    const target = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/home";
    const redirect = NextResponse.redirect(new URL(target, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
