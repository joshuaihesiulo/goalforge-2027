import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { GoalForm } from "@/components/goals/GoalForm";
import { goalToPrefill } from "@/lib/domain/goal-prefill";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { requireProfile } from "@/server/auth";
import { getGoalDetail } from "@/server/services/goals";

export const metadata: Metadata = {
  title: "Edit goal",
  description: "Update your goal's title, outcome, target date, priority and progress tracking.",
};

export default async function EditGoalPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireProfile();
  const { id } = await params;
  const detail = await getGoalDetail(user.id, id);
  if (!detail) notFound();
  const { goal } = detail;

  return (
    <div className="grid gap-6">
      <div>
        <Link href={`/goals/${goal.id}`} className={buttonClasses("ghost", "sm", "-ml-2")}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Back to goal
        </Link>
      </div>

      <PageHeader
        eyebrow="Edit goal"
        title={goal.title}
        description="Refine the outcome, target date or priority as things change. Milestones, tasks and progress history stay intact."
      />

      {goal.archived_at ? (
        <Alert tone="info">
          This goal is archived. You can still edit its details — restore it from the goal page when you want it back in
          your active planner.
        </Alert>
      ) : null}

      <GoalForm mode="edit" goalId={goal.id} initial={goalToPrefill(goal)} />
    </div>
  );
}
