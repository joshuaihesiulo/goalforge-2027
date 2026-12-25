"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CircleAlert,
  Loader2,
  Mail,
  Save,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Field, Input, Select } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { timezoneOptionsWith } from "@/lib/domain/timezones";
import { IDLE_FORM_STATE } from "@/lib/forms";
import {
  deleteAccountAction,
  updateNotificationSettingsAction,
  updateProfileAction,
} from "@/server/actions/settings";

export interface NotificationPrefsValue {
  in_app_enabled: boolean;
  email_enabled: boolean;
  weekly_checkin_reminder: boolean;
  due_task_reminder: boolean;
  monthly_review_reminder: boolean;
}

export function ProfileSettingsForm({
  initial,
}: {
  initial: { display_name: string; email: string; timezone: string };
}) {
  const [state, formAction, pending] = useActionState(updateProfileAction, IDLE_FORM_STATE);
  const timezones = timezoneOptionsWith(initial.timezone);

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      {state.status === "error" ? <Alert tone="error">{state.message ?? "We couldn't save your profile."}</Alert> : null}

      <Field label="Display name" htmlFor="settings-display-name" error={state.fieldErrors?.display_name}>
        <Input
          id="settings-display-name"
          name="display_name"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          maxLength={60}
          defaultValue={initial.display_name}
          placeholder="How should we greet you?"
          aria-invalid={Boolean(state.fieldErrors?.display_name) || undefined}
        />
      </Field>

      <Field
        label="Time zone"
        htmlFor="settings-timezone"
        error={state.fieldErrors?.timezone}
        hint="Today, reminders and review periods use this time zone. Lagos (WAT) is the default."
      >
        <Select
          id="settings-timezone"
          name="timezone"
          defaultValue={initial.timezone}
          aria-invalid={Boolean(state.fieldErrors?.timezone) || undefined}
        >
          {timezones.map((zone) => (
            <option key={zone.value} value={zone.value}>
              {zone.label}
            </option>
          ))}
        </Select>
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="flex items-center gap-2 text-[12.5px] leading-5 text-muted">
          <Mail aria-hidden className="h-4 w-4 shrink-0" />
          You sign in with <strong className="font-bold text-ink">{initial.email}</strong>
        </p>
        <SubmitButton pendingLabel="Saving…" icon={<Save aria-hidden className="h-4 w-4" />} disabled={pending}>
          Save profile
        </SubmitButton>
      </div>
    </form>
  );
}

const PREF_ITEMS: { name: keyof NotificationPrefsValue; title: string; description: string }[] = [
  {
    name: "in_app_enabled",
    title: "In-app notifications",
    description: "Show reminders in your notification centre and the bell menu.",
  },
  {
    name: "email_enabled",
    title: "Email notifications",
    description: "Send reminders to your account email as well. Full access includes email reminders.",
  },
  {
    name: "weekly_checkin_reminder",
    title: "Weekly check-in",
    description: "A nudge when the new week's check-in opens.",
  },
  {
    name: "due_task_reminder",
    title: "Due tasks",
    description: "A morning reminder when tasks are due or overdue.",
  },
  {
    name: "monthly_review_reminder",
    title: "Monthly review",
    description: "A nudge on the 1st to look back on the month that just ended.",
  },
];

export function NotificationSettingsForm({
  initial,
  emailIncluded,
  emailConfigured,
}: {
  initial: NotificationPrefsValue;
  emailIncluded: boolean;
  emailConfigured: boolean;
}) {
  const [state, formAction, pending] = useActionState(updateNotificationSettingsAction, IDLE_FORM_STATE);

  return (
    <form action={formAction} className="grid gap-4">
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      {state.status === "error" ? (
        <Alert tone="error">{state.message ?? "We couldn't save your preferences."}</Alert>
      ) : null}

      {!emailIncluded || !emailConfigured ? (
        <Alert
          tone="info"
          action={
            !emailIncluded ? (
              <Link href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
                See full access
              </Link>
            ) : undefined
          }
        >
          {!emailIncluded
            ? "Email reminders are part of full access. Your choices are saved now and in-app reminders keep working on the free plan."
            : "Email delivery isn't connected on this deployment yet, so only in-app reminders will arrive for now."}
        </Alert>
      ) : null}

      <fieldset className="grid gap-2.5">
        <legend className="sr-only">Reminder preferences</legend>
        {PREF_ITEMS.map((item) => (
          <label
            key={item.name}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-sand/40 px-4 py-3 transition-colors hover:border-line-strong has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
          >
            <input
              type="checkbox"
              name={item.name}
              defaultChecked={initial[item.name]}
              className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-ink"
            />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-ink">{item.title}</span>
              <span className="mt-0.5 block text-[13px] leading-5 text-muted">{item.description}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="flex items-center gap-2 text-[12.5px] leading-5 text-muted">
          <Bell aria-hidden className="h-4 w-4 shrink-0" />
          Reminders are only ever sent to you. Turn off anything you don&apos;t need.
        </p>
        <SubmitButton pendingLabel="Saving…" icon={<Save aria-hidden className="h-4 w-4" />} disabled={pending}>
          Save preferences
        </SubmitButton>
      </div>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, formAction, pending] = useActionState(deleteAccountAction, IDLE_FORM_STATE);
  const [confirm, setConfirm] = useState("");
  const matches = confirm.trim() === "DELETE";

  return (
    <form action={formAction} className="grid gap-4">
      {state.status === "error" ? (
        <Alert tone="error" title="Account not deleted">
          {state.message ?? "We couldn't delete your account. Please try again or contact support."}
        </Alert>
      ) : null}

      <div className="flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft/50 px-3.5 py-3 text-[13px] leading-6 text-ink-soft">
        <ShieldAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
        <p>
          This permanently deletes your account and every goal, milestone, task, check-in, AI conversation, payment record
          and notification linked to it. There is no undo. Consider{" "}
          <a href="/api/account/export" className="font-bold text-ink underline underline-offset-2">
            exporting your data
          </a>{" "}
          first.
        </p>
      </div>

      <Field
        label="Type DELETE to confirm"
        htmlFor="settings-delete-confirm"
        error={state.fieldErrors?.confirm}
        hint="This is deliberately hard to do by accident."
      >
        <Input
          id="settings-delete-confirm"
          name="confirm"
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          placeholder="DELETE"
          aria-invalid={Boolean(state.fieldErrors?.confirm) || undefined}
        />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="flex items-center gap-1.5 text-[12.5px] leading-5 text-muted">
          <CircleAlert aria-hidden className="h-4 w-4 shrink-0 text-danger" />
          Only continue if you&apos;re sure.
        </p>
        <button
          type="submit"
          disabled={!matches || pending}
          aria-busy={pending}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-danger bg-danger px-4 text-sm font-bold leading-none text-white transition-colors hover:bg-danger/90 disabled:pointer-events-none disabled:opacity-50"
        >
          {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Trash2 aria-hidden className="h-4 w-4" />}
          {pending ? "Deleting…" : "Permanently delete account"}
        </button>
      </div>
    </form>
  );
}
