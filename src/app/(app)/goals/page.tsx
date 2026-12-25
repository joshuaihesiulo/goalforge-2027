import type { Metadata } from "next";
import Link from "next/link";
import { Archive, Filter, Plus, RotateCcw, Search, Target, Undo2 } from "lucide-react";
import { GoalCard } from "@/components/goals/GoalCard";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui/Layout";
import { GOAL_CATEGORIES } from "@/lib/domain/categories";
import { todayInTimeZone } from "@/lib/domain/dates";
import { countHighPriorityActive, shouldNudgeHighPriority } from "@/lib/domain/priorities";
import { priorityRank, statusRank } from "@/lib/format";
import { goalStatusSchema, uuidSchema } from "@/lib/validation";
import { requireProfile } from "@/server/auth";
import { restoreArchivedGoalAction, undoDeleteGoalAction } from "@/server/actions/goals";
import { getSoftDeletedGoal, listGoalsWithMilestones } from "@/server/services/goals";

export const metadata: Metadata = {
  title: "Goals",
  description: "Every goal you're working on, pinned priorities and your archive.",
};

const CATEGORY_VALUES = new Set<string>(GOAL_CATEGORIES.map((c) => c.value));

export default async function GoalsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    priority?: string;
    category?: string;
    q?: string;
    archived?: string;
    deleted?: string;
    error?: string;
  }>;
}) {
  const { user, profile } = await requireProfile();
  const params = await searchParams;
  const today = todayInTimeZone(profile.timezone);
  const goals = await listGoalsWithMilestones(user.id);

  const viewArchived = params.archived === "1";
  const statusFilter = goalStatusSchema.safeParse(params.status).success ? params.status! : "";
  const priorityFilter =
    params.priority === "high" || params.priority === "medium" || params.priority === "low" ? params.priority : "";
  const categoryFilter = params.category && CATEGORY_VALUES.has(params.category) ? params.category : "";
  const query = (params.q ?? "").trim().slice(0, 80);

  const activeGoals = goals.filter((g) => g.archived_at === null);
  const archivedGoals = goals.filter((g) => g.archived_at !== null);
  const topPriorities = activeGoals
    .filter((g) => g.is_top_priority && g.status !== "completed")
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority));

  const highPriorityCount = countHighPriorityActive(goals);
  const showNudge = shouldNudgeHighPriority(goals);

  const hasFilters = Boolean(statusFilter || priorityFilter || categoryFilter || query);

  const source = viewArchived ? archivedGoals : activeGoals;
  const filtered = source
    .filter((g) => {
      if (statusFilter && g.status !== statusFilter) return false;
      if (priorityFilter && g.priority !== priorityFilter) return false;
      if (categoryFilter && g.category !== categoryFilter) return false;
      if (query) {
        const haystack = `${g.title} ${g.description} ${g.target_outcome} ${g.custom_category ?? ""}`.toLowerCase();
        if (!haystack.includes(query.toLowerCase())) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.is_top_priority !== b.is_top_priority) return a.is_top_priority ? -1 : 1;
      const statusDiff = statusRank(a.status) - statusRank(b.status);
      if (statusDiff !== 0) return statusDiff;
      const priorityDiff = priorityRank(a.priority) - priorityRank(b.priority);
      if (priorityDiff !== 0) return priorityDiff;
      return b.created_at.localeCompare(a.created_at);
    });

  let deletedGoal: { id: string; title: string } | null = null;
  if (params.deleted && uuidSchema.safeParse(params.deleted).success) {
    const row = await getSoftDeletedGoal(user.id, params.deleted);
    if (row) deletedGoal = { id: row.id, title: row.title };
  }

  const errorMessage =
    params.error === "limit"
      ? `You've reached your plan's active goal limit. Complete, pause or archive a goal, or unlock full access for unlimited goals.`
      : params.error === "missing"
        ? "That goal couldn't be found. It may already have been removed."
        : params.error === "save"
          ? "That action didn't save. Please try again."
          : null;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Your goals"
        title={viewArchived ? "Archived goals" : "Goals"}
        description={
          viewArchived
            ? "Goals you've set aside. Restore one whenever it's ready for your attention again."
            : "The outcomes you're working toward. Up to three top priorities stay pinned first."
        }
        actions={
          <>
            <Link
              href={viewArchived ? "/goals" : "/goals?archived=1"}
              className={buttonClasses("outline", "md")}
            >
              {viewArchived ? <Target aria-hidden className="h-4 w-4" /> : <Archive aria-hidden className="h-4 w-4" />}
              {viewArchived ? "Active goals" : `Archive${archivedGoals.length ? ` (${archivedGoals.length})` : ""}`}
            </Link>
            <Link href="/goals/new" className={buttonClasses("primary", "md")}>
              <Plus aria-hidden className="h-4 w-4" />
              New goal
            </Link>
          </>
        }
      />

      {deletedGoal ? (
        <Alert
          tone="info"
          title={`“${deletedGoal.title}” was deleted.`}
          action={
            <form action={undoDeleteGoalAction.bind(null, deletedGoal.id)}>
              <Button type="submit" variant="dark" size="sm">
                <Undo2 aria-hidden className="h-4 w-4" />
                Undo
              </Button>
            </form>
          }
        >
          Changed your mind? Undo puts it back with its milestones and tasks.
        </Alert>
      ) : null}

      {params.archived === "1" && archivedGoals.length === 0 && !hasFilters ? (
        <Alert tone="success">Goal moved to your archive. You can restore it from here at any time.</Alert>
      ) : null}

      {errorMessage ? (
        <Alert
          tone="error"
          action={
            params.error === "limit" ? (
              <Link href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
                See full access
              </Link>
            ) : undefined
          }
        >
          {errorMessage}
        </Alert>
      ) : null}

      {showNudge && !viewArchived ? (
        <Alert tone="warning" title="Reality check: you have a lot marked high priority">
          {highPriorityCount} active goals are marked high priority. Consider lowering the priority on one or two so your
          weekly plan stays realistic — GOAL-FORCE won&apos;t stop you, it&apos;s just a nudge.
        </Alert>
      ) : null}

      {!viewArchived && !hasFilters && topPriorities.length > 0 ? (
        <section aria-labelledby="top-priorities-heading" className="grid gap-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow flex items-center gap-2 text-muted">
                <span aria-hidden className="h-0.5 w-5 bg-gold" />
                Pinned first
              </p>
              <h2 id="top-priorities-heading" className="mt-1 font-heading text-xl font-extrabold text-ink">
                Top priorities
              </h2>
            </div>
            <span className="text-[13px] font-bold text-muted">{topPriorities.length} of 3</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {topPriorities.map((goal) => (
              <GoalCard key={goal.id} goal={goal} today={today} featured />
            ))}
          </div>
        </section>
      ) : null}

      {!viewArchived ? (
        <form method="get" action="/goals" className="rounded-card border border-line bg-paper p-4 sm:p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <Filter aria-hidden className="h-4 w-4 text-muted" />
            Filter goals
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto] lg:items-end">
            <Field label="Search" htmlFor="goal-search">
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input id="goal-search" name="q" defaultValue={query} placeholder="Title or detail" className="pl-9" />
              </div>
            </Field>
            <Field label="Status" htmlFor="goal-status-filter">
              <Select id="goal-status-filter" name="status" defaultValue={statusFilter}>
                <option value="">Any status</option>
                <option value="not_started">Not started</option>
                <option value="in_progress">In progress</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </Select>
            </Field>
            <Field label="Priority" htmlFor="goal-priority-filter">
              <Select id="goal-priority-filter" name="priority" defaultValue={priorityFilter}>
                <option value="">Any priority</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </Field>
            <Field label="Category" htmlFor="goal-category-filter">
              <Select id="goal-category-filter" name="category" defaultValue={categoryFilter}>
                <option value="">All categories</option>
                {GOAL_CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex gap-2">
              <button type="submit" className={buttonClasses("dark", "md")}>
                Apply
              </button>
              {hasFilters ? (
                <Link href="/goals" className={buttonClasses("ghost", "md")}>
                  Clear
                </Link>
              ) : null}
            </div>
          </div>
        </form>
      ) : null}

      <section aria-labelledby="goals-list-heading" className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="goals-list-heading" className="font-heading text-xl font-extrabold text-ink">
            {viewArchived ? "Archived" : hasFilters ? "Matching goals" : "All active goals"}
          </h2>
          <p className="text-[13px] font-bold text-muted">
            {filtered.length} {filtered.length === 1 ? "goal" : "goals"}
          </p>
        </div>

        {filtered.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((goal) => (
              <div key={goal.id} className="grid gap-2">
                <GoalCard goal={goal} today={today} />
                {viewArchived ? (
                  <form action={restoreArchivedGoalAction.bind(null, goal.id)}>
                    <Button type="submit" variant="outline" size="sm" className="w-full">
                      <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                      Restore to active goals
                    </Button>
                  </form>
                ) : null}
              </div>
            ))}
          </div>
        ) : source.length === 0 && !hasFilters ? (
          viewArchived ? (
            <EmptyState
              icon={<Archive aria-hidden className="h-5 w-5" />}
              title="Nothing archived"
              description="When you archive a goal, it moves here out of the way. You can restore it any time."
              action={<LinkButton href="/goals" variant="outline">Back to active goals</LinkButton>}
            />
          ) : (
            <EmptyState
              icon={<Target aria-hidden className="h-5 w-5" />}
              title="No goals yet"
              description="Start with one meaningful outcome. Describe it in your own words, pick a template, or write it yourself — every detail stays editable."
              action={
                <LinkButton href="/goals/new">
                  <Plus aria-hidden className="h-4 w-4" />
                  Create your first goal
                </LinkButton>
              }
            />
          )
        ) : (
          <EmptyState
            icon={<Search aria-hidden className="h-5 w-5" />}
            title="No goals match those filters"
            description="Try clearing a filter or broadening your search."
            action={
              <Link href={viewArchived ? "/goals?archived=1" : "/goals"} className={buttonClasses("outline", "md")}>
                Clear filters
              </Link>
            }
          />
        )}
      </section>
    </div>
  );
}
