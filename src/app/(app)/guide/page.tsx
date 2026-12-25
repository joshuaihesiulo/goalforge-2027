import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, NotebookPen } from "lucide-react";
import { GuideChat, type GuideMessage } from "@/components/guide/GuideChat";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/server/auth";
import { checkAiQuota } from "@/server/services/ai-quota";

export const metadata: Metadata = {
  title: "AI Guide",
  description: "Think it through with an AI helper that uses only your own saved goals, tasks and reviews.",
};

export default async function GuidePage() {
  const { user, profile } = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const [{ data: rows }, quota] = await Promise.all([
    supabase
      .from("ai_messages")
      .select("id, role, content, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(60),
    checkAiQuota("assistant_chat", user.id, profile.timezone),
  ]);

  const messages = ((rows as GuideMessage[] | null) ?? []).slice().reverse();

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Think it through"
        title="AI Guide"
        description="A thinking partner that works from your own saved plans, tasks and reviews. Ask a question, test an idea or get help choosing the next step — then decide what fits."
        actions={
          <>
            <Link href="/today" className={buttonClasses("outline", "md")}>
              <CalendarDays aria-hidden className="h-4 w-4" />
              Today
            </Link>
            <Link href="/reviews" className={buttonClasses("outline", "md")}>
              <NotebookPen aria-hidden className="h-4 w-4" />
              Weekly check-in
            </Link>
          </>
        }
      />

      <GuideChat
        messages={messages}
        timezone={profile.timezone}
        quota={
          quota.allowed
            ? { allowed: true }
            : { allowed: false, message: quota.message, upgrade: quota.upgrade }
        }
      />
    </div>
  );
}
