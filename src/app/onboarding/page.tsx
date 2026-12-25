import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Logo } from "@/components/brand/Logo";
import { OnboardingWizard, type OnboardingInitial } from "@/components/onboarding/OnboardingWizard";
import { isDemoMode } from "@/lib/env";
import { DEMO_ONBOARDING_COOKIE, readDemoOnboarding } from "@/lib/demo/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/site-url";
import { getCurrentUser, getCurrentProfile } from "@/server/auth";

export const metadata: Metadata = {
  title: "Set up your planner",
  description: "A few short questions to shape your GOAL-FORCE 2027 planner.",
  robots: { index: false, follow: false },
};

interface OnboardingRow {
  areas: string[] | null;
  ambitions: string | null;
  motivation: string | null;
  experience_level: string | null;
  weekly_minutes: number | null;
  resources: string | null;
  obstacles: string[] | null;
  obstacle_other: string | null;
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; next?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/onboarding");

  const params = await searchParams;
  const editMode = params.edit === "1";
  const nextPath = params.next ? safeNextPath(params.next, "") : "";

  const profile = await getCurrentProfile();
  if (!editMode && profile?.onboarded_at) redirect(nextPath || "/home");

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("onboarding_responses")
    .select("areas, ambitions, motivation, experience_level, weekly_minutes, resources, obstacles, obstacle_other")
    .eq("user_id", user.id)
    .maybeSingle();
  const row = (data as OnboardingRow | null) ?? null;

  // In keyless demo mode on Vercel, each serverless function has its own
  // in-memory DB; the signed onboarding cookie restores answers across them.
  let demoAnswers: Record<string, unknown> | null = null;
  if (isDemoMode()) {
    const store = await cookies();
    demoAnswers = readDemoOnboarding(store.get(DEMO_ONBOARDING_COOKIE)?.value)?.answers ?? null;
  }

  const initial: OnboardingInitial = {
    areas: (demoAnswers?.areas as string[] | undefined) ?? row?.areas ?? [],
    ambitions: (demoAnswers?.ambitions as string | undefined) ?? row?.ambitions ?? "",
    motivation: (demoAnswers?.motivation as string | undefined) ?? row?.motivation ?? "",
    experience_level: (demoAnswers?.experience_level as string | undefined) ?? row?.experience_level ?? "",
    weekly_minutes:
      ((demoAnswers?.weekly_minutes as string | number | null | undefined) !== undefined &&
      (demoAnswers?.weekly_minutes as string | number | null) !== null
        ? String(demoAnswers?.weekly_minutes)
        : row?.weekly_minutes === null || row?.weekly_minutes === undefined
          ? ""
          : String(row.weekly_minutes)),
    resources: (demoAnswers?.resources as string | undefined) ?? row?.resources ?? "",
    obstacles: (demoAnswers?.obstacles as string[] | undefined) ?? row?.obstacles ?? [],
    obstacle_other: (demoAnswers?.obstacle_other as string | undefined) ?? row?.obstacle_other ?? "",
  };

  return (
    <div className="min-h-dvh bg-sand">
      <header className="border-b border-line bg-sand/95">
        <div className="mx-auto flex h-[68px] max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
          <Logo compact />
          <Link
            href={editMode ? "/settings" : nextPath || "/home"}
            className="rounded-lg px-3 py-2 text-sm font-bold text-ink-soft transition-colors hover:bg-sand-deep hover:text-ink"
          >
            {editMode ? "Back to settings" : profile?.onboarded_at ? "Back to planner" : "Skip for now"}
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="mb-7 max-w-2xl">
          <p className="eyebrow flex items-center gap-2 text-muted">
            <span aria-hidden className="h-0.5 w-5 bg-gold" />
            {editMode ? "Planning profile" : "Quick setup"}
          </p>
          <h1 className="mt-2 font-heading text-[28px] font-extrabold leading-tight tracking-tight text-ink sm:text-[34px]">
            {editMode ? "Update your planning profile." : "Let's set up your planner."}
          </h1>
          <p className="mt-2 text-[15px] leading-7 text-muted text-wrap-pretty">
            {editMode
              ? "These answers help the AI planner fit suggestions around your time, experience and likely obstacles."
              : "Six short steps, every one optional, and your answers save automatically as you go. You can change them later in Settings."}
          </p>
        </div>

        <OnboardingWizard initial={initial} nextPath={editMode ? "/settings" : nextPath || undefined} editMode={editMode} />
      </main>
    </div>
  );
}
