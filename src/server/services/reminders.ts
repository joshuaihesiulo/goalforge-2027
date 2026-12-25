import "server-only";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { getPublicAppUrl } from "@/lib/env";
import { safeTimeZone } from "@/lib/domain/dates";
import { monthlyPeriodForMonthKey, previousMonthKey, weeklyPeriodFor } from "@/lib/domain/periods";
import { log } from "@/lib/server/logger";
import { getAccessContext } from "@/server/services/access";
import { isEmailConfigured, sendEmail } from "@/server/services/email";
import { insertNotification } from "@/server/services/notifications";

type ReminderKind = "due_task" | "weekly_checkin" | "monthly_review";

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  timezone: string | null;
  onboarded_at: string | null;
}

interface SettingsRow {
  user_id: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  weekly_checkin_reminder: boolean;
  due_task_reminder: boolean;
  monthly_review_reminder: boolean;
}

interface ReminderCandidate {
  kind: ReminderKind;
  periodKey: string;
  title: string;
  body: string;
  link: string;
}

export interface ReminderRunResult {
  ok: boolean;
  error?: string;
  users: number;
  candidates: number;
  inAppSent: number;
  emailSent: number;
  failed: number;
  alreadyDelivered: number;
}

function zonedNow(timeZone: string, now: Date): { today: string; weekday: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  return {
    today: `${year}-${month}-${day}`,
    weekday: get("weekday"),
    hour: Number(get("hour")) || 0,
  };
}

async function claimDelivery(
  admin: Awaited<ReturnType<typeof createAdminClient>>,
  userId: string,
  kind: ReminderKind,
  periodKey: string,
  channel: "in_app" | "email",
): Promise<boolean> {
  const { error } = await admin.from("reminder_deliveries").insert({
    user_id: userId,
    kind,
    period_key: periodKey,
    channel,
    status: "claimed",
    attempts: 1,
  });
  if (!error) return true;
  if (error.code === "23505") return false;
  log("warn", "reminder_claim_failed", { kind, channel, code: error.code ?? "unknown" });
  return false;
}

async function markDelivery(
  admin: Awaited<ReturnType<typeof createAdminClient>>,
  userId: string,
  kind: ReminderKind,
  periodKey: string,
  channel: "in_app" | "email",
  status: "sent" | "failed" | "skipped",
  error?: string,
): Promise<void> {
  await admin
    .from("reminder_deliveries")
    .update({
      status,
      error: error ? error.slice(0, 300) : null,
      sent_at: status === "sent" ? new Date().toISOString() : null,
    })
    .eq("user_id", userId)
    .eq("kind", kind)
    .eq("period_key", periodKey)
    .eq("channel", channel);
}

/**
 * Hourly reminder job (Vercel Cron). For each onboarded user in their own
 * time zone:
 *  - weekly check-in: Sunday from 16:00 local, once per week, unless completed
 *  - monthly review: 1st of the month, for the previous month, once
 *  - due tasks: tasks due today or overdue, once per day when any exist
 * Each (user, kind, period, channel) is claimed in reminder_deliveries so
 * runs are idempotent. Email also requires the paid tier's emailReminders.
 */
