"use client";

import { useActionState, useState } from "react";
import { Check, Plus, Save } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Field, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { IDLE_FORM_STATE } from "@/lib/forms";
import type { Milestone } from "@/lib/db/types";
import { addMilestoneAction, updateMilestoneAction } from "@/server/actions/goals";

/**
 * Adds a milestone to a goal or edits an existing one. Used inside a
 * collapsible <details> so the goal page stays scannable.
 */
export function MilestoneForm({
  goalId,
  milestone,
  mode,
}: {
  goalId: string;
  milestone?: Pick<Milestone, "id" | "title" | "description" | "due_date">;
  mode: "add" | "edit";
}) {
  const action =
    mode === "edit" && milestone
      ? updateMilestoneAction.bind(null, milestone.id)
      : addMilestoneAction.bind(null, goalId);
  const [title, setTitle] = useState(mode === "edit" ? (milestone?.title ?? "") : "");
  const [description, setDescription] = useState(mode === "edit" ? (milestone?.description ?? "") : "");
  const [dueDate, setDueDate] = useState(mode === "edit" ? (milestone?.due_date ?? "") : "");
  const [state, formAction] = useActionState(
    async (prev: typeof IDLE_FORM_STATE, formData: FormData) => {
      const result = await action(prev, formData);
      if (result.status === "success" && mode === "add") {
        setTitle("");
        setDescription("");
        setDueDate("");
      }
      return result;
    },
    IDLE_FORM_STATE,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {state.status === "error" && state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <Field label="Milestone title" htmlFor={`ms-title-${milestone?.id ?? "new"}`} error={errors.title}>
        <Input
          id={`ms-title-${milestone?.id ?? "new"}`}
          name="title"
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. Finish the first module"
          aria-invalid={errors.title ? true : undefined}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
        <Field label="Description" htmlFor={`ms-desc-${milestone?.id ?? "new"}`} optional error={errors.description}>
          <Input
            id={`ms-desc-${milestone?.id ?? "new"}`}
            name="description"
            maxLength={400}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What does done look like?"
          />
        </Field>
        <Field label="Target date" htmlFor={`ms-due-${milestone?.id ?? "new"}`} optional error={errors.due_date}>
          <Input
            id={`ms-due-${milestone?.id ?? "new"}`}
            name="due_date"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </Field>
      </div>

      <div>
        <SubmitButton
          size="sm"
          variant={mode === "edit" ? "outline" : "primary"}
          pendingLabel="Saving…"
          icon={
            mode === "edit" ? (
              <Save aria-hidden className="h-4 w-4" />
            ) : (
              <Plus aria-hidden className="h-4 w-4" />
            )
          }
        >
          {mode === "edit" ? "Save milestone" : "Add milestone"}
        </SubmitButton>
      </div>
      {state.status === "success" ? (
        <span className="sr-only" role="status">
          <Check aria-hidden className="hidden" />
          Saved
        </span>
      ) : null}
    </form>
  );
}
