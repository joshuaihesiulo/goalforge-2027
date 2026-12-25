"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CalendarDays, Repeat, Save } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { IDLE_FORM_STATE } from "@/lib/forms";
import { parseRecurrenceRule, presetForRule, RECURRENCE_PRESETS } from "@/lib/domain/recurrence";
import type { Priority } from "@/lib/db/types";
import { createTaskAction, updateTaskAction } from "@/server/actions/tasks";

export interface TaskFormGoalOption {
  id: string;
  title: string;
}

export interface TaskFormMilestoneOption {
  id: string;
  goal_id: string;
  title: string;
}

export interface TaskFormInitial {
  title: string;
  notes: string;
  priority: Priority;
  due_date: string;
  estimate_minutes: string;
  recurrence_rule: string | null;
  goal_id: string;
  milestone_id: string;
}

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: "low", label: "Low — whenever there's room" },
  { value: "medium", label: "Medium — steady attention" },
  { value: "high", label: "High — protect time for it" },
];

export function TaskEditorForm({
  mode,
  taskId,
  initial,
  goals,
  milestones,
  returnTo,
  cancelHref,
}: {
  mode: "create" | "edit";
  taskId?: string;
  initial: TaskFormInitial;
  goals: TaskFormGoalOption[];
  milestones: TaskFormMilestoneOption[];
  returnTo: string;
  cancelHref: string;
}) {
  const action = mode === "edit" && taskId ? updateTaskAction.bind(null, taskId) : createTaskAction;
  const [state, formAction] = useActionState(action, IDLE_FORM_STATE);
  const errors = state.fieldErrors ?? {};

  const parsedRule = parseRecurrenceRule(initial.recurrence_rule);
  const [goalId, setGoalId] = useState(initial.goal_id);
  const [milestoneId, setMilestoneId] = useState(initial.milestone_id);
  const [recurrencePreset, setRecurrencePreset] = useState<string>(presetForRule(initial.recurrence_rule));
  const filteredMilestones = milestones.filter((milestone) => milestone.goal_id === goalId);
  const selectedMilestoneStillValid = filteredMilestones.some((milestone) => milestone.id === milestoneId);

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <input type="hidden" name="return_to" value={returnTo} />

      {state.status === "error" && state.message ? (
        <Alert
          tone="error"
          action={
            state.upgrade ? (
              <Link href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
                See full access
              </Link>
            ) : undefined
          }
        >
          {state.message}
        </Alert>
      ) : null}

      <fieldset className="grid gap-4 rounded-card border border-line bg-paper p-5 sm:p-6">
        <legend className="sr-only">Task details</legend>
        <Field label="Task" htmlFor="title" error={errors.title} hint="One clear next action you can finish and tick off.">
          <Input
            id="title"
            name="title"
            required
            maxLength={160}
            defaultValue={initial.title}
            placeholder="e.g. Transfer this week's savings"
            aria-invalid={errors.title ? true : undefined}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Linked goal" htmlFor="goal_id" optional error={errors.goal_id} hint="Leave unlinked for an ordinary to-do.">
            <Select
              id="goal_id"
              name="goal_id"
              value={goalId}
              onChange={(event) => {
                setGoalId(event.target.value);
                setMilestoneId("");
              }}
              aria-invalid={errors.goal_id ? true : undefined}
            >
              <option value="">No goal — standalone task</option>
              {goals.map((goal) => (
                <option key={goal.id} value={goal.id}>
                  {goal.title}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Milestone"
            htmlFor="milestone_id"
            optional
            error={errors.milestone_id}
            hint={goalId ? (filteredMilestones.length ? "Part of the goal this task moves forward." : "This goal has no milestones yet.") : "Choose a goal first."}
          >
            <Select
              id="milestone_id"
              name="milestone_id"
              value={selectedMilestoneStillValid ? milestoneId : ""}
              onChange={(event) => setMilestoneId(event.target.value)}
              disabled={!goalId || filteredMilestones.length === 0}
              aria-invalid={errors.milestone_id ? true : undefined}
            >
              <option value="">No milestone</option>
              {filteredMilestones.map((milestone) => (
                <option key={milestone.id} value={milestone.id}>
                  {milestone.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Notes" htmlFor="notes" optional error={errors.notes}>
          <Textarea
            id="notes"
            name="notes"
            rows={3}
            maxLength={600}
            defaultValue={initial.notes}
            placeholder="Anything you'll need to remember when you come back to this."
          />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 rounded-card border border-line bg-paper p-5 sm:p-6">
        <legend className="sr-only">Scheduling and priority</legend>
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gold-soft text-ink">
            <CalendarDays aria-hidden className="h-4 w-4" />
          </span>
          <div>
            <p className="font-heading text-base font-bold text-ink">When and how much</p>
            <p className="text-[13px] text-muted">Dates use your time zone from settings.</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Due date" htmlFor="due_date" optional error={errors.due_date}>
            <Input
              id="due_date"
              name="due_date"
              type="date"
              defaultValue={initial.due_date}
              aria-invalid={errors.due_date ? true : undefined}
            />
          </Field>
          <Field label="Priority" htmlFor="priority" error={errors.priority}>
            <Select id="priority" name="priority" defaultValue={initial.priority}>
              {PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Estimate" htmlFor="estimate_minutes" optional error={errors.estimate_minutes} hint="Rough time in minutes, e.g. 25.">
            <Input
              id="estimate_minutes"
              name="estimate_minutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={1440}
              step={1}
              defaultValue={initial.estimate_minutes}
              placeholder="e.g. 30"
              aria-invalid={errors.estimate_minutes ? true : undefined}
            />
          </Field>
          <Field
            label="Repeat"
            htmlFor="recurrence_preset"
            error={errors.recurrence_preset}
            hint={recurrencePreset === "none" ? "One-off task." : "Needs a due date; the next one is scheduled when you complete this one."}
          >
            <Select
              id="recurrence_preset"
              name="recurrence_preset"
              value={recurrencePreset}
              onChange={(event) => setRecurrencePreset(event.target.value)}
              aria-invalid={errors.recurrence_preset ? true : undefined}
            >
              {RECURRENCE_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {recurrencePreset !== "none" ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-gold-strong/40 bg-gold-soft/40 p-3.5">
            <Repeat aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
            <div className="grid flex-1 gap-2.5">
              <Field label="Repeat until" htmlFor="recurrence_until" optional error={errors.recurrence_until} hint="Leave blank to keep repeating.">
                <Input
                  id="recurrence_until"
                  name="recurrence_until"
                  type="date"
                  defaultValue={parsedRule?.until ?? ""}
                  aria-invalid={errors.recurrence_until ? true : undefined}
                />
              </Field>
              <p className="text-[12.5px] leading-5 text-muted">
                Reopening a completed recurring task removes the single next occurrence if you haven&apos;t edited it yet.
              </p>
            </div>
          </div>
        ) : (
          <input type="hidden" name="recurrence_until" value="" />
        )}
      </fieldset>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href={cancelHref} className="text-sm font-bold text-muted underline underline-offset-2 hover:text-ink">
          Cancel
        </Link>
        <SubmitButton size="lg" pendingLabel="Saving…" icon={<Save aria-hidden className="h-4 w-4" />}>
          {mode === "edit" ? "Save task changes" : "Add task"}
        </SubmitButton>
      </div>
    </form>
  );
}
