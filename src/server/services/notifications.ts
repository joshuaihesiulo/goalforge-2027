import "server-only";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Notification, NotificationKind, NotificationSettings } from "@/lib/db/types";
import { log } from "@/lib/server/logger";

export interface NotificationPrefs {
  in_app_enabled: boolean;
  email_enabled: boolean;
  weekly_checkin_reminder: boolean;
  due_task_reminder: boolean;
  monthly_review_reminder: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  in_app_enabled: true,
  email_enabled: true,
  weekly_checkin_reminder: true,
  due_task_reminder: true,
  monthly_review_reminder: true,
};

export async function getNotificationSettings(userId: string): Promise<NotificationPrefs & { user_id: string }> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("notification_settings")
      .select("user_id, in_app_enabled, email_enabled, weekly_checkin_reminder, due_task_reminder, monthly_review_reminder")
      .eq("user_id", userId)
      .maybeSingle();
    const row = data as NotificationSettings | null;
    if (!row) return { user_id: userId, ...DEFAULT_NOTIFICATION_PREFS };
    return {
      user_id: userId,
      in_app_enabled: row.in_app_enabled,
      email_enabled: row.email_enabled,
      weekly_checkin_reminder: row.weekly_checkin_reminder,
      due_task_reminder: row.due_task_reminder,
      monthly_review_reminder: row.monthly_review_reminder,
    };
  } catch {
    return { user_id: userId, ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export async function listNotifications(userId: string, limit = 80): Promise<Notification[]> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    return (data as Notification[] | null) ?? [];
  } catch {
    return [];
  }
}

export async function getUnreadNotificationCount(userId?: string): Promise<number> {
  try {
    const supabase = await createSupabaseServerClient();
    let query = supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    if (userId) query = query.eq("user_id", userId);
    const { count } = await query;
    return count ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Inserts an in-app notification. Uses the service-role client because
 * authenticated users have no insert grant on notifications (only the server
 * may create them). Safe to call from webhooks, cron and server actions.
 */
export async function insertNotification(params: {
  userId: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  link?: string;
}): Promise<boolean> {
  if (!isAdminConfigured()) return false;
  try {
    const admin = await createAdminClient();
    const { error } = await admin.from("notifications").insert({
      user_id: params.userId,
      kind: params.kind,
      title: params.title.slice(0, 200),
      body: (params.body ?? "").slice(0, 1000),
      link: (params.link ?? "").slice(0, 300),
    });
    if (error) {
      log("warn", "notification_insert_failed", { kind: params.kind, code: error.code });
      return false;
    }
    return true;
  } catch {
    log("warn", "notification_insert_failed", { kind: params.kind });
    return false;
  }
}
