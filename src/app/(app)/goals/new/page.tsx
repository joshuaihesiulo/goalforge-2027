import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NewGoalWizard } from "@/components/goals/NewGoalWizard";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { todayInTimeZone } from "@/lib/domain/dates";
import { requireProfile } from "@/server/auth";
import { checkAiQuota } from "@/server/services/ai-quota";

export const metadata: Metadata = {
  title: "New goal",
  description: "Create a goal with AI clarification, a template, or your own details.",
};

interface OnboardingRow {
  areas: string[] | null;
  weekly_minutes: number | null;
  experience_level: string | null;
  obstacles: string[] | null;
}

export default async function NewGoalPage() {
  const { user, profile } = await requireProfile();
  const today = todayInTimeZone(profile.timezone);
  const supabase = await createSupabaseServerClient();
  const [{ data }, planQuota] = await Promise.all([
    supabase
      .from("onboarding_responses")
      .select("areas, weekly_minutes, experience_level, obstacles")
      .eq("user_id", user.id)
      .maybeSingle(),
    checkAiQuota("generate_plan", user.id, profile.timezone),
  ]);
  const row = (data as OnboardingRow | null) ?? null;

  const planNote = planQuota.allowed
    ? null
    : `${planQuota.message} You can still create your goal now and add milestones and tasks yourself.`;

  return (
    <div className="grid gap-6">
      <div>
        <Link href="/goals" className={buttonClasses("ghost", "sm", "-ml-2")}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Back to goals
        </Link>
      </div>

      <PageHeader
        eyebrow="New goal"
        title="Turn an intention into a plan."
        description="Start however feels easiest. Nothing is saved until you review and create the goal, and every detail stays editable."
      />

      <NewGoalWizard
        today={today}
        context={{
          areas: row?.areas ?? [],
          weeklyMinutes: row?.weekly_minutes ?? null,
          experienceLevel: row?.experience_level ?? null,
          obstacles: row?.obstacles ?? [],
        }}
        planNote={planNote}
      />
    </div>
  );
}
