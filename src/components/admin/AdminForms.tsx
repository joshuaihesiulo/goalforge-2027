"use client";

import { useActionState, useState } from "react";
import { Gift, Save, ShieldOff } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { IDLE_FORM_STATE } from "@/lib/forms";
import {
  adminGrantEntitlementAction,
  adminRevokeEntitlementAction,
  adminUpdateLimitsAction,
} from "@/server/actions/admin";

export interface AdminLimitDefaults {
  planGenerationsDaily: number | null;
  planRegenerationsDaily: number | null;
  clarifyGoalDaily: number | null;
  assistantMessagesDaily: number | null;
  reviewSummariesMonthly: number | null;
}

export interface AdminLimitsInitial {
  plan_generations_daily: number | null;
  plan_regenerations_daily: number | null;
  clarify_goal_daily: number | null;
  assistant_messages_daily: number | null;
  review_summaries_monthly: number | null;
  note: string;
}

const LIMIT_FIELDS: {
  name: keyof AdminLimitDefaults;
  initialKey: keyof Omit<AdminLimitsInitial, "note">;
  label: string;
  description: string;
}[] = [
  {
    name: "planGenerationsDaily",
    initialKey: "plan_generations_daily",
    label: "Plan generations per day",
    description: "AI action plans this account can generate each day.",
  },
  {
    name: "planRegenerationsDaily",
    initialKey: "plan_regenerations_daily",
    label: "Plan regenerations per day",
    description: "Fresh AI plan drafts this account can request each day.",
  },
  {
    name: "clarifyGoalDaily",
    initialKey: "clarify_goal_daily",
    label: "Goal clarifications per day",
    description: "Clarify-with-AI requests allowed each day.",
  },
  {
    name: "assistantMessagesDaily",
    initialKey: "assistant_messages_daily",
    label: "AI Guide messages per day",
    description: "Set to 0 to switch the AI Guide off for this account.",
  },
  {
    name: "reviewSummariesMonthly",
    initialKey: "review_summaries_monthly",
    label: "AI review summaries per month",
    description: "Set to 0 to switch AI review summaries off for this account.",
  },
];

function defaultValueLabel(value: number | null): string {
  return value === null ? "unlimited" : String(value);
}

export function AdminLimitsForm({
  userId,
  initial,
  defaults,
}: {
  userId: string;
  initial: AdminLimitsInitial;
  defaults: AdminLimitDefaults;
}) {
  const [state, formAction] = useActionState(adminUpdateLimitsAction.bind(null, userId), IDLE_FORM_STATE);

  return (
    <form action={formAction} className="grid gap-4">
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      {state.status === "error" ? (
        <Alert tone="error">
          {state.message ?? "We couldn't save the limit override."}
          {state.fieldErrors && Object.keys(state.fieldErrors).length > 0 ? (
            <ul className="mt-1.5 list-disc pl-4 text-[12.5px]">
              {Object.entries(state.fieldErrors).map(([key, message]) => (
                <li key={key}>{message}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {LIMIT_FIELDS.map((field) => {
          const planned = defaults[field.name];
          const hasOverride = initial[field.initialKey] !== null;
          return (
            <Field
              key={field.initialKey}
              label={field.label}
              htmlFor={`admin-limit-${field.initialKey}`}
              hint={`${field.description} Blank = plan default (${defaultValueLabel(planned)})${
                hasOverride ? " · currently overridden" : ""
              }.`}
            >
              <Input
                id={`admin-limit-${field.initialKey}`}
                name={field.initialKey}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder={planned === null ? "Unlimited" : String(planned)}
                defaultValue={initial[field.initialKey] === null ? "" : String(initial[field.initialKey])}
              />
            </Field>
          );
        })}
      </div>

      <Field label="Reason / note" htmlFor="admin-limit-note" optional hint="Shown in the admin audit log. Don't include private user content.">
        <Textarea
          id="admin-limit-note"
          name="note"
          rows={2}
          maxLength={300}
          defaultValue={initial.note}
          placeholder="e.g. Support ticket #123 — temporarily raised daily limit"
        />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-[12.5px] leading-5 text-muted">
          Overrides apply immediately and are recorded in the audit log.
        </p>
        <SubmitButton pendingLabel="Saving…" icon={<Save aria-hidden className="h-4 w-4" />}>
          Save overrides
        </SubmitButton>
      </div>
    </form>
  );
}

export function AdminGrantForm({ userId }: { userId: string }) {
  const [state, formAction] = useActionState(adminGrantEntitlementAction, IDLE_FORM_STATE);

  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="user_id" value={userId} />
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      {state.status === "error" ? <Alert tone="error">{state.message ?? "We couldn't grant full access."}</Alert> : null}
      <Field
        label="Grant full access"
        htmlFor="admin-grant-note"
        optional
        hint="Use for manual bank transfers, support resolutions or promo access. The grant is recorded in the audit log."
      >
        <Input
          id="admin-grant-note"
          name="note"
          type="text"
          maxLength={300}
          placeholder="e.g. Paid by bank transfer — ticket #123"
        />
      </Field>
      <div>
        <SubmitButton variant="dark" pendingLabel="Granting…" icon={<Gift aria-hidden className="h-4 w-4" />}>
          Grant full access
        </SubmitButton>
      </div>
    </form>
  );
}

export function AdminRevokeControl({ userId }: { userId: string }) {
  const [reason, setReason] = useState("");

  async function revoke() {
    const formData = new FormData();
    formData.set("user_id", userId);
    formData.set("reason", reason.trim() || "Revoked from admin user page");
    const result = await adminRevokeEntitlementAction(IDLE_FORM_STATE, formData);
    if (result.status === "success") {
      setReason("");
      return { ok: true };
    }
    return { ok: false, error: result.message ?? "We couldn't revoke full access." };
  }

  return (
    <div className="grid gap-3">
      <Field
        label="Reason for revoking"
        htmlFor="admin-revoke-reason"
        optional
        hint="Recorded in the audit log. Refunds from Selar revoke access automatically."
      >
        <Input
          id="admin-revoke-reason"
          type="text"
          maxLength={300}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="e.g. Refund approved — ticket #123"
        />
      </Field>
      <div>
        <ConfirmButton
          title="Revoke full access for this account?"
          description="The account goes back to the free plan immediately and its active entitlement is marked revoked. The user keeps their goals, tasks and reviews. This is recorded in the audit log."
          confirmLabel="Revoke full access"
          triggerLabel={
            <>
              <ShieldOff aria-hidden className="h-3.5 w-3.5" />
              Revoke full access
            </>
          }
          triggerVariant="danger-outline"
          triggerSize="md"
          action={revoke}
        />
      </div>
    </div>
  );
}