export async function runReminders(now: Date = new Date()): Promise<ReminderRunResult> {
  const base: ReminderRunResult = {
    ok: false,
    users: 0,
    candidates: 0,
    inAppSent: 0,
    emailSent: 0,
    failed: 0,
    alreadyDelivered: 0,
  };
  if (!isAdminConfigured()) return { ...base, error: "not_configured" };

  try {
    const admin = await createAdminClient();
    const [profilesRes, settingsRes] = await Promise.all([
      admin
        .from("profiles")
        .select("id, email, display_name, timezone, onboarded_at")
        .not("onboarded_at", "is", null)
        .limit(5000),
      admin
        .from("notification_settings")
        .select("user_id, in_app_enabled, email_enabled, weekly_checkin_reminder, due_task_reminder, monthly_review_reminder"),
    ]);
    const users = (profilesRes.data as UserRow[] | null) ?? [];
    const settingsByUser = new Map<string, SettingsRow>();
    for (const row of (settingsRes.data as SettingsRow[] | null) ?? []) settingsByUser.set(row.user_id, row);

    const emailConfigured = isEmailConfigured();
    const appUrl = getPublicAppUrl();
    let candidates = 0;
    let inAppSent = 0;
    let emailSent = 0;
    let failed = 0;
    let alreadyDelivered = 0;

    for (const user of users) {
      const tz = safeTimeZone(user.timezone);
      const local = zonedNow(tz, now);
      const prefs: SettingsRow = settingsByUser.get(user.id) ?? {
        user_id: user.id,
        in_app_enabled: true,
        email_enabled: true,
        weekly_checkin_reminder: true,
        due_task_reminder: true,
        monthly_review_reminder: true,
      };

      const candidatesForUser: ReminderCandidate[] = [];

      // --- Weekly check-in (Sunday from 16:00 local) -----------------------
      if (prefs.weekly_checkin_reminder && local.weekday === "Sun" && local.hour >= 16) {
        const week = weeklyPeriodFor(local.today);
        const { data: done } = await admin
          .from("check_ins")
          .select("id")
          .eq("user_id", user.id)
          .eq("kind", "weekly")
          .eq("period_start", week.start)
          .not("completed_at", "is", null)
          .limit(1)
          .maybeSingle();
        if (!done) {
          candidatesForUser.push({
            kind: "weekly_checkin",
            periodKey: week.start,
            title: "Time for your weekly check-in",
            body: "Set aside a few minutes to note what went well, what was difficult and your next step for the week ahead.",
            link: "/reviews",
          });
        }
      }

      // --- Monthly review (1st of the month, previous month) ---------------
      if (prefs.monthly_review_reminder && local.today.endsWith("-01")) {
        const prevMonthKey = previousMonthKey(local.today.slice(0, 7));
        const period = monthlyPeriodForMonthKey(prevMonthKey);
        const { data: done } = await admin
          .from("check_ins")
          .select("id")
          .eq("user_id", user.id)
          .eq("kind", "monthly")
          .eq("period_start", period.start)
          .not("completed_at", "is", null)
          .limit(1)
          .maybeSingle();
        if (!done) {
          candidatesForUser.push({
            kind: "monthly_review",
            periodKey: period.start,
            title: "Your monthly review is ready",
            body: "Look back at what you completed, any tasks that slipped, and choose your top priorities for the month ahead.",
            link: "/reviews/monthly",
          });
        }
      }

      // --- Due / overdue tasks (once per local day) ------------------------
      if (prefs.due_task_reminder) {
        const { data: dueTasks } = await admin
          .from("tasks")
          .select("id, due_date")
          .eq("user_id", user.id)
          .neq("status", "completed")
          .not("due_date", "is", null)
          .lte("due_date", local.today)
          .limit(100);
        const open = (dueTasks as { id: string; due_date: string }[] | null) ?? [];
        if (open.length > 0) {
          const overdue = open.filter((t) => t.due_date < local.today).length;
          const dueToday = open.length - overdue;
          const parts: string[] = [];
          if (overdue > 0) parts.push(`${overdue} overdue`);
          if (dueToday > 0) parts.push(`${dueToday} due today`);
          candidatesForUser.push({
            kind: "due_task",
            periodKey: local.today,
            title: `${open.length} task${open.length === 1 ? "" : "s"} need${open.length === 1 ? "s" : ""} attention`,
            body: `${parts.join(" · ")}. Pick one small step, or reschedule what no longer fits.`,
            link: "/today",
          });
        }
      }

      if (candidatesForUser.length === 0) continue;

      let emailAllowed = false;
      if (prefs.email_enabled && emailConfigured) {
        const access = await getAccessContext(user.id);
        emailAllowed = access.limits.emailReminders;
      }

      for (const candidate of candidatesForUser) {
        candidates += 1;
        const switchOn =
          (candidate.kind === "weekly_checkin" && prefs.weekly_checkin_reminder) ||
          (candidate.kind === "monthly_review" && prefs.monthly_review_reminder) ||
          (candidate.kind === "due_task" && prefs.due_task_reminder);
        if (!switchOn) continue;

        // In-app channel
        if (prefs.in_app_enabled) {
          const claimed = await claimDelivery(admin, user.id, candidate.kind, candidate.periodKey, "in_app");
          if (!claimed) {
            alreadyDelivered += 1;
          } else {
            const delivered = await insertNotification({
              userId: user.id,
              kind: candidate.kind,
              title: candidate.title,
              body: candidate.body,
              link: candidate.link,
            });
            if (delivered) {
              inAppSent += 1;
              await markDelivery(admin, user.id, candidate.kind, candidate.periodKey, "in_app", "sent");
            } else {
              failed += 1;
              await markDelivery(admin, user.id, candidate.kind, candidate.periodKey, "in_app", "failed", "notification_insert_failed");
            }
          }
        }

        // Email channel (opt-in + paid tier + Resend configured)
        if (emailAllowed && user.email) {
          const claimed = await claimDelivery(admin, user.id, candidate.kind, candidate.periodKey, "email");
          if (!claimed) {
            alreadyDelivered += 1;
          } else {
            const greeting = user.display_name ? `Hi ${user.display_name.split(" ")[0]},` : "Hi,";
            const link = appUrl ? `${appUrl}${candidate.link}` : candidate.link;
            const text = `${greeting}\n\n${candidate.title}.\n${candidate.body}\n\nOpen GOAL-FORCE: ${link}\n\nYou can change or turn off reminders any time in Settings.`;
            const sent = await sendEmail({ to: user.email, subject: candidate.title, text });
            if (sent.ok) {
              emailSent += 1;
              await markDelivery(admin, user.id, candidate.kind, candidate.periodKey, "email", "sent");
            } else {
              failed += 1;
              await markDelivery(admin, user.id, candidate.kind, candidate.periodKey, "email", "failed", sent.error ?? "send_failed");
            }
          }
        }
      }
    }

    return { ok: true, users: users.length, candidates, inAppSent, emailSent, failed, alreadyDelivered };
  } catch (error) {
    log("error", "reminders_run_failed", { reason: error instanceof Error ? error.message.slice(0, 120) : "unknown" });
    return { ...base, error: "run_failed" };
  }
}
