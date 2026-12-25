"use client";

import { AlertTriangle, Loader2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, buttonClasses, type ButtonSize, type ButtonVariant } from "./Button";

export type ConfirmActionResult = { ok: boolean; error?: string } | void;

/**
 * Accessible confirmation dialog for destructive or irreversible actions.
 * The action runs on the server; errors are shown inside the dialog and a
 * NEXT_REDIRECT thrown by a server action is re-thrown so Next can navigate.
 */
export function ConfirmButton({
  title,
  description,
  confirmLabel = "Confirm",
  triggerLabel,
  triggerVariant = "danger-outline",
  triggerSize = "sm",
  triggerClassName,
  triggerTitle,
  confirmVariant = "danger",
  action,
}: {
  title: string;
  description: string;
  confirmLabel?: string;
  triggerLabel: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  triggerClassName?: string;
  triggerTitle?: string;
  confirmVariant?: ButtonVariant;
  action: () => Promise<ConfirmActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  function close() {
    if (pending) return;
    setOpen(false);
    setError(null);
  }

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        setError(null);
        return;
      }
      if (event.key === "Tab" && panelRef.current) {
        const focusable = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  async function handleConfirm() {
    setPending(true);
    setError(null);
    try {
      const result = await action();
      if (result && result.ok === false) {
        setError(result.error ?? "That didn't work. Please try again.");
        return;
      }
      setOpen(false);
    } catch (caught) {
      const digest =
        caught && typeof caught === "object" && "digest" in caught ? String((caught as { digest?: unknown }).digest) : "";
      if (digest.startsWith("NEXT_REDIRECT")) throw caught;
      setError("That didn't work. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        variant={triggerVariant}
        size={triggerSize}
        className={triggerClassName}
        title={triggerTitle}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        {triggerLabel}
      </Button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-4 sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            className="w-full max-w-md rounded-2xl border border-line bg-paper p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-danger-soft text-danger">
                  <AlertTriangle aria-hidden className="h-5 w-5" />
                </span>
                <div>
                  <h2 id={titleId} className="font-heading text-lg font-bold text-ink">
                    {title}
                  </h2>
                  <p id={descriptionId} className="mt-1.5 text-sm leading-6 text-muted">
                    {description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                disabled={pending}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-sand hover:text-ink disabled:opacity-50"
              >
                <X aria-hidden className="h-4 w-4" />
              </button>
            </div>

            {error ? (
              <p role="alert" className="mt-4 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-sm font-bold text-danger">
                {error}
              </p>
            ) : null}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button ref={cancelRef} type="button" onClick={close} disabled={pending} className={buttonClasses("outline")}>
                Keep it
              </button>
              <Button variant={confirmVariant} onClick={handleConfirm} disabled={pending} aria-busy={pending}>
                {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
                {pending ? "Working…" : confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
