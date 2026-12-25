import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { DraftEditor } from "@/components/goals/DraftEditor";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { planDraftPayloadSchema } from "@/lib/domain/plans";
import { formatDateLong, todayInTimeZone } from "@/lib/domain/dates";
import { discardDraftAction } from "@/server/actions/plan";
import { requireProfile } from "@/server/auth";
import { checkAiQuota } from "@/server/services/ai-quota";
import { getGoalDetail } from "@/server/services/goals";

export const metadata: Metadata = {
  title: "Review plan draft",
  description: "Review, edit and apply your AI plan draft.",
};

export default async function PlanDraftPage({
  params,
}: {
  params: Promise<{ id: string; draftId: string }>;
}) {
  const { user, profile } = await requireProfile();
  const { id, draftId } = await params;
  const detail = await getGoalDetail(user.id, id);
  if (!detail) notFound();

  const { goal, drafts } = detail;
  const draft = drafts.find((item) => item.id === draftId) ?? null;
  if (!draft) notFound();

  // Only pending drafts can be reviewed. Anything applied, discarded or
  // superseded sends the user back to the goal where the latest plan lives.
  if (draft.status !== "pending") redirect(`/goals/${goal.id}`);

  const parsedPayload = planDraftPayloadSchema.safeParse(draft.payload);
  if (!parsedPayload.success) {
    return (
      <div className="grid gap-6">
        <div>
          <Link href={`/goals/${goal.id}`} className={buttonClasses("ghost", "sm", "-ml-2")}>
            <ArrowLeft aria-hidden className="h-4 w-4" />
            Back to goal
          </Link>
        </div>
        <PageHeader eyebrow="Plan draft" title={goal.title} />
        <Alert tone="error" title="This draft couldn't be loaded">
          The saved draft is incomplete or in an unexpected format. Nothing in your goal has changed. You can discard this
          draft and generate a fresh one from the goal page.
        </Alert>
        <div>
          <form action={discardDraftAction.bind(null, draft.id)}>
            <button type="submit" className={buttonClasses("outline", "md")}>
              Discard this draft
            </button>
          </form>
        </div>
      </div>
    );
  }

  const today = todayInTimeZone(profile.timezone);
  const regenerateQuota = await checkAiQuota("regenerate_plan", user.id, profile.timezone);

  return (
    <div className="grid gap-6">
      <div>
        <Link href={`/goals/${goal.id}`} className={buttonClasses("ghost", "sm", "-ml-2")}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Back to goal
        </Link>
      </div>

      <PageHeader
        eyebrow="Plan draft · Nothing applied yet"
        title={draft.mode === "regenerate" ? "Review your fresh plan draft" : "Review your plan draft"}
        description={`Shaped for “${goal.title}”. Edit anything that doesn't fit your real week, then apply it to your goal or save it as a draft for later.`}
      />

      <Alert tone="info" title="You stay in control of what changes">
        Applying this draft updates the goal&apos;s target outcome and success definition, and adds the milestones and
        tasks below.
        {draft.mode === "regenerate"
          ? " AI-suggested milestones and tasks you haven't edited or started are replaced; anything you edited, added, completed or started is kept."
          : " You can edit or remove everything afterwards."}{" "}
        Today is {formatDateLong(today)} in your time zone ({profile.timezone}).
      </Alert>

      <DraftEditor
        goalId={goal.id}
        goalTitle={goal.title}
        draftId={draft.id}
        mode={draft.mode}
        initial={parsedPayload.data}
        regenerate={{
          allowed: regenerateQuota.allowed,
          deniedMessage: regenerateQuota.allowed ? undefined : regenerateQuota.message,
          upgrade: regenerateQuota.allowed ? false : regenerateQuota.upgrade,
        }}
      />
    </div>
  );
}
