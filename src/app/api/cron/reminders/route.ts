import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { log } from "@/lib/server/logger";
import { isAdminConfigured } from "@/lib/supabase/admin";
import { runReminders } from "@/server/services/reminders";

export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const provided = header.startsWith("Bearer ") ? header.slice(7).trim() : header.trim();
  const left = Buffer.from(provided, "utf8");
  const right = Buffer.from(secret, "utf8");
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

/** Hourly Vercel Cron entry point. Requires `Authorization: Bearer ${CRON_SECRET}`. */
export async function GET(request: NextRequest) {
  const { cronSecret } = getServerEnv();
  if (!cronSecret) {
    return NextResponse.json({ ok: false, error: "cron_not_configured" }, { status: 503 });
  }
  if (!authorized(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (!isAdminConfigured()) {
    return NextResponse.json({ ok: false, error: "database_not_configured" }, { status: 503 });
  }

  const result = await runReminders(new Date());
  if (!result.ok) log("error", "cron_reminders_failed", { error: result.error ?? "unknown" });
  return NextResponse.json(result, { status: result.ok ? 200 : 500, headers: { "Cache-Control": "no-store" } });
}
