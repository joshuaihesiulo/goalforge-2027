"use client";

import { useActionState } from "react";
import { Save, SlidersHorizontal } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Field, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { EditionSettings, LimitsSettings, TierLimits } from "@/lib/domain/access";
import { IDLE_FORM_STATE } from "@/lib/forms";
import { adminSaveSettingsAction } from "@/server/actions/admin";

type NumericTierKey = Exclude<keyof TierLimits, "emailReminders">;

const TIER_FIELDS: { key: NumericTierKey; label: string; hint: string }[] = [
  { key: "maxActiveGoals", label: "Max active goals", hint: "Blank = unlimited" },
  { key: "planGenerationsTotal", label: "Plan generations — total", hint: "Blank = no lifetime cap" },
  { key: "planGenerationsDaily", label: "Plan generations — per day", hint: "Blank = unlimited" },
  { key: "planRegenerationsTotal", label: "Plan regenerations — total", hint: "Blank = no lifetime cap" },
  { key: "planRegenerationsDaily", label: "Plan regenerations — per day", hint: "0 = off" },
  { key: "clarifyGoalDaily", label: "Goal clarifications — per day", hint: "0 = off" },
  { key: "assistantMessagesDaily", label: "AI Guide messages — per day", hint: "0 = off" },
  { key: "reviewSummariesMonthly", label: "AI review summaries — per month", hint: "0 = off" },
];

function TierEditor({
  tier,
  title,
  description,
  limits,
}: {
  tier: "free" | "paid";
  title: string;
  description: string;
  limits: TierLimits;
}) {
  return (
    <fieldset className="rounded-card border border-line bg-paper p-4 sm:p-5">
      <legend className="px-1 font-heading text-base font-bold text-ink">{title}</legend>
      <p className="mb-4 text-[12.5px] leading-5 text-muted">{description}</p>
      <div className="grid gap-3.5 sm:grid-cols-2">
        {TIER_FIELDS.map((field) => {
          const value = limits[field.key];
          return (
            <Field key={field.key} label={field.label} htmlFor={`${tier}_${field.key}`} hint={field.hint}>
              <Input
                id={`${tier}_${field.key}`}
                name={`${tier}_${field.key}`}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="Unlimited"
                defaultValue={value === null ? "" : String(value)}
              />
            </Field>
          );
        })}
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-sand/50 px-3.5 py-3">
        <input
          type="checkbox"
          name={`${tier}_emailReminders`}
          defaultChecked={limits.emailReminders}
          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-ink"
        />
        <span>
          <span className="block text-sm font-bold text-ink">Email reminders</span>
          <span className="mt-0.5 block text-[12.5px] leading-5 text-muted">
            Lets this plan send reminders by email (still requires Resend to be configured on the server).
          </span>
        </span>
      </label>
    </fieldset>
  );
}

export function AdminSettingsForm({
  initial,
}: {
  initial: { limits: LimitsSettings; edition: EditionSettings };
}) {
  const [state, formAction] = useActionState(adminSaveSettingsAction, IDLE_FORM_STATE);
  const fieldErrors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-5">
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
      {state.status === "error" ? (
        <Alert tone="error" title="Settings not saved">
          {state.message ?? "We couldn't save the settings."}
          {Object.keys(fieldErrors).length > 0 ? (
            <ul className="mt-1.5 list-disc pl-4 text-[12.5px]">
              {Object.values(fieldErrors).map((message, index) => (
                <li key={`${message}-${index}`}>{message}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}

      {/* Edition & price */}
      <fieldset className="rounded-card border border-line bg-paper p-4 sm:p-5">
        <legend className="flex items-center gap-2 px-1 font-heading text-base font-bold text-ink">
          <SlidersHorizontal aria-hidden className="h-4 w-4 text-muted" />
          Edition &amp; price
        </legend>
        <p className="mb-4 text-[12.5px] leading-5 text-muted">
          Shown on the landing page, upgrade page and checkout. The price is in naira (major units) and stored in minor
          units; leave it blank to show &ldquo;price at checkout&rdquo; instead.
        </p>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Edition title" htmlFor="edition_title" error={fieldErrors.edition_title}>
            <Input id="edition_title" name="edition_title" type="text" required maxLength={80} defaultValue={initial.edition.title} />
          </Field>
          <Field label="Edition year" htmlFor="edition_year" error={fieldErrors.edition_year}>
            <Input
              id="edition_year"
              name="edition_year"
              type="number"
              inputMode="numeric"
              required
              min={2024}
              max={2100}
              defaultValue={String(initial.edition.year)}
            />
          </Field>
          <Field
            label="Product key"
            htmlFor="edition_productKey"
            error={fieldErrors.edition_productKey}
            hint="Entitlements are checked against this key. Only change before launch."
          >
            <Input
              id="edition_productKey"
              name="edition_productKey"
              type="text"
              required
              maxLength={60}
              defaultValue={initial.edition.productKey}
            />
          </Field>
          <div className="grid grid-cols-[1fr_110px] gap-3">
            <Field
              label="Price (naira)"
              htmlFor="edition_price"
              error={fieldErrors.edition_price}
              hint="e.g. 7500. Blank = not set."
            >
              <Input
                id="edition_price"
                name="edition_price"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="Not set"
                defaultValue={initial.edition.priceMinor === null ? "" : String(initial.edition.priceMinor / 100)}
              />
            </Field>
            <Field label="Currency" htmlFor="edition_currency" error={fieldErrors.edition_currency}>
              <Input
                id="edition_currency"
                name="edition_currency"
                type="text"
                required
                maxLength={3}
                minLength={3}
                defaultValue={initial.edition.currency}
                className="uppercase"
              />
            </Field>
          </div>
        </div>
      </fieldset>

      {/* Tier limits */}
      <div className="grid gap-4 lg:grid-cols-2">
        <TierEditor
          tier="free"
          title="Free plan limits"
          description="Blank means unlimited. 0 switches a feature off (the upgrade page shows it as not included)."
          limits={initial.limits.free}
        />
        <TierEditor
          tier="paid"
          title="Full access limits"
          description="Applies to active entitlements (verified Selar payments, admin grants and promos)."
          limits={initial.limits.paid}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-paper p-4 sm:px-5">
        <p className="text-[12.5px] leading-5 text-muted">
          Changes apply to new requests immediately and are written to the admin audit log. Per-user overrides still take
          priority over plan limits.
        </p>
        <SubmitButton pendingLabel="Saving…" icon={<Save aria-hidden className="h-4 w-4" />}>
          Save settings
        </SubmitButton>
      </div>
    </form>
  );
}
