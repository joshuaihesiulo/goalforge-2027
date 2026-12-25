"use client";

import { useActionState } from "react";
import { ArrowRight, Loader2, Lock } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { IDLE_FORM_STATE } from "@/lib/forms";
import { startCheckoutAction } from "@/server/actions/checkout";

/**
 * Starts a Selar checkout. This only creates a pending payment intent and
 * sends the browser to Selar; it never grants access by itself.
 */
export function CheckoutButton({
  label = "Unlock full access",
  disabled = false,
  disabledLabel,
}: {
  label?: string;
  disabled?: boolean;
  disabledLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(startCheckoutAction, IDLE_FORM_STATE);

  return (
    <form action={formAction} className="grid gap-2.5">
      {state.status === "error" ? <Alert tone="error">{state.message ?? "We couldn't start checkout."}</Alert> : null}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={disabled || pending}
        aria-busy={pending}
        className="w-full"
      >
        {pending ? (
          <>
            <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
            Opening secure checkout…
          </>
        ) : disabled ? (
          <>
            <Lock aria-hidden className="h-4 w-4" />
            {disabledLabel ?? "Checkout isn't connected yet"}
          </>
        ) : (
          <>
            {label}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </>
        )}
      </Button>
    </form>
  );
}
