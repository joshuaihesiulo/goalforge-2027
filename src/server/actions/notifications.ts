"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { log, errorMessage } from "@/lib/server/logger";
import { uuidSchema } from "@/lib/validation";
import { requireProfile } from "@/server/auth";

function revalidateAll(): void {
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}

export async function markNotificationReadAction(notificationId: string): Promise<void> {
  const parsed = uuidSchema.safeParse(notificationId);
  if (!parsed.success) return;
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", parsed.data)
    .eq("user_id", user.id)
    .is("read_at", null);
  if (error) log("warn", "notification_read_failed", { code: error.code });
  revalidateAll();
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);
  if (error) log("warn", "notifications_read_all_failed", { code: error.code });
  revalidateAll();
}

export async function deleteNotificationAction(notificationId: string): Promise<{ ok: boolean; error?: string }> {
  const parsed = uuidSchema.safeParse(notificationId);
  if (!parsed.success) return { ok: false, error: "That notification link is invalid." };
  const { user } = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("notifications")
    .delete()
    .eq("id", parsed.data)
    .eq("user_id", user.id);
  if (error) {
    log("error", "notification_delete_failed", { reason: errorMessage(error).slice(0, 100) });
    return { ok: false, error: "We couldn't delete that notification. Please try again." };
  }
  revalidateAll();
  return { ok: true };
}
