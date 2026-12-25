"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { isDemoMode } from "@/lib/env";
import { DEMO_ONBOARDING_COOKIE, readDemoOnboarding, signDemoOnboarding } from "@/lib/demo/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { allStrings, bool, formError, formSuccess, str, zodFailure, type FormState } from "@/lib/forms";
import { log, errorMessage } from "@/lib/server/logger";
import { onboardingSchema } from "@/lib/validation";
import { getCurrentUser } from "@/server/auth";
import { trackEvent } from "@/server/services/analytics";

const SAVE_FAILED = "Your answers couldn't be saved just now. They're still on this screen — try again.";

function readOnboarding(formData: FormData) {
  return {
    areas: allStrings(formData, "areas"),
    ambitions: str(formData, "ambitions"),
    motivation: str(formData, "motivation"),
    experience_level: str(formData, "experience_level") || null,
    weekly_minutes: str(formData, "weekly_minutes") || null,
    resources: str(formData, "resources"),
    obstacles: allStrings(formData, "obstacles"),
    obstacle_other: str(formData, "obstacle_other"),
  };
}

/**
 * Saves onboarding answers. Called by the step-by-step wizard's debounced
 * autosave and by "Save and finish". Every answer is optional.
 */
export async function saveOnboardingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return formError("Your session has expired. Log in again to keep going.");

  const parsed = onboardingSchema.safeParse(readOnboarding(formData));
  if (!parsed.success) return zodFailure(parsed.error);

  const complete = bool(formData, "complete");
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const { data: existing, error: readError } = await supabase
      .from("onboarding_responses")
      .select("completed_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (readError) throw readError;

    const now = new Date().toISOString();
    const payload = {
      user_id: user.id,
      areas: data.areas,
      ambitions: data.ambitions,
      motivation: data.motivation,
      experience_level: data.experience_level,
      weekly_minutes: data.weekly_minutes,
      resources: data.resources,
      obstacles: data.obstacles,
      obstacle_other: data.obstacle_other,
      completed_at: complete ? ((existing as { completed_at: string | null } | null)?.completed_at ?? now) : null,
    };

    const { error: saveError } = await supabase
      .from("onboarding_responses")
      .upsert(payload, { onConflict: "user_id" });
    if (saveError) throw saveError;

    if (isDemoMode()) {
      try {
        const store = await cookies();
        const existingCookie = readDemoOnboarding(store.get(DEMO_ONBOARDING_COOKIE)?.value);
        store.set(
          DEMO_ONBOARDING_COOKIE,
          signDemoOnboarding({
            onboardedAt: complete ? now : (existingCookie?.onboardedAt ?? ""),
            answers: { ...(existingCookie?.answers ?? {}), ...data },
          }),
          { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 },
        );
      } catch {
        // Cookie writes are only allowed in Server Actions.
      }
    }

    if (complete) {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("onboarded_at")
        .eq("id", user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!(profile as { onboarded_at: string | null } | null)?.onboarded_at) {
        const { error: updateError } = await supabase
          .from("profiles")
          .update({ onboarded_at: now })
          .eq("id", user.id);
        if (updateError) throw updateError;
        await trackEvent(user.id, "onboarding_completed", {
          areas: data.areas.length,
          has_weekly_minutes: data.weekly_minutes !== null,
        });
      }
      revalidatePath("/", "layout");
      return formSuccess("You're all set.", { redirectTo: "/home", savedAt: now });
    }

    return formSuccess("Saved", { savedAt: now });
  } catch (error) {
    log("error", "onboarding_save_failed", { reason: errorMessage(error) });
    return formError(SAVE_FAILED);
  }
}

/** Saves edits to onboarding answers from Settings without re-running the wizard flow. */
export async function updatePlanningProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return formError("Your session has expired. Log in again to keep going.");

  const parsed = onboardingSchema.safeParse(readOnboarding(formData));
  if (!parsed.success) return zodFailure(parsed.error);
  const data = parsed.data;
  const supabase = await createSupabaseServerClient();

  try {
    const now = new Date().toISOString();
    const { data: existing, error: readError } = await supabase
      .from("onboarding_responses")
      .select("completed_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (readError) throw readError;

    const { error } = await supabase.from("onboarding_responses").upsert(
      {
        user_id: user.id,
        areas: data.areas,
        ambitions: data.ambitions,
        motivation: data.motivation,
        experience_level: data.experience_level,
        weekly_minutes: data.weekly_minutes,
        resources: data.resources,
        obstacles: data.obstacles,
        obstacle_other: data.obstacle_other,
        completed_at: (existing as { completed_at: string | null } | null)?.completed_at ?? now,
      },
      { onConflict: "user_id" },
    );
    if (error) throw error;

    revalidatePath("/settings");
    return formSuccess("Your planning profile has been updated.");
  } catch (error) {
    log("error", "planning_profile_update_failed", { reason: errorMessage(error) });
    return formError("We couldn't save your planning profile. Please try again.");
  }
}
