import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CalendarRange, CheckCircle2, ListTodo, Plus, Target } from "lucide-react";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { EmptyState, PageHeader, StatTile } from "@/components/ui/Layout";
import { SubmitButton } from "@/components/ui/SubmitButton";
import {
  formatDateShort,
  formatMonthYear,
  getMonthRange,
  getWeekRange,
  todayInTimeZone,
} from "@/lib/domain/dates";
import type { Task } from "@/lib/db/types";
import { addBreakdownTargetAction } from "@/server/actions/breakdown";
import { requireProfile } from "@/server/auth";
import { listGoalsWithMilestones } from "@/server/services/goals";
import { listGoalTitles, listTasks } from "@/server/services/tasks";

export const metadata: Metadata = {
  title: "Targets & to-do",
  description: "Break your goals into monthly targets, weekly targets and a daily to-do list.",
};

function QuickAdd({
  level,
  label,
  defaultDate,
  hint,
  goalOptions,
}: {
  level: "monthly" | "weekly" | "daily";
  label: string;
  defaultDate: string;
  hint: string;
  goalOptions: { id: string; title: string }[];
}) {
  return (
    <details className="rounded-xl border border-line bg-sand/40 px-4 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[13.5px] font-bold text-ink [&::-webkit-details-marker]:hidden">
        <Plus aria-hidden className="h-4 w-4" />
        {label}
      </summary>
      <form action={addBreakdownTargetAction.bind(null, null)} className="mt-3 grid gap-3">
        <input type="hidden" name="level" value={level} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" htmlFor={`target-title-${level}`}>
            <Input id={`target-title-${level}`} name="title" required maxLength={160} placeholder={hint} />
          </Field>
          <Field label="Goal (optional)" htmlFor={`target-goal-${level}`}>
            <Select id={`target-goal-${level}`} name="goal_id" defaultValue="">
              <option value="">No specific goal</option>
              {goalOptions.map((goal) => (
                <option key={goal.id} value={goal.id}>{goal.title}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-end">
          <Field label="Target date" htmlFor={`target-date-${level}`}>
            <Input id={`target-date-${level}`} name="due_date" type="date" defaultValue={defaultDate} required />
          </Field>
          <Field label="Notes (optional)" htmlFor={`target-notes-${level}`}>
            <Input id={`target-notes-${level}`} name="notes" maxLength={400} placeholder="Anything useful to remember" />
          </Field>
          <SubmitButton size="sm" pendingLabel="Saving…">Save target</SubmitButton>
        </div>
      </form>
    </details>
  );
}

export default async function BreakdownPage({
  searchParams,
}: {
  searchParams: Promise<{ added?: string; error?: string }>;
}) {
  const { user, profile } = await requireProfile();
  const query = await searchParams;
  const today = todayInTimeZone(profile.timezone);
  const month = getMonthRange(today);
  const week = getWeekRange(today);

  const [goals, tasks, goalTitles] = await Promise.all([
    listGoalsWithMilestones(user.id),
    listTasks(user.id),
    listGoalTitles(user.id),
  ]);

  const activeGoals = goals.filter((g) => g.archived_at === null && g.deleted_at === null);

  const monthlyTargets: { id: string; title: string; detail: string; date: string; done: boolean; goalId: string | null }[] = [];
  for (const goal of activeGoals) {
    if (goal.target_date && goal.target_date >= month.start && goal.target_date <= month.end) {
      monthlyTargets.push({
        id: `goal-${goal.id}`,
        title: goal.title,
        detail: "Goal deadline",
        date: goal.target_date,
        done: goal.status === "completed",
        goalId: goal.id,
      });
    }
    for (const m of goal.milestones) {
      if (m.due_date && m.due_date >= month.start && m.due_date <= month.end) {
        monthlyTargets.push({
          id: m.id,
          title: m.title,
          detail: goal.title,
          date: m.due_date,
          done: m.status === "completed",
          goalId: goal.id,
        });
      }
    }
  }
  monthlyTargets.sort((a, b) => a.date.localeCompare(b.date));

  const weeklyMilestones: { id: string; title: string; goalTitle: string; goalId: string; date: string; done: boolean }[] = [];
  for (const goal of activeGoals) {
    for (const m of goal.milestones) {
      if (m.due_date && m.due_date >= week.start && m.due_date <= week.end) {
        weeklyMilestones.push({
          id: m.id,
          title: m.title,
          goalTitle: goal.title,
          goalId: goal.id,
          date: m.due_date,
          done: m.status === "completed",
        });
      }
    }
  }
  weeklyMilestones.sort((a, b) => a.date.localeCompare(b.date));

  const weekTasks = tasks.filter((t) => t.due_date !== null && t.due_date >= week.start && t.due_date <= week.end);
  const open = tasks.filter((t) => t.status !== "completed");
  const dailyToDo = open
    .filter((t) => t.due_date !== null && t.due_date <= today)
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  const nextUp = open
    .filter((t) => t.due_date === null || t.due_date > today)
    .sort((a, b) => (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"))
    .slice(0, 5);

  const goalOptions = activeGoals.filter((g) => g.status !== "completed");

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="My Plan · Breakdown"
        title="Monthly targets. Weekly targets. Daily to-do."
        description="Choose what matters in each area of life, then break it down into a realistic month, week and day."
        actions={
          <>
            <Link href="/goals/new" className={buttonClasses("outline", "md")}>
              <Target aria-hidden className="h-4 w-4" />
              New goal
            </Link>
            <Link href="/tasks/new?return_to=%2Fbreakdown" className={buttonClasses("primary", "md")}>
              <Plus aria-hidden className="h-4 w-4" />
              Add task
            </Link>
          </>
        }
      />

      {query.added ? <Alert tone="success">Saved your {query.added} target.</Alert> : null}
      {query.error ? <Alert tone="error">{query.error}</Alert> : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Life areas" value={new Set(goals.map((g) => g.category)).size} hint="From your goals" />
        <StatTile label="Monthly targets" value={monthlyTargets.filter((t) => !t.done).length} hint={formatMonthYear(today.slice(0, 7))} />
        <StatTile label="Weekly targets" value={weeklyMilestones.filter((t) => !t.done).length + weekTasks.filter((t) => t.status !== "completed").length} hint={`${formatDateShort(week.start)} – ${formatDateShort(week.end)}`} />
        <StatTile label="Daily to-do" value={dailyToDo.length} hint={dailyToDo.length > 0 ? "Due today or overdue" : "Clear for today"} />
      </div>

      {/* Monthly targets */}
      <section aria-labelledby="monthly-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
              <CalendarRange aria-hidden className="h-4 w-4" />
            </span>
            <div>
              <h2 id="monthly-heading" className="font-heading text-lg font-bold text-ink">Monthly targets</h2>
              <p className="mt-0.5 text-[13px] text-muted">{formatMonthYear(today.slice(0, 7))} · milestones and deadlines to aim for this month</p>
            </div>
          </div>
          <Badge tone="gold">{monthlyTargets.length}</Badge>
        </div>
        {monthlyTargets.length > 0 ? (
          <ul className="mt-4 grid gap-2.5">
            {monthlyTargets.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-sand/40 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-ink">{item.title}</p>
                  <p className="text-[12.5px] text-muted">
                    {item.detail} · {formatDateShort(item.date)}
                    {item.goalId ? (
                      <> · <Link href={`/goals/${item.goalId}`} className="font-bold underline-offset-2 hover:underline">Open goal</Link></>
                    ) : null}
                  </p>
                </div>
                <Badge tone={item.done ? "success" : "neutral"}>{item.done ? "Completed" : "Target"}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-[13px] leading-5 text-muted">No monthly targets yet. Add one below or create milestones on a goal.</p>
        )}
        <div className="mt-4">
          <QuickAdd level="monthly" label="Add a monthly target" defaultDate={month.end} hint="e.g. Finish module two" goalOptions={goalOptions} />
        </div>
      </section>

      {/* Weekly targets */}
      <section aria-labelledby="weekly-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
              <CalendarDays aria-hidden className="h-4 w-4" />
            </span>
            <div>
              <h2 id="weekly-heading" className="font-heading text-lg font-bold text-ink">Weekly targets</h2>
              <p className="mt-0.5 text-[13px] text-muted">{formatDateShort(week.start)} – {formatDateShort(week.end)} · the few outcomes that make this week count</p>
            </div>
          </div>
          <Badge tone="gold">{weeklyMilestones.length + weekTasks.length}</Badge>
        </div>
        {weeklyMilestones.length > 0 ? (
          <ul className="mt-4 grid gap-2.5">
            {weeklyMilestones.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-sand/40 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-ink">{item.title}</p>
                  <p className="text-[12.5px] text-muted">
                    <Link href={`/goals/${item.goalId}`} className="font-bold underline-offset-2 hover:underline">{item.goalTitle}</Link> · {formatDateShort(item.date)}
                  </p>
                </div>
                <Badge tone={item.done ? "success" : "neutral"}>{item.done ? "Completed" : "Weekly milestone"}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
        {weekTasks.length > 0 ? (
          <div className="mt-3 grid gap-2.5">
            {weekTasks.map((task) => (
              <TaskItem key={task.id} task={task} today={today} returnTo="/breakdown" goalTitles={goalTitles} />
            ))}
          </div>
        ) : null}
        {weeklyMilestones.length === 0 && weekTasks.length === 0 ? (
          <p className="mt-4 text-[13px] leading-5 text-muted">Nothing scheduled this week yet. Add a weekly target below.</p>
        ) : null}
        <div className="mt-4">
          <QuickAdd level="weekly" label="Add a weekly target" defaultDate={week.end} hint="e.g. Complete the first draft" goalOptions={goalOptions} />
        </div>
      </section>

      {/* Daily to-do */}
      <section aria-labelledby="daily-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold text-ink">
              <ListTodo aria-hidden className="h-4 w-4" />
            </span>
            <div>
              <h2 id="daily-heading" className="font-heading text-lg font-bold text-ink">Daily to-do list</h2>
              <p className="mt-0.5 text-[13px] text-muted">What needs your attention today, plus a few next-up items</p>
            </div>
          </div>
          <Badge tone="gold">{dailyToDo.length}</Badge>
        </div>
        {dailyToDo.length > 0 ? (
          <div className="mt-4 grid gap-2.5">
            {dailyToDo.map((task) => (
              <TaskItem key={task.id} task={task} today={today} returnTo="/breakdown" goalTitles={goalTitles} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<CheckCircle2 aria-hidden className="h-5 w-5" />}
            title="Today's list is clear"
            description="Add one small action below, or pick from the next-up items."
            action={<Link href="/today" className={buttonClasses("outline", "md")}>Open Today</Link>}
          />
        )}
        {nextUp.length > 0 ? (
          <div className="mt-4 border-t border-line pt-4">
            <p className="eyebrow text-muted">Next up</p>
            <div className="mt-2.5 grid gap-2.5">
              {nextUp.map((task: Task) => (
                <TaskItem key={task.id} task={task} today={today} returnTo="/breakdown" goalTitles={goalTitles} />
              ))}
            </div>
          </div>
        ) : null}
        <div className="mt-4">
          <QuickAdd level="daily" label="Add a daily to-do" defaultDate={today} hint="e.g. Send one application" goalOptions={goalOptions} />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-sand/70 px-4 py-3.5 text-[13px] text-muted">
        <span>Check your progress weekly or monthly, whichever suits you.</span>
        <div className="flex gap-2">
          <Link href="/reviews" className={buttonClasses("outline", "sm")}>Weekly check-in</Link>
          <Link href="/reviews/monthly" className={buttonClasses("outline", "sm")}>Monthly review</Link>
        </div>
      </div>
    </div>
  );
}
