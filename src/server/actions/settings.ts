"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { bool, formError, formSuccess, str, type FormState } from "@/lib/forms";
import { log, errorMessage } from "@/lib/server/logger";
import { deleteAccountSchema, notificationSettingsSchema, profileUpdateSchema } from "@/lib/validation";
import { requireProfile } from "@/server/auth";
import { trackEvent } from "@/server/services/analytics";

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireProfile();
  const parsed = profileUpdateSchema.safeParse({
    display_name: str(formData, "display_name"),
    timezone: str(formData, "timezone"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
    return formError(Object.values(fieldErrors)[0] ?? "Please check your details.", { fieldErrors });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: parsed.data.display_name, timezone: parsed.data.timezone })
      .eq("id", user.id);
    if (error) {
      log("error", "profile_update_failed", { code: error.code ?? "unknown" });
      return formError("We couldn't save your profile. Please try again.");
    }
    await trackEvent(user.id, "profile_updated", { timezone_changed: true });
    revalidatePath("/", "layout");
    return formSuccess("Profile saved. Dates and reminders now use your chosen time zone.");
  } catch (error) {
    log("error", "profile_update_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't save your profile. Please try again.");
  }
}

export async function updateNotificationSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireProfile();
  const parsed = notificationSettingsSchema.safeParse({
    in_app_enabled: bool(formData, "in_app_enabled"),
    email_enabled: bool(formData, "email_enabled"),
    weekly_checkin_reminder: bool(formData, "weekly_checkin_reminder"),
    due_task_reminder: bool(formData, "due_task_reminder"),
    monthly_review_reminder: bool(formData, "monthly_review_reminder"),
  });
  if (!parsed.success) return formError("Please check your notification preferences and try again.");

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("notification_settings")
      .upsert({ user_id: user.id, ...parsed.data }, { onConflict: "user_id" });
    if (error) {
      log("error", "notification_settings_save_failed", { code: error.code ?? "unknown" });
      return formError("We couldn't save your notification preferences. Please try again.");
    }
    await trackEvent(user.id, "notification_settings_updated", { ...parsed.data });
    revalidatePath("/settings");
    revalidatePath("/", "layout");
    return formSuccess("Notification preferences saved.");
  } catch (error) {
    log("error", "notification_settings_save_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't save your notification preferences. Please try again.");
  }
}

/**
 * Permanently deletes the signed-in user's account and all owned data.
 * Requires the exact confirmation word and the server-only service role.
 */
export async function deleteAccountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireProfile();
  const parsed = deleteAccountSchema.safeParse({ confirm: str(formData, "confirm").trim() });
  if (!parsed.success) {
    return formError("Type DELETE exactly to confirm account deletion.", {
      fieldErrors: { confirm: parsed.error.issues[0]?.message ?? "Type DELETE to confirm" },
    });
  }
  if (!isAdminConfigured()) {
    return formError("Account deletion isn't connected on this deployment yet. Contact support and we'll remove your account.");
  }

  try {
    await trackEvent(user.id, "account_deletion_requested", {});
    const admin = await createAdminClient();
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) {
      log("error", "account_delete_failed", { code: error.status ?? "unknown" });
      return formError("We couldn't delete your account. Please try again or contact support.");
    }
  } catch (error) {
    log("error", "account_delete_failed", { reason: errorMessage(error).slice(0, 100) });
    return formError("We couldn't delete your account. Please try again or contact support.");
  }

  // Clear the local session cookies after the account is gone.
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    // Session cookies clear on the next request if this fails.
  }
  redirect("/?deleted=1");
}
