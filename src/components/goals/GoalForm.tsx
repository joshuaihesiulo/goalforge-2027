"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowLeft, Flag, Lock, Save, Target, TrendingUp } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { GOAL_CATEGORIES } from "@/lib/domain/categories";
import { IDLE_FORM_STATE } from "@/lib/forms";
import { createGoalAction, updateGoalAction } from "@/server/actions/goals";

import type { GoalPrefill } from "@/lib/domain/goal-prefill";

const PRIORITY_OPTIONS = [
  { value: "low", label: "Low — whenever there's room" },
  { value: "medium", label: "Medium — steady attention" },
  { value: "high", label: "High — protect time for it" },
] as const;

export function GoalForm({
  mode,
  goalId,
  initial = {},
  templateId,
  notice,
  planNote,
  onBack,
  backLabel = "Back",
}: {
  mode: "create" | "edit";
  goalId?: string;
  initial?: GoalPrefill;
  templateId?: string | null;
  notice?: string | null;
  planNote?: string | null;
  onBack?: () => void;
  backLabel?: string;
}) {
  const action = mode === "edit" && goalId ? updateGoalAction.bind(null, goalId) : createGoalAction;
  const [state, formAction] = useActionState(action, IDLE_FORM_STATE);
  const [category, setCategory] = useState(initial.category ?? "personal");
  const [progressMode, setProgressMode] = useState(initial.progress_mode === "manual" ? "manual" : "milestones");
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      {onBack ? (
        <div>
          <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
            <ArrowLeft aria-hidden className="h-4 w-4" />
            {backLabel}
          </Button>
        </div>
      ) : null}

      {notice ? <Alert tone="info">{notice}</Alert> : null}
      {planNote ? <Alert tone="info">{planNote}</Alert> : null}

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

      {templateId ? <input type="hidden" name="template_id" value={templateId} /> : null}

      <fieldset className="grid gap-4 rounded-card border border-line bg-paper p-5 sm:p-6">
        <legend className="sr-only">The goal</legend>
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gold-soft text-ink">
            <Target aria-hidden className="h-4 w-4" />
          </span>
          <div>
            <p className="font-heading text-base font-bold text-ink">What do you want to achieve?</p>
            <p className="text-[13px] text-muted">Make it clear and specific enough to act on.</p>
          </div>
        </div>

        <Field label="Goal title" htmlFor="title" error={errors.title} hint="A short, action-oriented title (up to 120 characters).">
          <Input
            id="title"
            name="title"
            required
            maxLength={120}
            defaultValue={initial.title ?? ""}
            placeholder="e.g. Save ₦500,000 for a home office"
            aria-invalid={errors.title ? true : undefined}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="category" error={errors.category}>
            <Select
              id="category"
              name="category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              aria-invalid={errors.category ? true : undefined}
            >
              {GOAL_CATEGORIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          {category === "other" ? (
            <Field label="Your category name" htmlFor="custom_category" error={errors.custom_category}>
              <Input
                id="custom_category"
                name="custom_category"
                maxLength={40}
                defaultValue={initial.custom_category ?? ""}
                placeholder="e.g. Community project"
                aria-invalid={errors.custom_category ? true : undefined}
              />
            </Field>
          ) : (
            <Field label="Target date" htmlFor="target_date" optional error={errors.target_date} hint="Leave blank for an open-ended goal.">
              <Input
                id="target_date"
                name="target_date"
                type="date"
                defaultValue={initial.target_date ?? ""}
                aria-invalid={errors.target_date ? true : undefined}
              />
            </Field>
          )}
        </div>

        {category === "other" ? (
          <Field label="Target date" htmlFor="target_date" optional error={errors.target_date} hint="Leave blank for an open-ended goal.">
            <Input
              id="target_date"
              name="target_date"
              type="date"
              defaultValue={initial.target_date ?? ""}
              aria-invalid={errors.target_date ? true : undefined}
            />
          </Field>
        ) : null}

        <Field label="Description" htmlFor="description" optional error={errors.description}>
          <Textarea
            id="description"
            name="description"
            rows={3}
            maxLength={600}
            defaultValue={initial.description ?? ""}
            placeholder="Any context that will help future you: why this matters, constraints, people involved…"
            aria-invalid={errors.description ? true : undefined}
          />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 rounded-card border border-line bg-paper p-5 sm:p-6">
        <legend className="sr-only">Outcome and success</legend>
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gold-soft text-ink">
            <Flag aria-hidden className="h-4 w-4" />
          </span>
          <div>
            <p className="font-heading text-base font-bold text-ink">What does success look like?</p>
            <p className="text-[13px] text-muted">You can leave these light for now and sharpen them with your plan.</p>
          </div>
        </div>

        <Field label="Target outcome" htmlFor="target_outcome" optional error={errors.target_outcome} hint="The measurable result you're aiming for.">
          <Textarea
            id="target_outcome"
            name="target_outcome"
            rows={2}
            maxLength={300}
            defaultValue={initial.target_outcome ?? ""}
            placeholder="e.g. ₦500,000 sitting in a dedicated savings account by 30 June"
            aria-invalid={errors.target_outcome ? true : undefined}
          />
        </Field>

        <Field label="How will you know you've succeeded?" htmlFor="success_definition" optional error={errors.success_definition}>
          <Textarea
            id="success_definition"
            name="success_definition"
            rows={2}
            maxLength={500}
            defaultValue={initial.success_definition ?? ""}
            placeholder="e.g. The balance reaches ₦500,000 and I didn't borrow to get there"
            aria-invalid={errors.success_definition ? true : undefined}
          />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 rounded-card border border-line bg-paper p-5 sm:p-6">
        <legend className="sr-only">Priority and progress</legend>
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gold-soft text-ink">
            <TrendingUp aria-hidden className="h-4 w-4" />
          </span>
          <div>
            <p className="font-heading text-base font-bold text-ink">Priority and progress</p>
            <p className="text-[13px] text-muted">Choose how much focus this goal gets and how you&apos;ll track it.</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Priority" htmlFor="priority" error={errors.priority}>
            <Select id="priority" name="priority" defaultValue={initial.priority ?? "medium"} aria-invalid={errors.priority ? true : undefined}>
              {PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Progress tracking"
            htmlFor="progress_mode"
            error={errors.progress_mode}
            hint={progressMode === "manual" ? "Update a number whenever you make progress." : "Progress comes from completed milestones."}
          >
            <Select
              id="progress_mode"
              name="progress_mode"
              value={progressMode}
              onChange={(event) => setProgressMode(event.target.value)}
            >
              <option value="milestones">Milestones &amp; tasks</option>
              <option value="manual">Manual metric (e.g. ₦ saved, pages, kg)</option>
            </Select>
          </Field>
        </div>

        {progressMode === "manual" ? (
          <div className="grid gap-4 rounded-xl border border-line bg-sand/50 p-4 sm:grid-cols-2">
            <Field label="Starting value" htmlFor="manual_start" error={errors.manual_start}>
              <Input
                id="manual_start"
                name="manual_start"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                defaultValue={initial.manual_start ?? "0"}
                aria-invalid={errors.manual_start ? true : undefined}
              />
            </Field>
            <Field label="Current value" htmlFor="manual_current" error={errors.manual_current}>
              <Input
                id="manual_current"
                name="manual_current"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                defaultValue={initial.manual_current ?? "0"}
                aria-invalid={errors.manual_current ? true : undefined}
              />
            </Field>
            <Field label="Target value" htmlFor="manual_target" error={errors.manual_target}>
              <Input
                id="manual_target"
                name="manual_target"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                defaultValue={initial.manual_target ?? ""}
                placeholder="e.g. 500000"
                aria-invalid={errors.manual_target ? true : undefined}
              />
            </Field>
            <Field
              label="Unit"
              htmlFor="manual_unit"
              optional
              error={errors.manual_unit}
              hint="Use NGN for naira, or a unit like pages, kg or sessions."
            >
              <Input
                id="manual_unit"
                name="manual_unit"
                maxLength={20}
                defaultValue={initial.manual_unit ?? ""}
                placeholder="e.g. NGN"
                aria-invalid={errors.manual_unit ? true : undefined}
              />
            </Field>
            <p className="text-[13px] leading-5 text-muted sm:col-span-2">
              For naira amounts, enter whole naira (e.g. 500000 for ₦500,000) and set the unit to NGN.
            </p>
          </div>
        ) : null}

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-sand/40 p-3.5">
          <input
            type="checkbox"
            name="is_top_priority"
            defaultChecked={Boolean(initial.is_top_priority)}
            className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-ink)]"
          />
          <span>
            <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Lock aria-hidden className="h-3.5 w-3.5 text-muted" />
              Make this one of my top three priorities
            </span>
            <span className="mt-0.5 block text-[13px] leading-5 text-muted">
              Top priorities stay pinned at the top of your planner. You can have up to three active top priorities.
            </span>
          </span>
        </label>
      </fieldset>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-muted">
          {mode === "edit" ? "Changes apply right away." : "You can edit every detail later."}
        </p>
        <SubmitButton size="lg" pendingLabel="Saving…" icon={<Save aria-hidden className="h-4 w-4" />}>
          {mode === "edit" ? "Save changes" : templateId ? "Create goal & review template plan" : "Create goal"}
        </SubmitButton>
      </div>
    </form>
  );
}
