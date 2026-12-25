import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { todayInTimeZone } from "@/lib/domain/dates";
import { log, errorMessage } from "@/lib/server/logger";
import { getCurrentProfile, getCurrentUser } from "@/server/auth";
import { trackEvent } from "@/server/services/analytics";
import { DEFAULT_TIME_ZONE } from "@/lib/domain/dates";

export const dynamic = "force-dynamic";

/**
 * Data export: returns every row owned by the signed-in user as a JSON
 * download. Uses the user-scoped client so RLS bounds the export, and never
 * includes other users' data, credentials or internal admin notes.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const profile = await getCurrentProfile();
    const results = await Promise.all([
      supabase.from("profiles").select("id, email, display_name, timezone, edition_year, onboarded_at, created_at, updated_at").eq("id", user.id).maybeSingle(),
      supabase.from("onboarding_responses").select("*").eq("user_id", user.id).maybeSingle(),
      supabase.from("goals").select("*").eq("user_id", user.id).order("created_at", { ascending: true }),
      supabase.from("milestones").select("*").eq("user_id", user.id).order("position", { ascending: true }),
      supabase.from("tasks").select("*").eq("user_id", user.id).order("created_at", { ascending: true }),
      supabase.from("progress_updates").select("*").eq("user_id", user.id).order("recorded_at", { ascending: true }),
      supabase.from("check_ins").select("*").eq("user_id", user.id).order("period_start", { ascending: true }),
      supabase.from("plan_drafts").select("id, goal_id, mode, payload, status, created_at, applied_at").eq("user_id", user.id).order("created_at", { ascending: true }),
      supabase.from("ai_conversations").select("id, created_at, updated_at").eq("user_id", user.id),
      supabase.from("ai_messages").select("id, conversation_id, role, content, created_at").eq("user_id", user.id).order("created_at", { ascending: true }),
      supabase.from("payment_intents").select("id, product_key, provider, reference, status, created_at, completed_at").eq("user_id", user.id).order("created_at", { ascending: true }),
      supabase.from("payments").select("id, provider, provider_reference, amount_minor, currency, status, paid_at, created_at").eq("user_id", user.id).order("created_at", { ascending: true }),
      supabase.from("entitlements").select("id, product_key, status, source, granted_at, revoked_at, expires_at, notes").eq("user_id", user.id),
    ]);

    const failed = results.filter((r) => r.error);
    if (failed.length > 0) {
      log("error", "account_export_query_failed", { count: failed.length, code: failed[0]?.error?.code ?? "unknown" });
      return NextResponse.json({ error: "export_failed" }, { status: 500 });
    }

    const [
      profileRes,
      onboardingRes,
      goalsRes,
      milestonesRes,
      tasksRes,
      progressRes,
      checkInsRes,
      draftsRes,
      conversationsRes,
      messagesRes,
      intentsRes,
      paymentsRes,
      entitlementsRes,
    ] = results;

    const timezone = profile?.timezone ?? DEFAULT_TIME_ZONE;
    const today = todayInTimeZone(timezone);
    const payload = {
      format: "goal-force-export",
      version: 1,
      exported_at: new Date().toISOString(),
      account: profileRes?.data ?? { id: user.id, email: user.email ?? "" },
      onboarding: onboardingRes?.data ?? null,
      goals: goalsRes?.data ?? [],
      milestones: milestonesRes?.data ?? [],
      tasks: tasksRes?.data ?? [],
      progress_updates: progressRes?.data ?? [],
      check_ins: checkInsRes?.data ?? [],
      plan_drafts: draftsRes?.data ?? [],
      ai_guide: {
        conversations: conversationsRes?.data ?? [],
        messages: messagesRes?.data ?? [],
      },
      billing: {
        payment_intents: intentsRes?.data ?? [],
        payments: paymentsRes?.data ?? [],
        entitlements: entitlementsRes?.data ?? [],
      },
    };

    await trackEvent(user.id, "data_exported", {});
    log("info", "account_exported", { user: user.id.slice(0, 8) });

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="goal-force-export-${today}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    log("error", "account_export_failed", { reason: errorMessage(error).slice(0, 120) });
    return NextResponse.json({ error: "export_failed" }, { status: 500 });
  }
}
