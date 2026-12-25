import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Flag,
  ListTodo,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { MilestoneForm } from "@/components/goals/MilestoneForm";
import { PlanGenerateButton } from "@/components/goals/PlanGenerateButton";
import { ProgressLogForm } from "@/components/goals/ProgressLogForm";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Alert } from "@/components/ui/Alert";
import { Badge, ProgressBar } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Field, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/Layout";
import { categoryLabel } from "@/lib/domain/categories";
import {
  diffDays,
  formatDateLong,
  formatDateWithYear,
  formatTimestampInZone,
  relativeDayLabel,
  todayInTimeZone,
} from "@/lib/domain/dates";
import { planDraftPayloadSchema, summarizeDraft } from "@/lib/domain/plans";
import { computeGoalProgress } from "@/lib/domain/progress";
import {
  formatMetricValue,
  formatMinutes,
  goalStatusLabel,
  goalStatusTone,
  priorityLabel,
  priorityTone,
  truncate,
} from "@/lib/format";
import { requireProfile } from "@/server/auth";
import {
  archiveGoalAction,
  deleteGoalAction,
  deleteMilestoneAction,
  restoreArchivedGoalAction,
  setTopPriorityAction,
  toggleMilestoneAction,
  updateGoalStatusAction,
  updateGoalPlanNotesAction,
} from "@/server/actions/goals";
import { checkAiQuota } from "@/server/services/ai-quota";
import { getGoalDetail } from "@/server/services/goals";
import { listGoalTitles } from "@/server/services/tasks";

export const metadata: Metadata = {
  title: "Goal",
  description: "Your goal, its plan, milestones, tasks and progress.",
};

const STATUS_OPTIONS = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "paused", label: "Paused" },
] as const;

function errorMessage(code: string | undefined): string | null {
  switch (code) {
    case "limit":
      return "You've reached your plan's active goal limit. Complete, pause or archive a goal, or unlock full access for unlimited goals.";
    case "inactive":
      return "Completed or archived goals can't be set as a top priority.";
    case "top_limit":
      return "You already have three top priorities. Turn one off first, then try again.";
    case "missing":
      return "That goal couldn't be found. It may already have been removed.";
    case "invalid":
      return "That action couldn't be understood. Please try again.";
    case "save":
      return "That change didn't save. Please try again.";
    default:
      return null;
  }
}

