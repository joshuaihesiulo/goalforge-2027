import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/db/types";

/** Verified current user (validated against Supabase Auth), cached per request. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user ?? null;
  } catch {
    return null;
  }
});

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
    return (data as Profile | null) ?? null;
  } catch {
    return null;
  }
});

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireProfile(): Promise<{ user: User; profile: Profile }> {
  const user = await requireUser();
  const profile = await getCurrentProfile();
  if (!profile) {
    throw new Error("PROFILE_MISSING: your profile could not be loaded. Check your Supabase configuration.");
  }
  return { user, profile };
}

export async function requireAdmin(): Promise<{ user: User; profile: Profile }> {
  const { user, profile } = await requireProfile();
  if (profile.role !== "admin") redirect("/home");
  return { user, profile };
}
