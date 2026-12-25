"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Loader2,
  Save,
  Sparkles,
} from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Textarea } from "@/components/ui/Field";
import {
  generateReviewSummaryAction,
  saveReviewAction,
  type ReviewSubmission,
} from "@/server/actions/reviews";

type Message = { tone: "success" | "error"; text: string; upgrade?: boolean };

const COPY = {
  weekly: {
    wentWell: "What went well this week?",
    wasDifficult: "What was difficult?",
    nextSteps: "What's your next step?",
    complete: "Complete check-in",
    draft: (saved: string) => `Draft saved ${saved}`,
  },
  monthly: {
    wentWell: "What went well this month?",
    wasDifficult: "What was difficult or got in the way?",
    nextSteps: "What are your next priorities?",
    complete: "Complete review",
    draft: (saved: string) => `Draft saved ${saved}`,
  },
} as const;

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * Weekly/monthly reflection editor. Writing autosaves as a draft (with a
 * visible save confirmation), and the user can explicitly save, complete or
 * ask AI for a short summary grounded in their period stats.
 */
export function ReviewEditor({
  kind,
  periodStart,
  periodEnd,
  periodLabel,
  initial,
  completedLabel,
  summaryQuota,
}: {
  kind: "weekly" | "monthly";
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  initial: {
    wentWell: string;
    wasDifficult: string;
    nextSteps: string;
    aiSummary: string | null;
    completed: boolean;
  };
  completedLabel: string | null;
  summaryQuota: { allowed: boolean; message?: string; upgrade?: boolean };
}) {
  const copy = COPY[kind];
  const [wentWell, setWentWell] = useState(initial.wentWell);
  const [wasDifficult, setWasDifficult] = useState(initial.wasDifficult);
  const [nextSteps, setNextSteps] = useState(initial.nextSteps);
  const [aiSummary, setAiSummary] = useState<string | null>(initial.aiSummary);
  const [completed, setCompleted] = useState(initial.completed);
  const [justCompleted, setJustCompleted] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [autoState, setAutoState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedLabel, setSavedLabel] = useState("");

  const [pending, startTransition] = useTransition();
  const [summaryPending, startSummaryTransition] = useTransition();

  const snapshot = JSON.stringify({ w: wentWell, d: wasDifficult, n: nextSteps });
  const lastSavedSnapshot = useRef(
    JSON.stringify({ w: initial.wentWell, d: initial.wasDifficult, n: initial.nextSteps }),
  );

  function submission(): ReviewSubmission {
    return { kind, periodStart, periodEnd, wentWell, wasDifficult, nextSteps };
  }

  // Debounced draft autosave with confirmation.
  useEffect(() => {
    if (snapshot === lastSavedSnapshot.current) return;
    const timer = setTimeout(async () => {
      if (snapshot === lastSavedSnapshot.current) return;
      setAutoState("saving");
      try {
        const res = await saveReviewAction({ kind, periodStart, periodEnd, wentWell, wasDifficult, nextSteps, complete: false });
        if (res.status === "success") {
          lastSavedSnapshot.current = snapshot;
          setAutoState("saved");
          setSavedLabel(nowLabel());
        } else {
          setAutoState("error");
        }
      } catch {
        setAutoState("error");
      }
    }, 1600);
    return () => clearTimeout(timer);
  }, [snapshot, kind, periodStart, periodEnd, wentWell, wasDifficult, nextSteps]);

  function saveDraft() {
    startTransition(async () => {
      const currentSnapshot = snapshot;
      setMessage(null);
      try {
        const res = await saveReviewAction({ ...submission(), complete: false });
        if (res.status === "success") {
          lastSavedSnapshot.current = currentSnapshot;
          setAutoState("saved");
          setSavedLabel(nowLabel());
          setMessage({ tone: "success", text: res.message ?? "Draft saved." });
        } else {
          setMessage({ tone: "error", text: res.message ?? "We couldn't save your draft. Please try again." });
        }
      } catch {
        setMessage({ tone: "error", text: "We couldn't save your draft. Please try again." });
      }
    });
  }

  function completeReview() {
    startTransition(async () => {
      const currentSnapshot = snapshot;
      setMessage(null);
      try {
        const res = await saveReviewAction({ ...submission(), complete: true });
        if (res.status === "success") {
          lastSavedSnapshot.current = currentSnapshot;
          setAutoState("saved");
          setSavedLabel(nowLabel());
          setCompleted(true);
          setJustCompleted(true);
          setMessage({ tone: "success", text: res.message ?? "Review completed." });
        } else {
          setMessage({ tone: "error", text: res.message ?? "We couldn't complete your review. Please try again." });
        }
      } catch {
        setMessage({ tone: "error", text: "We couldn't complete your review. Please try again." });
      }
    });
  }

  function summarise() {
    startSummaryTransition(async () => {
      const currentSnapshot = snapshot;
      setMessage(null);
      try {
        const res = await generateReviewSummaryAction(submission());
        if (res.status === "success") {
          lastSavedSnapshot.current = currentSnapshot;
          setAutoState("saved");
          setSavedLabel(nowLabel());
          if (res.aiSummary) setAiSummary(res.aiSummary);
          setMessage({ tone: "success", text: res.message ?? "Summary ready." });
        } else {
          setMessage({
            tone: "error",
            text: res.message ?? "We couldn't summarise your review right now. Your writing is saved.",
            upgrade: res.upgrade,
          });
        }
      } catch {
        setMessage({ tone: "error", text: "We couldn't summarise your review right now. Your writing is saved." });
      }
    });
  }

  const busy = pending || summaryPending;
  const autoText =
    autoState === "saving"
      ? "Saving draft…"
      : autoState === "saved"
        ? copy.draft(savedLabel)
        : autoState === "error"
          ? "Couldn't autosave — use Save draft."
          : "";

  return (
    <div className="grid gap-5">
      {/* Header row with status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-paper px-4 py-3.5 sm:px-5">
        <div>
          <p className="eyebrow text-muted">Reflection</p>
          <h2 className="mt-0.5 font-heading text-lg font-bold text-ink">{periodLabel}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {completed ? (
            <Badge tone="success" icon={<CheckCircle2 aria-hidden className="h-3 w-3" />}>
              Completed
            </Badge>
          ) : (
            <Badge tone="gold">In progress</Badge>
          )}
          <span role="status" aria-live="polite" className="min-h-5 text-[12.5px] font-bold text-muted">
            {autoText}
          </span>
        </div>
      </div>

      {completed && completedLabel ? (
        <p className="text-[12.5px] text-muted">
          {justCompleted ? "Completed just now." : `Completed ${completedLabel}.`} You can edit your answers any time — changes
          keep your review completed.
        </p>
      ) : null}

      {message ? (
        <Alert
          tone={message.tone}
          action={
            message.upgrade ? (
              <Link href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
                See full access
              </Link>
            ) : undefined
          }
        >
          {message.text}
        </Alert>
      ) : null}

      <div className="grid gap-4 rounded-card border border-line bg-paper p-5 sm:p-6">
        <Field
          label={copy.wentWell}
          htmlFor={`${kind}-went-well`}
          hint="Wins, progress and moments you're glad about — however small."
        >
          <Textarea
            id={`${kind}-went-well`}
            name="went_well"
            rows={4}
            maxLength={1500}
            value={wentWell}
            onChange={(event) => setWentWell(event.target.value)}
            placeholder="e.g. I finished two practice tests and kept my study blocks on Tuesday and Thursday."
          />
        </Field>

        <Field
          label={copy.wasDifficult}
          htmlFor={`${kind}-was-difficult`}
          hint="Honest is more useful than perfect. What got in the way?"
        >
          <Textarea
            id={`${kind}-was-difficult`}
            name="was_difficult"
            rows={4}
            maxLength={1500}
            value={wasDifficult}
            onChange={(event) => setWasDifficult(event.target.value)}
            placeholder="e.g. Midweek work ran late and I skipped Wednesday's session."
          />
        </Field>

        <Field
          label={copy.nextSteps}
          htmlFor={`${kind}-next-steps`}
          hint="One or two concrete adjustments for what comes next."
        >
          <Textarea
            id={`${kind}-next-steps`}
            name="next_steps"
            rows={4}
            maxLength={1500}
            value={nextSteps}
            onChange={(event) => setNextSteps(event.target.value)}
            placeholder="e.g. Move the Wednesday session to Thursday evening and keep the weekend review."
          />
        </Field>

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button type="button" variant="outline" onClick={saveDraft} disabled={busy} aria-busy={pending}>
            {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Save aria-hidden className="h-4 w-4" />}
            Save draft
          </Button>
          <Button type="button" variant="primary" onClick={completeReview} disabled={busy} aria-busy={pending}>
            {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <CheckCircle2 aria-hidden className="h-4 w-4" />}
            {completed ? `Update ${kind === "weekly" ? "check-in" : "review"}` : copy.complete}
          </Button>
          <span className="text-[12.5px] text-muted">
            Your writing saves automatically as a draft while you type.
          </span>
        </div>
      </div>

      {/* AI summary */}
      <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
              <Sparkles aria-hidden className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">AI summary</h2>
              <p className="mt-0.5 max-w-xl text-[13.5px] leading-6 text-muted">
                A short reflection drawn from your saved numbers for this period and what you wrote above. It&apos;s a
                suggestion to help you spot patterns — not a verdict, and not professional advice.
              </p>
            </div>
          </div>
          <div>
            {summaryQuota.allowed ? (
              <Button type="button" variant="dark" size="sm" onClick={summarise} disabled={busy} aria-busy={summaryPending}>
                {summaryPending ? (
                  <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles aria-hidden className="h-4 w-4" />
                )}
                {summaryPending ? "Summarising…" : aiSummary ? "Regenerate summary" : "Summarise with AI"}
              </Button>
            ) : (
              <Badge tone="neutral">Not on your plan</Badge>
            )}
          </div>
        </div>

        {!summaryQuota.allowed && summaryQuota.message ? (
          <Alert
            tone="info"
            className="mt-4"
            action={
              summaryQuota.upgrade ? (
                <Link href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
                  See full access
                </Link>
              ) : undefined
            }
          >
            {summaryQuota.message}
          </Alert>
        ) : null}

        {aiSummary ? (
          <div className="mt-4 rounded-xl border border-line bg-sand/60 p-4">
            <p className="whitespace-pre-line text-[14.5px] leading-7 text-ink-soft">{aiSummary}</p>
            <p className="mt-3 border-t border-line pt-3 text-[12px] leading-5 text-muted">
              Generated from your saved records and writing. Your original answers above are what count.
            </p>
          </div>
        ) : summaryQuota.allowed ? (
          <p className="mt-4 rounded-xl border border-dashed border-line-strong bg-sand/40 px-4 py-4 text-[13px] leading-5 text-muted">
            No summary yet. Write your reflection above and choose <strong className="font-bold text-ink">Summarise with AI</strong>{" "}
            when you&apos;d like a fresh perspective.
          </p>
        ) : null}
      </section>
    </div>
  );
}
