"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  Clock,
  Flag,
  ListChecks,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { IDLE_FORM_STATE } from "@/lib/forms";
import {
  PLAN_LIMITS,
  PRIORITY_VALUES,
  ROUTINE_DAYS,
  type DraftMilestone,
  type DraftTask,
  type PlanDraftPayload,
} from "@/lib/domain/plans";
import { discardDraftAction, applyDraftAction, saveDraftAction } from "@/server/actions/plan";
import { PlanGenerateButton } from "./PlanGenerateButton";

const PRIORITY_LABEL: Record<string, string> = { low: "Low", medium: "Medium", high: "High" };

export interface DraftRegenerate {
  allowed: boolean;
  deniedMessage?: string;
  upgrade?: boolean;
}

export function DraftEditor({
  goalId,
  goalTitle,
  draftId,
  mode,
  initial,
  regenerate,
}: {
  goalId: string;
  goalTitle: string;
  draftId: string;
  mode: "initial" | "regenerate";
  initial: PlanDraftPayload;
  regenerate: DraftRegenerate;
}) {
  const [draft, setDraft] = useState<PlanDraftPayload>(initial);
  const [assumptionsText, setAssumptionsText] = useState(initial.assumptions.join("\n"));
  const keyCounter = useRef(0);

  const [saveState, saveFormAction] = useActionState(saveDraftAction.bind(null, draftId), IDLE_FORM_STATE);
  const [applyState, applyFormAction] = useActionState(applyDraftAction.bind(null, draftId), IDLE_FORM_STATE);

  function newKey(prefix: string): string {
    keyCounter.current += 1;
    return `${prefix}-${Date.now().toString(36)}-${keyCounter.current}`;
  }

  const assumptions = assumptionsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const payload: PlanDraftPayload = { ...draft, assumptions };
  const payloadJson = JSON.stringify(payload);
  const [autosave, setAutosave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const lastAutosaved = useRef(payloadJson);

  useEffect(() => {
    if (payloadJson === lastAutosaved.current) return;
    const timer = setTimeout(() => {
      void (async () => {
        setAutosave("saving");
        const fd = new FormData();
        fd.set("payload", payloadJson);
        try {
          const result = await saveDraftAction(draftId, IDLE_FORM_STATE, fd);
          if (result.status === "success") {
            lastAutosaved.current = payloadJson;
            setAutosave("saved");
          } else {
            setAutosave("error");
          }
        } catch {
          setAutosave("error");
        }
      })();
    }, 1500);
    return () => clearTimeout(timer);
  }, [payloadJson, draftId]);

  const totalTasks = draft.milestones.reduce((sum, milestone) => sum + milestone.tasks.length, 0);
  const milestoneError =
    draft.milestones.length === 0
      ? "Add at least one milestone."
      : draft.milestones.length > PLAN_LIMITS.maxMilestones + 4
        ? "Too many milestones."
        : draft.milestones.some((m) => m.title.trim().length === 0)
          ? "Every milestone needs a title."
          : draft.milestones.some((m) => m.tasks.some((t) => t.title.trim().length === 0))
            ? "Every task needs a title."
            : null;

  function updateMilestone(index: number, patch: Partial<DraftMilestone>) {
    setDraft((prev) => ({
      ...prev,
      milestones: prev.milestones.map((milestone, i) => (i === index ? { ...milestone, ...patch } : milestone)),
    }));
  }

  function updateTask(milestoneIndex: number, taskIndex: number, patch: Partial<DraftTask>) {
    setDraft((prev) => ({
      ...prev,
      milestones: prev.milestones.map((milestone, i) =>
        i === milestoneIndex
          ? {
              ...milestone,
              tasks: milestone.tasks.map((task, t) => (t === taskIndex ? { ...task, ...patch } : task)),
            }
          : milestone,
      ),
    }));
  }

  function addMilestone() {
    if (draft.milestones.length >= PLAN_LIMITS.maxMilestones + 4) return;
    setDraft((prev) => ({
      ...prev,
      milestones: [
        ...prev.milestones,
        {
          key: newKey("m"),
          title: "",
          description: "",
          dueDate: "",
          tasks: [],
        },
      ],
    }));
  }

  function removeMilestone(index: number) {
    if (draft.milestones.length <= 1) return;
    setDraft((prev) => ({ ...prev, milestones: prev.milestones.filter((_, i) => i !== index) }));
  }

  function addTask(milestoneIndex: number) {
    const target = draft.milestones[milestoneIndex];
    if (!target || target.tasks.length >= PLAN_LIMITS.maxTasksPerMilestone) return;
    setDraft((prev) => ({
      ...prev,
      milestones: prev.milestones.map((milestone, i) =>
        i === milestoneIndex
          ? {
              ...milestone,
              tasks: [
                ...milestone.tasks,
                {
                  key: newKey("t"),
                  title: "",
                  notes: "",
                  priority: "medium",
                  dueDate: milestone.dueDate || "",
                  estimateMinutes: null,
                },
              ],
            }
          : milestone,
      ),
    }));
  }

  function removeTask(milestoneIndex: number, taskIndex: number) {
    setDraft((prev) => ({
      ...prev,
      milestones: prev.milestones.map((milestone, i) =>
        i === milestoneIndex ? { ...milestone, tasks: milestone.tasks.filter((_, t) => t !== taskIndex) } : milestone,
      ),
    }));
  }

  function addObstacle() {
    if (draft.obstacles.length >= 8) return;
    setDraft((prev) => ({ ...prev, obstacles: [...prev.obstacles, { obstacle: "", response: "" }] }));
  }

  function updateObstacle(index: number, patch: Partial<{ obstacle: string; response: string }>) {
    setDraft((prev) => ({
      ...prev,
      obstacles: prev.obstacles.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function removeObstacle(index: number) {
    setDraft((prev) => ({ ...prev, obstacles: prev.obstacles.filter((_, i) => i !== index) }));
  }

  function addRoutine() {
    if (draft.weeklyRoutine.length >= 14) return;
    setDraft((prev) => ({
      ...prev,
      weeklyRoutine: [...prev.weeklyRoutine, { day: "Mon", activity: "", minutes: 30 }],
    }));
  }

  function updateRoutine(index: number, patch: Partial<{ day: string; activity: string; minutes: number }>) {
    setDraft((prev) => ({
      ...prev,
      weeklyRoutine: prev.weeklyRoutine.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function removeRoutine(index: number) {
    setDraft((prev) => ({ ...prev, weeklyRoutine: prev.weeklyRoutine.filter((_, i) => i !== index) }));
  }

  return (
    <div className="grid gap-6">
      {draft.milestones.length === 0 || totalTasks === 0 ? (
        <Alert tone="warning" title="Finish shaping this draft">
          A plan needs at least one milestone. Most plans work best with 3–6 milestones and at least one clear task per
          milestone. Nothing is applied until you confirm below.
        </Alert>
      ) : null}

      {applyState.status === "error" && applyState.message ? (
        <Alert tone="error" title="Couldn't apply the plan yet">
          {applyState.message}
        </Alert>
      ) : null}

      {saveState.status === "error" && saveState.message ? <Alert tone="error">{saveState.message}</Alert> : null}
      {saveState.status === "success" && saveState.message ? <Alert tone="success">{saveState.message}</Alert> : null}

      {/* Summary */}
      <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
            <Flag aria-hidden className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-heading text-lg font-bold text-ink">Plan summary for “{goalTitle}”</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              {mode === "regenerate" ? "Regenerated suggestion" : "Suggested starting point"} — review every line. Applying
              this plan updates the goal&apos;s outcome and success definition with what&apos;s below.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4">
          <Field label="Target outcome" htmlFor="draft-outcome" hint="The result this plan is built around (up to 240 characters).">
            <Textarea
              id="draft-outcome"
              rows={2}
              maxLength={240}
              value={draft.outcome}
              onChange={(event) => setDraft((prev) => ({ ...prev, outcome: event.target.value }))}
            />
          </Field>
          <Field label="How you'll know you've succeeded" htmlFor="draft-success">
            <Textarea
              id="draft-success"
              rows={2}
              maxLength={500}
              value={draft.successDefinition}
              onChange={(event) => setDraft((prev) => ({ ...prev, successDefinition: event.target.value }))}
            />
          </Field>
        </div>
      </section>

      {/* Assumptions */}
      <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
            <TriangleAlert aria-hidden className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <h2 className="font-heading text-lg font-bold text-ink">Assumptions to check</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              Things this plan assumes about your time, resources or starting point. One per line, up to eight.
            </p>
          </div>
        </div>
        <Field label="Assumptions" htmlFor="draft-assumptions" className="mt-4" hint="Delete any line that doesn't fit your reality.">
          <Textarea
            id="draft-assumptions"
            rows={3}
            value={assumptionsText}
            onChange={(event) => setAssumptionsText(event.target.value)}
            placeholder="e.g. I can give about 3 hours a week to this goal"
          />
        </Field>
        {assumptions.length > 8 ? (
          <p role="alert" className="mt-2 text-[13px] font-bold text-danger">
            Keep this to eight assumptions or fewer ({assumptions.length} right now).
          </p>
        ) : null}
      </section>

      {/* Obstacles */}
      <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
            <ShieldAlert aria-hidden className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <h2 className="font-heading text-lg font-bold text-ink">Obstacles and your response</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              Name what might get in the way, and the specific move you&apos;ll make when it does.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3">
          {draft.obstacles.length === 0 ? (
            <p className="text-sm text-muted">No obstacles listed. Add one if you know what usually gets in the way.</p>
          ) : null}
          {draft.obstacles.map((item, index) => (
            <div key={index} className="grid gap-2.5 rounded-xl border border-line bg-sand/40 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] sm:items-end">
              <Field label="Obstacle" htmlFor={`obstacle-${index}`}>
                <Input
                  id={`obstacle-${index}`}
                  maxLength={240}
                  value={item.obstacle}
                  onChange={(event) => updateObstacle(index, { obstacle: event.target.value })}
                  placeholder="e.g. Busy weeks"
                />
              </Field>
              <Field label="Your response" htmlFor={`response-${index}`}>
                <Input
                  id={`response-${index}`}
                  maxLength={400}
                  value={item.response}
                  onChange={(event) => updateObstacle(index, { response: event.target.value })}
                  placeholder="e.g. Do a 15-minute version instead of skipping"
                />
              </Field>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeObstacle(index)}
                aria-label={`Remove obstacle ${index + 1}`}
                className="justify-self-start text-danger hover:bg-danger-soft sm:mb-0.5"
              >
                <Trash2 aria-hidden className="h-4 w-4" />
                Remove
              </Button>
            </div>
          ))}
        </div>
        {draft.obstacles.length < 8 ? (
          <Button type="button" variant="outline" size="sm" onClick={addObstacle} className="mt-3">
            <Plus aria-hidden className="h-4 w-4" />
            Add obstacle
          </Button>
        ) : null}
      </section>

      {/* Weekly routine */}
      <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
            <Clock aria-hidden className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <h2 className="font-heading text-lg font-bold text-ink">Weekly routine</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              Small, repeatable slots that keep the goal moving. Adjust the days and minutes to fit your real week.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3">
          {draft.weeklyRoutine.length === 0 ? (
            <p className="text-sm text-muted">No routine slots yet. Optional — add one if a standing time would help.</p>
          ) : null}
          {draft.weeklyRoutine.map((item, index) => (
            <div key={index} className="grid gap-2.5 rounded-xl border border-line bg-sand/40 p-3 sm:grid-cols-[110px_minmax(0,1fr)_110px_auto] sm:items-end">
              <Field label="Day" htmlFor={`routine-day-${index}`}>
                <Select
                  id={`routine-day-${index}`}
                  value={item.day}
                  onChange={(event) => updateRoutine(index, { day: event.target.value })}
                >
                  {ROUTINE_DAYS.map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Activity" htmlFor={`routine-activity-${index}`}>
                <Input
                  id={`routine-activity-${index}`}
                  maxLength={160}
                  value={item.activity}
                  onChange={(event) => updateRoutine(index, { activity: event.target.value })}
                  placeholder="e.g. Review notes and plan the next step"
                />
              </Field>
              <Field label="Minutes" htmlFor={`routine-minutes-${index}`}>
                <Input
                  id={`routine-minutes-${index}`}
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={480}
                  step={5}
                  value={item.minutes}
                  onChange={(event) => updateRoutine(index, { minutes: Number(event.target.value) || 0 })}
                />
              </Field>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeRoutine(index)}
                aria-label={`Remove routine slot ${index + 1}`}
                className="justify-self-start text-danger hover:bg-danger-soft sm:mb-0.5"
              >
                <Trash2 aria-hidden className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
        {draft.weeklyRoutine.length < 14 ? (
          <Button type="button" variant="outline" size="sm" onClick={addRoutine} className="mt-3">
            <Plus aria-hidden className="h-4 w-4" />
            Add routine slot
          </Button>
        ) : null}
      </section>

      {/* Milestones & tasks */}
      <section className="grid gap-4" aria-labelledby="draft-milestones-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow flex items-center gap-2 text-muted">
              <span aria-hidden className="h-0.5 w-5 bg-gold" />
              The plan
            </p>
            <h2 id="draft-milestones-heading" className="mt-1 font-heading text-xl font-extrabold text-ink">
              Milestones &amp; tasks
            </h2>
          </div>
          <p className="text-[13px] font-bold text-muted">
            {draft.milestones.length} {draft.milestones.length === 1 ? "milestone" : "milestones"} · {totalTasks}{" "}
            {totalTasks === 1 ? "task" : "tasks"}
          </p>
        </div>

        {draft.milestones.map((milestone, milestoneIndex) => (
          <article key={milestone.key} className="rounded-card border border-line bg-paper p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge tone="dark">Milestone {milestoneIndex + 1}</Badge>
                <span className="text-[12.5px] text-muted">
                  {milestone.tasks.length} {milestone.tasks.length === 1 ? "task" : "tasks"}
                </span>
              </div>
              {draft.milestones.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeMilestone(milestoneIndex)}
                  className="-mr-1 text-danger hover:bg-danger-soft"
                >
                  <Trash2 aria-hidden className="h-4 w-4" />
                  Remove milestone
                </Button>
              ) : null}
            </div>

            <div className="mt-4 grid gap-4">
              <Field label="Milestone title" htmlFor={`ms-title-${milestone.key}`}>
                <Input
                  id={`ms-title-${milestone.key}`}
                  maxLength={160}
                  value={milestone.title}
                  onChange={(event) => updateMilestone(milestoneIndex, { title: event.target.value })}
                  placeholder="e.g. Build the first draft"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1.5fr)_190px]">
                <Field label="Description" htmlFor={`ms-desc-${milestone.key}`} optional>
                  <Input
                    id={`ms-desc-${milestone.key}`}
                    maxLength={400}
                    value={milestone.description}
                    onChange={(event) => updateMilestone(milestoneIndex, { description: event.target.value })}
                    placeholder="What does done look like for this milestone?"
                  />
                </Field>
                <Field label="Target date" htmlFor={`ms-due-${milestone.key}`} optional>
                  <Input
                    id={`ms-due-${milestone.key}`}
                    type="date"
                    value={milestone.dueDate}
                    onChange={(event) => updateMilestone(milestoneIndex, { dueDate: event.target.value })}
                  />
                </Field>
              </div>
            </div>

            <div className="mt-4 grid gap-2.5">
              {milestone.tasks.map((task, taskIndex) => (
                <div key={task.key} className="rounded-xl border border-line bg-sand/40 p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1 grid gap-3">
                      <Field label={`Task ${taskIndex + 1}`} htmlFor={`task-title-${task.key}`}>
                        <Input
                          id={`task-title-${task.key}`}
                          maxLength={160}
                          value={task.title}
                          onChange={(event) => updateTask(milestoneIndex, taskIndex, { title: event.target.value })}
                          placeholder="One clear next action"
                        />
                      </Field>
                      <Field label="Notes" htmlFor={`task-notes-${task.key}`} optional>
                        <Input
                          id={`task-notes-${task.key}`}
                          maxLength={300}
                          value={task.notes}
                          onChange={(event) => updateTask(milestoneIndex, taskIndex, { notes: event.target.value })}
                          placeholder="Anything useful when you come back to this"
                        />
                      </Field>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Field label="Priority" htmlFor={`task-priority-${task.key}`}>
                          <Select
                            id={`task-priority-${task.key}`}
                            value={task.priority}
                            onChange={(event) =>
                              updateTask(milestoneIndex, taskIndex, {
                                priority: event.target.value as DraftTask["priority"],
                              })
                            }
                          >
                            {PRIORITY_VALUES.map((value) => (
                              <option key={value} value={value}>
                                {PRIORITY_LABEL[value]}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Due date" htmlFor={`task-due-${task.key}`} optional>
                          <Input
                            id={`task-due-${task.key}`}
                            type="date"
                            value={task.dueDate}
                            onChange={(event) => updateTask(milestoneIndex, taskIndex, { dueDate: event.target.value })}
                          />
                        </Field>
                        <Field label="Estimate (min)" htmlFor={`task-est-${task.key}`} optional>
                          <Input
                            id={`task-est-${task.key}`}
                            type="number"
                            inputMode="numeric"
                            min={5}
                            max={240}
                            step={5}
                            value={task.estimateMinutes ?? ""}
                            onChange={(event) =>
                              updateTask(milestoneIndex, taskIndex, {
                                estimateMinutes:
                                  event.target.value === "" ? null : Math.max(0, Math.trunc(Number(event.target.value) || 0)),
                              })
                            }
                            placeholder="e.g. 30"
                          />
                        </Field>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeTask(milestoneIndex, taskIndex)}
                      aria-label={`Remove task ${taskIndex + 1} from milestone ${milestoneIndex + 1}`}
                      className="shrink-0 text-danger hover:bg-danger-soft"
                    >
                      <Trash2 aria-hidden className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}

              {milestone.tasks.length < PLAN_LIMITS.maxTasksPerMilestone ? (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addTask(milestoneIndex)}
                  >
                    <Plus aria-hidden className="h-4 w-4" />
                    Add task to this milestone
                  </Button>
                </div>
              ) : (
                <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
                  <ListChecks aria-hidden className="h-3.5 w-3.5" />
                  This milestone has the maximum of {PLAN_LIMITS.maxTasksPerMilestone} tasks.
                </p>
              )}
            </div>
          </article>
        ))}

        {draft.milestones.length < PLAN_LIMITS.maxMilestones + 4 ? (
          <div>
            <Button type="button" variant="dark" onClick={addMilestone}>
              <Plus aria-hidden className="h-4 w-4" />
              Add milestone
            </Button>
          </div>
        ) : null}
      </section>

      {/* Actions */}
      <section className="rounded-card border border-ink bg-paper p-5 sm:p-6" aria-labelledby="draft-actions-heading">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
            <Check aria-hidden className="h-4 w-4" />
          </span>
          <div>
            <h2 id="draft-actions-heading" className="font-heading text-lg font-bold text-ink">
              Happy with the plan?
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              <strong className="font-bold text-ink-soft">Apply plan</strong> adds these milestones and tasks to your goal
              right away. <strong className="font-bold text-ink-soft">Save draft</strong> keeps your edits and applies
              nothing yet.
            </p>
            <p className="mt-1.5 text-[12.5px] font-bold text-muted" role="status" aria-live="polite">
              {autosave === "saving"
                ? "Saving edits automatically…"
                : autosave === "saved"
                  ? "Edits autosaved"
                  : autosave === "error"
                    ? "Autosave failed — use Save draft for later"
                    : "Your edits autosave as you go"}
            </p>
          </div>
        </div>

        {milestoneError ? (
          <Alert tone="warning" className="mt-4">
            {milestoneError}
          </Alert>
        ) : null}

        {applyState.status === "error" && applyState.message ? (
          <Alert tone="error" className="mt-4">
            {applyState.message}
          </Alert>
        ) : null}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <form action={applyFormAction} className="order-1">
            <input type="hidden" name="payload" value={payloadJson} />
            <SubmitButton
              size="lg"
              pendingLabel="Applying plan…"
              icon={<Check aria-hidden className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              Apply plan to goal
            </SubmitButton>
          </form>

          <form action={saveFormAction} className="order-2 sm:order-3">
            <input type="hidden" name="payload" value={payloadJson} />
            <SubmitButton
              variant="outline"
              size="lg"
              pendingLabel="Saving draft…"
              icon={<Save aria-hidden className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              Save draft for later
            </SubmitButton>
          </form>

          <div className="order-3 sm:order-2">
            <ConfirmButton
              title="Discard this plan draft?"
              description="This removes the pending draft from your goal. Nothing already in your goal changes, and this can't be undone."
              confirmLabel="Discard draft"
              triggerLabel={
                <>
                  <Trash2 aria-hidden className="h-4 w-4" />
                  Discard draft
                </>
              }
              triggerVariant="ghost"
              triggerSize="md"
              triggerClassName="w-full text-danger hover:bg-danger-soft sm:w-auto"
              action={discardDraftAction.bind(null, draftId)}
            />
          </div>
        </div>

        <div className="mt-6 grid gap-3 border-t border-line pt-5">
          <div className="flex items-start gap-2.5">
            <Sparkles aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
            <div>
              <p className="text-sm font-bold text-ink">Not quite right?</p>
              <p className="mt-0.5 text-[13px] leading-6 text-muted">
                Generate a fresh AI draft from your goal details. This replaces this pending draft — your goal and its
                existing milestones and tasks stay untouched until you apply a draft. Regeneration uses
                {" "}your plan&apos;s allowance.
              </p>
            </div>
          </div>
          <PlanGenerateButton
            goalId={goalId}
            mode="regenerate"
            allowed={regenerate.allowed}
            deniedMessage={regenerate.deniedMessage}
            upgrade={regenerate.upgrade}
            label="Generate a fresh draft instead"
            variant="outline"
          />
        </div>
      </section>

      <div className="flex items-center gap-2 text-[12.5px] text-muted">
        <CalendarDays aria-hidden className="h-3.5 w-3.5" />
        Drafts are private to your account and never shown to administrators.
      </div>
    </div>
  );
}
