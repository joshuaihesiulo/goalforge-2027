"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Sparkles } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { ButtonSize, ButtonVariant } from "@/components/ui/Button";
import { IDLE_FORM_STATE } from "@/lib/forms";
import { generatePlanAction } from "@/server/actions/plan";

/**
 * Starts AI plan generation or regeneration for a goal. Only creates a
 * pending draft — nothing is applied until the user reviews and confirms it.
 */
export function PlanGenerateButton({
  goalId,
  mode,
  allowed,
  deniedMessage,
  upgrade = false,
  label,
  variant = "primary",
  size = "md",
  className,
}: {
  goalId: string;
  mode: "initial" | "regenerate";
  allowed: boolean;
  deniedMessage?: string;
  upgrade?: boolean;
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  const [state, formAction] = useActionState(generatePlanAction.bind(null, goalId), IDLE_FORM_STATE);

  if (!allowed) {
    return (
      <Alert
        tone="info"
        action={
          upgrade ? (
            <Link href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
              See full access
            </Link>
          ) : undefined
        }
      >
        {deniedMessage ?? "AI plan drafts aren't available on your current allowance right now."}
      </Alert>
    );
  }

  const pendingLabel = mode === "regenerate" ? "Drafting a fresh plan…" : "Drafting your plan…";
  const buttonLabel = label ?? (mode === "regenerate" ? "Regenerate plan draft" : "Generate plan draft with AI");

  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="mode" value={mode} />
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
      <div>
        <SubmitButton
          variant={variant}
          size={size}
          className={className}
          pendingLabel={pendingLabel}
          icon={<Sparkles aria-hidden className="h-4 w-4" />}
        >
          {buttonLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
