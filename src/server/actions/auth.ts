"use server";

import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { bool, formError, formSuccess, str, zodFailure, type FormState } from "@/lib/forms";
import { log, errorMessage } from "@/lib/server/logger";
import { safeNextPath, getSiteUrl } from "@/lib/site-url";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { emailOnlySchema, passwordUpdateSchema, signInSchema, signUpSchema } from "@/lib/validation";
import { trackEvent } from "@/server/services/analytics";

const NOT_CONFIGURED = "Accounts aren't connected yet. Add your Supabase keys to enable sign-in.";

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return formError(NOT_CONFIGURED);

  const parsed = signUpSchema.safeParse({
    display_name: str(formData, "display_name"),
    email: str(formData, "email"),
    password: str(formData, "password"),
    accepted_terms: bool(formData, "accepted_terms") ? "on" : "",
  });
  if (!parsed.success) return zodFailure(parsed.error);

  const nextParam = str(formData, "next");
  const next = nextParam ? safeNextPath(nextParam, "") : "";
  const siteUrl = await getSiteUrl();
  const supabase = await createSupabaseServerClient();

  let result;
  try {
    result = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: { display_name: parsed.data.display_name },
        emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent("/onboarding")}`,
      },
    });
  } catch (error) {
    log("error", "signup_failed", { reason: errorMessage(error) });
    return formError("We couldn't create your account right now. Please try again.");
  }

  if (result.error) {
    const message = result.error.message.toLowerCase();
    if (message.includes("already") || message.includes("registered") || result.error.status === 422) {
      return formError(
        "That email can't be used to create a new account. Try logging in or resetting your password.",
        { fieldErrors: { email: "This email may already have an account" } },
      );
    }
    if (result.error.status === 429) {
      return formError("Too many attempts. Please wait a minute and try again.");
    }
    log("warn", "signup_error", { status: result.error.status ?? "unknown" });
    return formError("We couldn't create your account right now. Please try again.");
  }

  // Email confirmation turned on: no session yet. Show a neutral message.
  if (!result.data.session) {
    return formSuccess(
      "Check your email inbox for a confirmation link. Click it to finish setting up your account, then log in.",
    );
  }

  if (result.data.user) {
    await trackEvent(result.data.user.id, "signup_completed", {});
  }
  redirect(next ? `/onboarding?next=${encodeURIComponent(next)}` : "/onboarding");
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return formError(NOT_CONFIGURED);

  const parsed = signInSchema.safeParse({
    email: str(formData, "email"),
    password: str(formData, "password"),
  });
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createSupabaseServerClient();
  let result;
  try {
    result = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
  } catch (error) {
    log("error", "signin_failed", { reason: errorMessage(error) });
    return formError("We couldn't sign you in right now. Please try again.");
  }

  if (result.error) {
    if (result.error.status === 429) return formError("Too many attempts. Please wait a minute and try again.");
    return formError("Email or password is incorrect.");
  }

  const next = safeNextPath(str(formData, "next") || null, "/home");
  redirect(next);
}

export async function signOutAction(): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/");
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch (error) {
    log("warn", "signout_failed", { reason: errorMessage(error) });
  }
  redirect("/");
}

export async function requestPasswordResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return formError(NOT_CONFIGURED);

  const parsed = emailOnlySchema.safeParse({ email: str(formData, "email") });
  if (!parsed.success) return zodFailure(parsed.error);

  const siteUrl = await getSiteUrl();
  const genericMessage = "If an account exists for that email, we've sent a link to reset your password. Check your inbox and spam folder.";
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
    });
    if (error && error.status === 429) {
      return formError("Too many attempts. Please wait a minute and try again.");
    }
    if (error) log("warn", "password_reset_email_error", { status: error.status ?? "unknown" });
  } catch (error) {
    log("error", "password_reset_failed", { reason: errorMessage(error) });
  }
  return formSuccess(genericMessage);
}

export async function updatePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return formError(NOT_CONFIGURED);

  const parsed = passwordUpdateSchema.safeParse({
    password: str(formData, "password"),
    confirm_password: str(formData, "confirm_password"),
  });
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return formError("Your reset link has expired. Request a new password reset link and try again.");
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.status === 429) return formError("Too many attempts. Please wait a minute and try again.");
    log("warn", "password_update_error", { status: error.status ?? "unknown" });
    return formError("We couldn't update your password. Request a fresh reset link and try again.");
  }

  redirect("/home?password=updated");
}
