"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Field, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { IDLE_FORM_STATE, type FormState } from "@/lib/forms";

type AuthAction = (state: FormState, formData: FormData) => Promise<FormState>;

function StateAlert({ state }: { state: FormState }) {
  if (state.status === "idle" || !state.message) return null;
  return (
    <Alert tone={state.status === "error" ? "error" : "success"} className="mb-5">
      {state.message}
    </Alert>
  );
}

function PasswordInput({
  id,
  name,
  autoComplete,
  error,
  placeholder,
  defaultValue,
}: {
  id: string;
  name: string;
  autoComplete: string;
  error?: string;
  placeholder?: string;
  defaultValue?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        defaultValue={defaultValue}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="pr-12"
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:bg-sand hover:text-ink"
      >
        {visible ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sign in
// ---------------------------------------------------------------------------

export function SignInForm({ next, action }: { next?: string; action: AuthAction }) {
  const [state, formAction] = useActionState(action, IDLE_FORM_STATE);
  return (
    <form action={formAction} noValidate>
      <StateAlert state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <div className="grid gap-4">
        <Field label="Email address" htmlFor="email" error={state.fieldErrors?.email}>
          <Input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            aria-invalid={state.fieldErrors?.email ? true : undefined}
            aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
          />
        </Field>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="password" className="text-sm font-bold text-ink">
              Password
            </label>
            <Link href="/forgot-password" className="rounded text-[13px] font-bold text-ink-soft underline underline-offset-2 hover:text-ink">
              Forgot password?
            </Link>
          </div>
          <PasswordInput id="password" name="password" autoComplete="current-password" placeholder="Your password" error={state.fieldErrors?.password} />
          {state.fieldErrors?.password ? (
            <p id="password-error" role="alert" className="mt-1.5 text-[13px] font-bold text-danger">
              {state.fieldErrors.password}
            </p>
          ) : null}
        </div>
      </div>
      <SubmitButton className="mt-6 w-full" size="lg" pendingLabel="Signing in…">
        <LockKeyhole aria-hidden className="h-4 w-4" />
        Log in
      </SubmitButton>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Sign up
// ---------------------------------------------------------------------------

export function SignUpForm({ next, action }: { next?: string; action: AuthAction }) {
  const [state, formAction] = useActionState(action, IDLE_FORM_STATE);
  return (
    <form action={formAction} noValidate>
      <StateAlert state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <div className="grid gap-4">
        <Field label="Your name" htmlFor="display_name" error={state.fieldErrors?.display_name}>
          <div className="relative">
            <UserRound aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              id="display_name"
              name="display_name"
              autoComplete="name"
              placeholder="e.g. Ada Obi"
              required
              className="pl-9"
              aria-invalid={state.fieldErrors?.display_name ? true : undefined}
              aria-describedby={state.fieldErrors?.display_name ? "display_name-error" : undefined}
            />
          </div>
        </Field>
        <Field label="Email address" htmlFor="email" error={state.fieldErrors?.email}>
          <div className="relative">
            <Mail aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              className="pl-9"
              aria-invalid={state.fieldErrors?.email ? true : undefined}
              aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
            />
          </div>
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          hint="At least 8 characters, including a letter and a number."
          error={state.fieldErrors?.password}
        >
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            placeholder="Create a password"
            error={state.fieldErrors?.password}
          />
        </Field>
        <div>
          <label htmlFor="accepted_terms" className="flex items-start gap-2.5 text-[13.5px] leading-6 text-ink-soft">
            <input
              id="accepted_terms"
              name="accepted_terms"
              type="checkbox"
              className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-ink)]"
              aria-invalid={state.fieldErrors?.accepted_terms ? true : undefined}
              aria-describedby={state.fieldErrors?.accepted_terms ? "accepted_terms-error" : undefined}
            />
            <span>
              I agree to the{" "}
              <Link href="/terms" className="font-bold text-ink underline underline-offset-2">
                Terms of use
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="font-bold text-ink underline underline-offset-2">
                Privacy notice
              </Link>
              .
            </span>
          </label>
          {state.fieldErrors?.accepted_terms ? (
            <p id="accepted_terms-error" role="alert" className="mt-1.5 text-[13px] font-bold text-danger">
              {state.fieldErrors.accepted_terms}
            </p>
          ) : null}
        </div>
      </div>
      <SubmitButton className="mt-6 w-full" size="lg" pendingLabel="Creating your account…">
        Create free account
      </SubmitButton>
      <p className="mt-3 text-center text-xs leading-5 text-muted">
        Free to start. No card required. Full access is a one-time purchase for the 2027 edition.
      </p>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Forgot password
// ---------------------------------------------------------------------------

export function ForgotPasswordForm({ action }: { action: AuthAction }) {
  const [state, formAction] = useActionState(action, IDLE_FORM_STATE);
  return (
    <form action={formAction} noValidate>
      <StateAlert state={state} />
      <Field label="Email address" htmlFor="email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          aria-invalid={state.fieldErrors?.email ? true : undefined}
          aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
        />
      </Field>
      <SubmitButton className="mt-6 w-full" size="lg" pendingLabel="Sending…">
        Send reset link
      </SubmitButton>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Reset password
// ---------------------------------------------------------------------------

export function ResetPasswordForm({ action }: { action: AuthAction }) {
  const [state, formAction] = useActionState(action, IDLE_FORM_STATE);
  return (
    <form action={formAction} noValidate>
      <StateAlert state={state} />
      <div className="grid gap-4">
        <Field label="New password" htmlFor="password" hint="At least 8 characters, including a letter and a number." error={state.fieldErrors?.password}>
          <PasswordInput id="password" name="password" autoComplete="new-password" placeholder="New password" error={state.fieldErrors?.password} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirm_password" error={state.fieldErrors?.confirm_password}>
          <PasswordInput
            id="confirm_password"
            name="confirm_password"
            autoComplete="new-password"
            placeholder="Repeat new password"
            error={state.fieldErrors?.confirm_password}
          />
        </Field>
      </div>
      <SubmitButton className="mt-6 w-full" size="lg" pendingLabel="Saving…">
        Save new password
      </SubmitButton>
    </form>
  );
}
