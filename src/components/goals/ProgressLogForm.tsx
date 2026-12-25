"use client";

import { useActionState, useState } from "react";
import { TrendingUp } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Field, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { IDLE_FORM_STATE } from "@/lib/forms";
import { logProgressAction } from "@/server/actions/goals";

/** Records a new manual metric value for a goal. */
export function ProgressLogForm({
  goalId,
  initialValue,
  unit,
}: {
  goalId: string;
  initialValue: string;
  unit?: string;
}) {
  const [value, setValue] = useState(initialValue);
  const [note, setNote] = useState("");
  const [state, formAction] = useActionState(
    async (prev: typeof IDLE_FORM_STATE, formData: FormData) => {
      const result = await logProgressAction.bind(null, goalId)(prev, formData);
      if (result.status === "success") setNote("");
      return result;
    },
    IDLE_FORM_STATE,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-3" noValidate>
      {state.status === "error" && state.message ? <Alert tone="error">{state.message}</Alert> : null}
      {state.status === "success" && state.message ? <Alert tone="success">{state.message}</Alert> : null}

      <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-end">
        <Field
          label={unit ? `New value (${unit})` : "New value"}
          htmlFor="progress-current-value"
          error={errors.current_value}
        >
          <Input
            id="progress-current-value"
            name="current_value"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            required
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-invalid={errors.current_value ? true : undefined}
          />
        </Field>
        <Field label="Note" htmlFor="progress-note" optional error={errors.note}>
          <Input
            id="progress-note"
            name="note"
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Added this week's transfer"
          />
        </Field>
        <SubmitButton
          pendingLabel="Saving…"
          icon={<TrendingUp aria-hidden className="h-4 w-4" />}
          className="sm:mb-0.5"
        >
          Log progress
        </SubmitButton>
      </div>
    </form>
  );
}