export default async function GoalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    restored?: string;
    created?: string;
    updated?: string;
    plan?: string;
    draft?: string;
    template_failed?: string;
    nudge?: string;
    status?: string;
    top?: string;
    error?: string;
  }>;
}) {
  const { user, profile } = await requireProfile();
  const { id } = await params;
  const query = await searchParams;
  const detail = await getGoalDetail(user.id, id);
  if (!detail) notFound();

  const { goal, milestones, tasks, drafts, progressUpdates } = detail;
  const today = todayInTimeZone(profile.timezone);
  const archived = goal.archived_at !== null;
  const progress = computeGoalProgress(goal, milestones);

  const pendingDraft = drafts.find((draft) => draft.status === "pending") ?? null;
  let pendingDraftSummary: { milestones: number; tasks: number; mode: string } | null = null;
  if (pendingDraft) {
    const parsed = planDraftPayloadSchema.safeParse(pendingDraft.payload);
    const counts = parsed.success ? summarizeDraft(parsed.data) : { milestones: 0, tasks: 0 };
    pendingDraftSummary = {
      ...counts,
      mode: pendingDraft.mode === "regenerate" ? "regenerated" : "AI",
    };
  }

  const planQuotaKind = milestones.length > 0 ? "regenerate_plan" : "generate_plan";
  const planQuota = archived
    ? null
    : await checkAiQuota(planQuotaKind, user.id, profile.timezone);

  const goalTitles = await listGoalTitles(user.id);
  const openTasks = tasks.filter((task) => task.status !== "completed");
  const doneTasks = tasks.filter((task) => task.status === "completed");

  const nextMilestone = milestones.find((m) => m.status !== "completed") ?? null;
  const nextOpenTask = openTasks[0] ?? null;
  const addTaskHref = `/tasks/new?goal_id=${goal.id}&return_to=${encodeURIComponent(`/goals/${goal.id}`)}`;

  const error = errorMessage(query.error);
  const hasAssumptions = goal.assumptions.length > 0;
  const hasObstacles = goal.obstacles.length > 0;
  const hasRoutine = goal.weekly_routine.length > 0;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/goals" className={buttonClasses("ghost", "sm", "-ml-2")}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          All goals
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/goals/${goal.id}/edit`} className={buttonClasses("outline", "sm")}>
            <Pencil aria-hidden className="h-3.5 w-3.5" />
            Edit goal
          </Link>
          {archived ? (
            <form action={restoreArchivedGoalAction.bind(null, goal.id)}>
              <Button type="submit" variant="dark" size="sm">
                <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                Restore to active
              </Button>
            </form>
          ) : (
            <ConfirmButton
              title="Archive this goal?"
              description="Archiving hides the goal from your active list and keeps its milestones, tasks and history. You can restore it from the archive at any time."
              confirmLabel="Archive goal"
              triggerLabel={
                <>
                  <Archive aria-hidden className="h-3.5 w-3.5" />
                  Archive
                </>
              }
              triggerVariant="outline"
              confirmVariant="dark"
              action={archiveGoalAction.bind(null, goal.id)}
            />
          )}
          <ConfirmButton
            title="Delete this goal?"
            description="This moves the goal, its milestones, tasks and progress history out of your planner. You'll get a brief chance to undo right after."
            confirmLabel="Delete goal"
            triggerLabel={
              <>
                <Trash2 aria-hidden className="h-3.5 w-3.5" />
                Delete
              </>
            }
            triggerVariant="ghost"
            triggerClassName="text-danger hover:bg-danger-soft"
            action={deleteGoalAction.bind(null, goal.id)}
          />
        </div>
      </div>

      {/* Notices */}
      {query.restored === "1" ? (
        <Alert tone="success">Goal restored. It&apos;s back in your planner.</Alert>
      ) : null}
      {query.created === "1" ? (
        <Alert tone="success">Goal created. Add milestones and tasks below, or draft a plan with AI.</Alert>
      ) : null}
      {query.updated === "1" ? <Alert tone="success">Goal details saved.</Alert> : null}
      {query.plan === "applied" ? (
        <Alert tone="success">
          Plan applied. Your milestones and tasks are ready below — edit anything that doesn&apos;t fit your week.
        </Alert>
      ) : null}
      {query.plan === "notes-updated" ? (
        <Alert tone="success">Plan notes saved. Future AI regenerations will not overwrite them.</Alert>
      ) : null}
      {query.plan === "notes-error" ? <Alert tone="error">We couldn&apos;t save those plan notes. Please try again.</Alert> : null}
      {query.draft === "discarded" ? <Alert tone="info">Plan draft discarded. Your goal is unchanged.</Alert> : null}
      {query.template_failed === "1" ? (
        <Alert tone="warning">
          Your goal was created, but the starter template couldn&apos;t be loaded as a draft. You can add milestones and
          tasks below, or try generating a plan.
        </Alert>
      ) : null}
      {query.nudge === "priority" ? (
        <Alert tone="info" title="A note on high-priority goals">
          This goal is marked high priority, and you now have more than three active high-priority goals. That&apos;s a
          quick route to feeling stretched — consider lowering the priority on one, or keep the rest as medium until
          this one moves.
        </Alert>
      ) : null}
      {query.status && query.status !== goal.status ? (
        <Alert tone="info">
          Status is now {goalStatusLabel(goal.status).toLowerCase()}.{" "}
          {goal.status === "completed" ? "Well done — take a moment to note what worked." : null}
        </Alert>
      ) : null}
      {query.top === "1" ? (
        <Alert tone="success">Pinned as a top priority. It now appears first on your planner.</Alert>
      ) : null}
      {query.top === "0" ? <Alert tone="info">Removed from top priorities.</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {archived ? (
        <Alert tone="warning" title="This goal is archived">
          It won&apos;t appear in Today, Week, Month or your active goals. Restore it whenever it&apos;s ready for
          attention again.
        </Alert>
      ) : null}

      {/* Header */}
      <PageHeader
        eyebrow={categoryLabel(goal.category, goal.custom_category)}
        title={goal.title}
        description={goal.description || undefined}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={goalStatusTone(goal.status)}>{goalStatusLabel(goal.status)}</Badge>
            <Badge tone={priorityTone(goal.priority)}>{priorityLabel(goal.priority)} priority</Badge>
            {goal.is_top_priority && goal.status !== "completed" ? (
              <Badge tone="dark" icon={<Lock aria-hidden className="h-3 w-3 text-gold" />}>
                Top priority
              </Badge>
            ) : null}
          </div>
        }
      />

      {/* Pending draft banner */}
      {pendingDraft && pendingDraftSummary ? (
        <section
          aria-label="Pending AI plan draft"
          className="flex flex-col gap-4 rounded-card border-2 border-ink bg-paper p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold text-ink">
              <Sparkles aria-hidden className="h-5 w-5" />
            </span>
            <div>
              <p className="eyebrow text-muted">Draft waiting for your review</p>
              <h2 className="mt-1 font-heading text-lg font-bold text-ink">
                Your {pendingDraftSummary.mode} plan draft is ready
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                {pendingDraftSummary.milestones} {pendingDraftSummary.milestones === 1 ? "milestone" : "milestones"} and{" "}
                {pendingDraftSummary.tasks} {pendingDraftSummary.tasks === 1 ? "task" : "tasks"} suggested. Nothing has
                been added to your goal yet — review, edit and apply it when you&apos;re happy.
              </p>
            </div>
          </div>
          <Link href={`/goals/${goal.id}/draft/${pendingDraft.id}`} className={buttonClasses("primary", "md", "shrink-0")}>
            Review draft
          </Link>
        </section>
      ) : null}

      {/* Progress + focus */}
      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow text-muted">Progress</p>
              <p className="mt-1 font-heading text-3xl font-extrabold tabular-nums text-ink">{progress.percent}%</p>
              <p className="mt-1 text-sm text-muted">
                {progress.mode === "manual"
                  ? goal.manual_target !== null
                    ? `${formatMetricValue(goal.manual_current, goal.manual_unit)} of ${formatMetricValue(goal.manual_target, goal.manual_unit)}`
                    : "Manual progress tracking"
                  : progress.totalMilestones > 0
                    ? `${progress.completedMilestones} of ${progress.totalMilestones} milestones complete`
                    : "No milestones yet — add one or generate a plan draft."}
              </p>
            </div>
            {goal.target_date ? (
              <div className="text-right">
                <p className="eyebrow text-muted">Target date</p>
                <p
                  className={
                    goal.target_date < today && goal.status !== "completed"
                      ? "mt-1 text-sm font-bold text-danger"
                      : "mt-1 text-sm font-bold text-ink"
                  }
                >
                  {formatDateLong(goal.target_date)}
                </p>
                <p className="text-[12.5px] text-muted">
                  {goal.status === "completed"
                    ? "Completed"
                    : goal.target_date < today
                      ? `${Math.abs(diffDays(goal.target_date, today))} days past`
                      : relativeDayLabel(goal.target_date, today)}
                </p>
              </div>
            ) : (
              <Badge tone="outline">Open-ended</Badge>
            )}
          </div>
          <ProgressBar value={progress.percent} label={`${goal.title} progress`} className="mt-4" />

          {/* Status + top priority controls */}
          <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-3 border-t border-line pt-4">
            {!archived ? (
              <form action={updateGoalStatusAction.bind(null, goal.id)} className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-[12.5px] font-bold text-muted">
                  Goal status
                  <select
                    name="status"
                    defaultValue={goal.status}
                    className="h-9 rounded-lg border border-line-strong bg-paper px-3 text-sm font-normal text-ink"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="submit" variant="outline" size="sm">
                  Update status
                </Button>
              </form>
            ) : null}

            {!archived && goal.status !== "completed" ? (
              <form action={setTopPriorityAction.bind(null, goal.id)}>
                <input type="hidden" name="make_top" value={goal.is_top_priority ? "false" : "true"} />
                <Button type="submit" variant={goal.is_top_priority ? "subtle" : "outline"} size="sm">
                  <Lock aria-hidden className="h-3.5 w-3.5" />
                  {goal.is_top_priority ? "Remove from top priorities" : "Make a top priority"}
                </Button>
              </form>
            ) : null}
          </div>
        </section>

        <section className="rounded-card border border-ink bg-ink p-5 text-white sm:p-6">
          <p className="eyebrow text-gold">Next useful step</p>
          {nextOpenTask ? (
            <>
              <p className="mt-2 text-[15px] font-bold leading-6 text-white">{nextOpenTask.title}</p>
              <p className="mt-1 text-[13px] leading-5 text-white/70">
                {nextOpenTask.due_date
                  ? nextOpenTask.due_date < today
                    ? `Overdue · was due ${formatDateWithYear(nextOpenTask.due_date)}`
                    : nextOpenTask.due_date === today
                      ? "Due today"
                      : `Due ${relativeDayLabel(nextOpenTask.due_date, today).toLowerCase()} · ${formatDateWithYear(nextOpenTask.due_date)}`
                  : "No due date yet"}
                {nextOpenTask.estimate_minutes ? ` · ${formatMinutes(nextOpenTask.estimate_minutes)}` : ""}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {goal.status === "not_started" ? (
                  <form action={updateGoalStatusAction.bind(null, goal.id)}>
                    <input type="hidden" name="status" value="in_progress" />
                    <Button type="submit" variant="primary" size="sm">
                      Mark goal in progress
                    </Button>
                  </form>
                ) : null}
                <Link href="/today" className={buttonClasses("outline", "sm", "border-white/25 bg-transparent text-white hover:bg-white/10")}>
                  Open Today
                </Link>
              </div>
            </>
          ) : nextMilestone ? (
            <>
              <p className="mt-2 text-[15px] font-bold leading-6 text-white">{nextMilestone.title}</p>
              <p className="mt-1 text-[13px] leading-5 text-white/70">
                Next milestone{nextMilestone.due_date ? ` · target ${formatDateWithYear(nextMilestone.due_date)}` : ""}. No
                open tasks linked yet.
              </p>
              <div className="mt-4">
                <Link
                  href={addTaskHref}
                  className={buttonClasses("primary", "sm")}
                >
                  <Plus aria-hidden className="h-3.5 w-3.5" />
                  Add a task
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-[15px] font-bold leading-6 text-white">Give this goal its first steps.</p>
              <p className="mt-1 text-[13px] leading-5 text-white/70">
                Add a milestone and a task, or draft a plan with AI and edit it until it fits your real week.
              </p>
              <div className="mt-4">
                <a href="#milestones" className={buttonClasses("primary", "sm")}>
                  Add a milestone
                </a>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Details */}
      <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
            <Target aria-hidden className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-heading text-lg font-bold text-ink">What you&apos;re working toward</h2>
            <p className="mt-0.5 text-[13px] text-muted">The outcome and definition of done you set for this goal.</p>
          </div>
        </div>
        <dl className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="eyebrow text-muted">Target outcome</dt>
            <dd className="mt-1.5 text-[15px] leading-7 text-ink-soft">
              {goal.target_outcome || <span className="text-muted">Not set yet. Edit the goal to add one.</span>}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-muted">How you&apos;ll know you&apos;ve succeeded</dt>
            <dd className="mt-1.5 text-[15px] leading-7 text-ink-soft">
              {goal.success_definition || <span className="text-muted">Not set yet. Edit the goal to add one.</span>}
            </dd>
          </div>
        </dl>
        {goal.description ? (
          <div className="mt-5 border-t border-line pt-4">
            <p className="eyebrow text-muted">Why this matters</p>
            <p className="mt-1.5 whitespace-pre-line text-[15px] leading-7 text-ink-soft">{goal.description}</p>
          </div>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-line pt-4 text-[12.5px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays aria-hidden className="h-3.5 w-3.5" />
            Created {formatTimestampInZone(goal.created_at, profile.timezone)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Flag aria-hidden className="h-3.5 w-3.5" />
            Progress tracked by {goal.progress_mode === "manual" ? "manual updates" : "milestones"}
          </span>
        </div>
      </section>

      {/* Plan with AI + plan extras */}
      {!archived ? (
        <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
                <Sparkles aria-hidden className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-heading text-lg font-bold text-ink">
                  {milestones.length > 0 ? "Regenerate a plan draft" : "Draft a plan with AI"}
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
                  {milestones.length > 0
                    ? "Create a fresh suggestion shaped around your goal, onboarding context and current workload. It arrives as a draft — nothing changes until you review and apply it, and applying keeps anything you edited, added or already started."
                    : "Turn this goal into a milestone plan with tasks, obstacles and a weekly routine. You'll review every line before anything is added."}
                </p>
                <p className="mt-1 text-[12.5px] text-muted">
                  {planQuotaKind === "regenerate_plan"
                    ? "Regeneration uses your plan regeneration allowance."
                    : "Uses one AI plan generation from your allowance."}
                </p>
              </div>
            </div>
            <div className="shrink-0 sm:pl-4">
              {pendingDraft ? (
                <Link
                  href={`/goals/${goal.id}/draft/${pendingDraft.id}`}
                  className={buttonClasses("outline", "md")}
                >
                  Review current draft
                </Link>
              ) : planQuota ? (
                <PlanGenerateButton
                  goalId={goal.id}
                  mode={planQuotaKind === "regenerate_plan" ? "regenerate" : "initial"}
                  allowed={planQuota.allowed}
                  deniedMessage={planQuota.allowed ? undefined : planQuota.message}
                  upgrade={planQuota.allowed ? false : planQuota.upgrade}
                  label={milestones.length > 0 ? "Regenerate plan draft" : "Draft a plan with AI"}
                />
              ) : null}
            </div>
          </div>

          <div className="mt-6 grid gap-5 border-t border-line pt-5 lg:grid-cols-3">
              {hasAssumptions ? (
                <div>
                  <h3 className="flex items-center gap-1.5 font-heading text-sm font-bold text-ink">
                    <TriangleAlert aria-hidden className="h-4 w-4 text-ink" />
                    Assumptions to check
                  </h3>
                  <ul className="mt-2 grid gap-1.5 text-[13.5px] leading-6 text-ink-soft">
                    {goal.assumptions.map((item, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-strong" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {hasObstacles ? (
                <div>
                  <h3 className="flex items-center gap-1.5 font-heading text-sm font-bold text-ink">
                    <ShieldAlert aria-hidden className="h-4 w-4 text-ink" />
                    Obstacles &amp; responses
                  </h3>
                  <ul className="mt-2 grid gap-2.5 text-[13.5px] leading-6 text-ink-soft">
                    {goal.obstacles.map((item, index) => (
                      <li key={index}>
                        <p className="font-bold text-ink">{item.obstacle}</p>
                        <p className="text-muted">{item.response}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {hasRoutine ? (
                <div>
                  <h3 className="flex items-center gap-1.5 font-heading text-sm font-bold text-ink">
                    <Clock aria-hidden className="h-4 w-4 text-ink" />
                    Weekly routine
                  </h3>
                  <ul className="mt-2 grid gap-2 text-[13.5px] leading-6 text-ink-soft">
                    {goal.weekly_routine.map((item, index) => (
                      <li key={index} className="flex items-start justify-between gap-3">
                        <span>
                          <span className="font-bold text-ink">{item.day}</span> · {item.activity}
                        </span>
                        <span className="shrink-0 text-[12px] font-bold text-muted">{formatMinutes(item.minutes)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
          </div>

          <details className="mt-5 rounded-xl border border-line bg-sand/40 px-4 py-3 sm:px-5">
            <summary className="cursor-pointer list-none text-[13.5px] font-bold text-ink [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2">
                <Pencil aria-hidden className="h-3.5 w-3.5" />
                Edit assumptions, obstacles &amp; weekly routine
              </span>
            </summary>
            <form action={updateGoalPlanNotesAction.bind(null, goal.id)} className="mt-4 grid gap-4">
              <Field
                label="Assumptions to check (one per line)"
                htmlFor="plan-notes-assumptions"
                hint="Short guesses behind this plan that you can change."
              >
                <Textarea
                  id="plan-notes-assumptions"
                  name="assumptions"
                  rows={3}
                  defaultValue={goal.assumptions.join("\n")}
                  placeholder="I can give about 3 hours a week to this goal"
                />
              </Field>
              <Field
                label="Obstacles & responses (one per line, Obstacle | Response)"
                htmlFor="plan-notes-obstacles"
              >
                <Textarea
                  id="plan-notes-obstacles"
                  name="obstacles"
                  rows={3}
                  defaultValue={goal.obstacles.map((item) => `${item.obstacle} | ${item.response}`).join("\n")}
                  placeholder="Busy weeks | Do the 15-minute version instead of skipping"
                />
              </Field>
              <Field
                label="Weekly routine (one per line, Day | Activity | Minutes)"
                htmlFor="plan-notes-routine"
                hint="Days: Mon, Tue, Wed, Thu, Fri, Sat, Sun."
              >
                <Textarea
                  id="plan-notes-routine"
                  name="weekly_routine"
                  rows={3}
                  defaultValue={goal.weekly_routine.map((item) => `${item.day} | ${item.activity} | ${item.minutes}`).join("\n")}
                  placeholder="Mon | Review the next step | 15"
                />
              </Field>
              <div>
                <Button type="submit" variant="dark" size="sm">
                  Save plan notes
                </Button>
              </div>
            </form>
          </details>
        </section>
      ) : null}

      {/* Milestones */}
      <section id="milestones" className="scroll-mt-24 rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
              <Flag aria-hidden className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">Milestones</h2>
              <p className="mt-0.5 text-sm leading-6 text-muted">
                The checkpoints on the way to your outcome. Tick one off when it&apos;s truly done.
                {goal.progress_mode === "milestones" && progress.totalMilestones > 0
                  ? ` Progress: ${progress.completedMilestones} of ${progress.totalMilestones}.`
                  : ""}
              </p>
            </div>
          </div>
          <details className="w-full sm:w-auto">
            <summary className={buttonClasses("primary", "sm", "list-none [&::-webkit-details-marker]:hidden")}>
              <Plus aria-hidden className="h-4 w-4" />
              Add milestone
            </summary>
            <div className="mt-3 rounded-xl border border-line bg-sand/50 p-4 sm:w-[440px]">
              <MilestoneForm goalId={goal.id} mode="add" />
            </div>
          </details>
        </div>

        {milestones.length === 0 ? (
          <p className="mt-5 rounded-xl border border-dashed border-line-strong bg-sand/40 px-4 py-6 text-center text-sm leading-6 text-muted">
            No milestones yet. Add your first checkpoint above, or let AI draft a plan you can edit.
          </p>
        ) : (
          <ol className="mt-5 grid gap-3">
            {milestones.map((milestone, index) => {
              const done = milestone.status === "completed";
              const overdue = !done && milestone.due_date !== null && milestone.due_date < today;
              return (
                <li
                  key={milestone.id}
                  className={
                    done
                      ? "rounded-xl border border-line bg-sand/40 p-4"
                      : "rounded-xl border border-line bg-paper p-4"
                  }
                >
                  <div className="flex items-start gap-3">
                    <form action={toggleMilestoneAction.bind(null, milestone.id)} className="shrink-0">
                      <button
                        type="submit"
                        aria-label={done ? `Mark milestone not complete: ${milestone.title}` : `Complete milestone: ${milestone.title}`}
                        title={done ? "Mark as not complete" : "Mark milestone complete"}
                        className={
                          done
                            ? "mt-0.5 grid h-7 w-7 place-items-center rounded-lg border-2 border-success bg-success text-white transition-colors hover:bg-success/90"
                            : "mt-0.5 grid h-7 w-7 place-items-center rounded-lg border-2 border-line-strong bg-paper text-transparent transition-colors hover:border-ink hover:text-ink"
                        }
                      >
                        {done ? (
                          <CheckCircle2 aria-hidden className="h-4 w-4" />
                        ) : (
                          <Circle aria-hidden className="h-4 w-4" />
                        )}
                      </button>
                    </form>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <h3
                          className={
                            done
                              ? "text-[15px] font-bold leading-6 text-muted line-through decoration-muted/60"
                              : "text-[15px] font-bold leading-6 text-ink"
                          }
                        >
                          {milestone.title}
                        </h3>
                        {done ? <Badge tone="success">Complete</Badge> : null}
                        {overdue ? <Badge tone="danger">Overdue</Badge> : null}
                        {milestone.due_date && !done ? (
                          <span className="text-[12.5px] text-muted">
                            {milestone.due_date === today
                              ? "Due today"
                              : milestone.due_date < today
                                ? `Was due ${formatDateWithYear(milestone.due_date)}`
                                : `Target ${formatDateWithYear(milestone.due_date)}`}
                          </span>
                        ) : null}
                      </div>
                      {milestone.description ? (
                        <p className="mt-1 text-[13.5px] leading-6 text-muted">{milestone.description}</p>
                      ) : null}
                      {done && milestone.completed_at ? (
                        <p className="mt-1 text-[12px] text-muted">
                          Completed {formatTimestampInZone(milestone.completed_at, profile.timezone)}
                        </p>
                      ) : null}

                      <details className="group mt-2">
                        <summary className="inline-flex list-none items-center gap-1 rounded-md px-1 py-0.5 text-[12.5px] font-bold text-muted transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
                          Edit or remove
                        </summary>
                        <div className="mt-2 grid gap-3 rounded-lg border border-line bg-sand/60 p-3.5">
                          <MilestoneForm
                            goalId={goal.id}
                            mode="edit"
                            milestone={{
                              id: milestone.id,
                              title: milestone.title,
                              description: milestone.description,
                              due_date: milestone.due_date,
                            }}
                          />
                          <div className="border-t border-line pt-3">
                            <ConfirmButton
                              title="Remove this milestone?"
                              description="Tasks linked to it stay in your planner but become unlinked from this milestone. This can't be undone."
                              confirmLabel="Remove milestone"
                              triggerLabel={
                                <>
                                  <Trash2 aria-hidden className="h-3.5 w-3.5" />
                                  Remove milestone
                                </>
                              }
                              triggerVariant="ghost"
                              triggerClassName="text-danger hover:bg-danger-soft"
                              action={deleteMilestoneAction.bind(null, milestone.id)}
                            />
                          </div>
                        </div>
                      </details>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Tasks */}
      <section id="tasks" className="scroll-mt-24 rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
              <ListTodo aria-hidden className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">Tasks</h2>
              <p className="mt-0.5 text-sm leading-6 text-muted">
                {openTasks.length === 0 && doneTasks.length === 0
                  ? "Small actions that move this goal forward."
                  : `${openTasks.length} open · ${doneTasks.length} completed`}
              </p>
            </div>
          </div>
          <Link href={addTaskHref} className={buttonClasses("dark", "sm")}>
            <Plus aria-hidden className="h-4 w-4" />
            Add task
          </Link>
        </div>

        {tasks.length === 0 ? (
          <p className="mt-5 rounded-xl border border-dashed border-line-strong bg-sand/40 px-4 py-6 text-center text-sm leading-6 text-muted">
            No tasks linked to this goal yet. Add one small next action — you can schedule it for a specific day or leave
            it open.
          </p>
        ) : (
          <div className="mt-5 grid gap-5">
            {openTasks.length > 0 ? (
              <div className="grid gap-2.5">
                <h3 className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">Open</h3>
                {openTasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    today={today}
                    returnTo={`/goals/${goal.id}`}
                    goalTitles={goalTitles}
                  />
                ))}
              </div>
            ) : null}
            {doneTasks.length > 0 ? (
              <details className="group">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md px-1 py-0.5 text-[13px] font-bold text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
                  Completed tasks ({doneTasks.length})
                </summary>
                <div className="mt-2.5 grid gap-2.5">
                  {doneTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      today={today}
                      returnTo={`/goals/${goal.id}`}
                      goalTitles={goalTitles}
                    />
                  ))}
                </div>
              </details>
            ) : null}
          </div>
        )}
      </section>

      {/* Manual progress */}
      {goal.progress_mode === "manual" ? (
        <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
              <TrendingUp aria-hidden className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">Log progress</h2>
              <p className="mt-0.5 text-sm leading-6 text-muted">
                Record the value you&apos;re tracking{goal.manual_unit ? ` (${goal.manual_unit})` : ""}. Your goal&apos;s
                current value updates to the latest entry.
                {goal.manual_target !== null ? (
                  <>
                    {" "}
                    Target: <strong className="font-bold text-ink-soft">{formatMetricValue(goal.manual_target, goal.manual_unit)}</strong>.
                  </>
                ) : null}
              </p>
            </div>
          </div>

          {goal.status === "completed" ? (
            <Alert tone="info" className="mt-4">
              This goal is completed. Reopen it (set status to In progress) if you want to log more progress.
            </Alert>
          ) : (
            <div className="mt-4">
              <ProgressLogForm goalId={goal.id} initialValue={String(goal.manual_current)} unit={goal.manual_unit} />
            </div>
          )}

          {progressUpdates.length > 0 ? (
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">Recent updates</h3>
              <ul className="mt-3 grid gap-2.5">
                {progressUpdates.map((update) => (
                  <li key={update.id} className="flex items-start justify-between gap-3 rounded-lg bg-sand/50 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">
                        {formatMetricValue(update.value, goal.manual_unit)}
                        {goal.manual_target !== null && update.value >= goal.manual_target ? (
                          <Badge tone="success" className="ml-2 align-middle">
                            Target reached
                          </Badge>
                        ) : null}
                      </p>
                      {update.note ? <p className="mt-0.5 text-[13px] leading-5 text-muted">{update.note}</p> : null}
                    </div>
                    <p className="shrink-0 text-[12px] text-muted">
                      {formatTimestampInZone(update.recorded_at || update.created_at, profile.timezone)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Footer reminder */}
      <p className="px-1 text-center text-[12.5px] leading-5 text-muted">
        {truncate("Everything on this page belongs to your account and is private to you.", 120)}
      </p>
    </div>
  );
}
