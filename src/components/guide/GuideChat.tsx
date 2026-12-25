"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Compass,
  Lightbulb,
  Loader2,
  Lock,
  NotebookPen,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { IDLE_FORM_STATE } from "@/lib/forms";
import { formatTimestampInZone } from "@/lib/domain/dates";
import { clearGuideHistoryAction, sendGuideMessageAction } from "@/server/actions/guide";

export interface GuideMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

const STARTERS = [
  {
    icon: Compass,
    label: "What should I focus on this week?",
    prompt: "Looking at my current goals, top priorities and open tasks, what should I focus on this week?",
  },
  {
    icon: Lightbulb,
    label: "I feel stuck on a goal",
    prompt: "I feel stuck on one of my goals. Based on what you know about my planner, help me find a small, realistic next step.",
  },
  {
    icon: Target,
    label: "Which goal needs attention?",
    prompt: "Looking at my active goals and their progress, which one needs my attention first, and why?",
  },
  {
    icon: NotebookPen,
    label: "Help me plan around a busy week",
    prompt: "I have a busy week coming up. Help me choose what to keep, what to reschedule and what to let wait.",
  },
] as const;

const KNOWS = [
  "Your saved goals, milestones and their statuses",
  "Your open tasks, due dates and priorities",
  "Your weekly check-ins and monthly reviews (the text you wrote)",
  "Your onboarding answers, time zone and today's date",
];

export function GuideChat({
  messages,
  quota,
  timezone,
}: {
  messages: GuideMessage[];
  quota: { allowed: boolean; message?: string; upgrade?: boolean };
  timezone: string;
}) {
  const [content, setContent] = useState("");
  const [state, formAction, pending] = useActionState(sendGuideMessageAction, IDLE_FORM_STATE);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const lastHandledAnswer = useRef<string | null>(null);

  // Clear the composer once a reply arrives (keep the text on errors so it can be resent).
  useEffect(() => {
    if (state.status === "success" && state.answer && lastHandledAnswer.current !== state.answer) {
      lastHandledAnswer.current = state.answer;
      setContent("");
    }
  }, [state]);

  const lastAssistant = [...messages].reverse().find((message) => message.role === "assistant");
  const liveAnswer =
    state.status === "success" && state.answer && lastAssistant?.content !== state.answer ? state.answer : null;

  useEffect(() => {
    if (liveAnswer || messages.length > 0) {
      historyRef.current?.scrollIntoView({ block: "end" });
    }
  }, [liveAnswer, messages.length]);

  function fillStarter(prompt: string) {
    setContent(prompt);
    textareaRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (quota.allowed && !pending && content.trim().length > 0) {
        event.currentTarget.form?.requestSubmit();
      }
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:items-start">
      <div className="grid gap-4">
        {/* Conversation */}
        <section
          aria-labelledby="guide-conversation-heading"
          className="flex min-h-[420px] flex-col rounded-card border border-line bg-paper"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-gold">
                <Sparkles aria-hidden className="h-4 w-4" />
              </span>
              <div>
                <h2 id="guide-conversation-heading" className="font-heading text-[15px] font-bold leading-tight text-ink">
                  Conversation
                </h2>
                <p className="text-[12px] text-muted">
                  {messages.length > 0
                    ? `${messages.length} ${messages.length === 1 ? "message" : "messages"} saved in your history`
                    : "New conversation"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {quota.allowed ? (
                <Badge tone="gold" icon={<Sparkles aria-hidden className="h-3 w-3" />}>
                  Available on your plan
                </Badge>
              ) : (
                <Badge tone="neutral" icon={<Lock aria-hidden className="h-3 w-3" />}>
                  Not on your plan
                </Badge>
              )}
              {messages.length > 0 ? (
                <ConfirmButton
                  title="Clear your AI Guide conversation?"
                  description="This deletes every message in your Guide history, on the server and in your data export. Your goals, tasks and reviews are not affected. This can't be undone."
                  confirmLabel="Clear conversation"
                  triggerLabel={
                    <>
                      <Trash2 aria-hidden className="h-3.5 w-3.5" />
                      Clear
                    </>
                  }
                  triggerVariant="ghost"
                  triggerSize="sm"
                  action={clearGuideHistoryAction}
                />
              ) : null}
            </div>
          </div>

          <div ref={historyRef} className="flex-1 px-4 py-5 sm:px-5" aria-live="polite">
            {messages.length === 0 && !liveAnswer ? (
              <div className="flex h-full flex-col items-center justify-center px-2 py-8 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-gold-soft text-ink">
                  <Sparkles aria-hidden className="h-5 w-5" />
                </span>
                <h3 className="mt-3 font-heading text-lg font-bold text-ink">What&apos;s on your mind?</h3>
                <p className="mt-1.5 max-w-md text-sm leading-6 text-muted">
                  Ask about your goals, get help choosing a next step, or think through a tricky week. The Guide answers
                  using the goals, tasks and reviews you&apos;ve saved here.
                </p>
                {quota.allowed ? (
                  <div className="mt-5 grid w-full max-w-lg gap-2 sm:grid-cols-2">
                    {STARTERS.map((starter) => {
                      const Icon = starter.icon;
                      return (
                        <button
                          key={starter.label}
                          type="button"
                          onClick={() => fillStarter(starter.prompt)}
                          className="flex items-start gap-2.5 rounded-xl border border-line bg-sand/60 px-3.5 py-3 text-left text-[13px] font-bold leading-5 text-ink transition-colors hover:border-ink hover:bg-sand"
                        >
                          <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
                          {starter.label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : (
              <ol className="grid gap-4">
                {messages.map((message) => {
                  const isUser = message.role === "user";
                  return (
                    <li key={message.id} className={isUser ? "flex justify-end" : "flex justify-start"}>
                      <div className={isUser ? "max-w-[88%] sm:max-w-[78%]" : "max-w-[94%] sm:max-w-[88%]"}>
                        <div
                          className={
                            isUser
                              ? "rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[14px] leading-6 text-white"
                              : "rounded-2xl rounded-bl-md border border-line bg-sand/70 px-4 py-3 text-[14px] leading-7 text-ink-soft"
                          }
                        >
                          {!isUser ? (
                            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted">
                              <Sparkles aria-hidden className="h-3 w-3 text-gold-strong" />
                              AI Guide
                            </p>
                          ) : null}
                          <p className="whitespace-pre-line">{message.content}</p>
                        </div>
                        <p className={`mt-1 text-[11px] text-muted ${isUser ? "text-right" : ""}`}>
                          {formatTimestampInZone(message.created_at, timezone)}
                        </p>
                      </div>
                    </li>
                  );
                })}
                {liveAnswer ? (
                  <li className="flex justify-start">
                    <div className="max-w-[94%] sm:max-w-[88%]">
                      <div className="rounded-2xl rounded-bl-md border border-line bg-sand/70 px-4 py-3 text-[14px] leading-7 text-ink-soft">
                        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted">
                          <Sparkles aria-hidden className="h-3 w-3 text-gold-strong" />
                          AI Guide
                        </p>
                        <p className="whitespace-pre-line">{liveAnswer}</p>
                      </div>
                    </div>
                  </li>
                ) : null}
              </ol>
            )}
          </div>

          {/* Composer / locked state */}
          <div className="border-t border-line px-4 py-4 sm:px-5">
            {state.status === "error" ? (
              <Alert
                tone="error"
                className="mb-3"
                action={
                  state.upgrade ? (
                    <Link href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
                      See full access
                    </Link>
                  ) : undefined
                }
              >
                {state.message ?? "We couldn't send your message. Please try again."}
              </Alert>
            ) : null}

            {quota.allowed ? (
              <form action={formAction} className="grid gap-2.5">
                <label htmlFor="guide-message" className="sr-only">
                  Message the AI Guide
                </label>
                <textarea
                  ref={textareaRef}
                  id="guide-message"
                  name="content"
                  rows={3}
                  maxLength={2000}
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={pending}
                  placeholder="Ask about your goals, plan your week, or think a decision through…"
                  className="min-h-[88px] w-full resize-y rounded-xl border border-line-strong bg-paper px-3.5 py-2.5 text-[15px] leading-6 text-ink placeholder:text-muted/70 transition-colors focus:border-ink disabled:cursor-not-allowed disabled:bg-sand disabled:text-muted"
                  aria-describedby="guide-composer-hint"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p id="guide-composer-hint" className="text-[12px] leading-5 text-muted">
                    Enter sends · Shift + Enter adds a new line · {content.length}/2000
                  </p>
                  <button
                    type="submit"
                    disabled={pending || content.trim().length === 0}
                    aria-busy={pending}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-ink bg-ink px-4 text-sm font-bold leading-none text-white transition-colors hover:bg-ink-soft disabled:pointer-events-none disabled:opacity-55"
                  >
                    {pending ? (
                      <>
                        <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                        Thinking…
                      </>
                    ) : (
                      <>
                        <Send aria-hidden className="h-4 w-4" />
                        Send
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid gap-3">
                <Alert
                  tone="info"
                  action={
                    quota.upgrade ? (
                      <Link href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
                        See full access
                      </Link>
                    ) : undefined
                  }
                >
                  {quota.message ??
                    "The AI Guide isn't included in your current plan. Unlock full access for the 2027 edition to chat with it."}
                </Alert>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line-strong bg-sand/50 px-4 py-3">
                  <p className="text-[13px] leading-5 text-muted">
                    Your goals, planner, reviews and AI plans still work as before on the free plan.
                  </p>
                  <Link
                    href="/upgrade"
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-gold-strong bg-gold px-3 text-[13px] font-bold text-ink transition-colors hover:bg-gold-strong"
                  >
                    Unlock AI Guide
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        <p className="flex items-start gap-2 rounded-xl border border-line bg-sand/60 px-4 py-3 text-[12.5px] leading-5 text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
          <span>
            The Guide only sees the planner information saved to your account — never other people&apos;s data, and never
            anything you haven&apos;t saved here. Replies are suggestions, not facts or professional advice. You stay in
            charge of every decision.
          </span>
        </p>
      </div>

      {/* Side panel */}
      <aside className="grid gap-4">
        <section aria-labelledby="guide-knows-heading" className="rounded-card border border-line bg-paper p-5">
          <h2 id="guide-knows-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gold-soft text-ink">
              <Sparkles aria-hidden className="h-4 w-4" />
            </span>
            What the Guide uses
          </h2>
          <p className="mt-2 text-[13px] leading-5 text-muted">
            Only your own saved context. If it isn&apos;t in your planner, the Guide won&apos;t pretend to know it — it may
            ask you instead.
          </p>
          <ul className="mt-3.5 grid gap-2">
            {KNOWS.map((item) => (
              <li key={item} className="flex items-start gap-2 text-[13.5px] leading-6 text-ink-soft">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-strong" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="guide-suggestions-heading" className="rounded-card border border-line bg-ink p-5 text-white">
          <h2 id="guide-suggestions-heading" className="font-heading text-base font-bold text-white">
            Suggestions, not facts
          </h2>
          <div className="mt-2.5 grid gap-2.5 text-[13px] leading-6 text-white/75">
            <p>
              <strong className="font-bold text-gold">What it is:</strong> a thinking partner that reflects your saved
              goals, tasks and reviews back to you and suggests options.
            </p>
            <p>
              <strong className="font-bold text-gold">What it isn&apos;t:</strong> a doctor, therapist, lawyer, financial
              adviser or other professional. For health, legal, money or safety decisions, speak to a qualified person.
            </p>
            <p>
              <strong className="font-bold text-gold">You decide:</strong> anything the Guide suggests is a proposal. Check
              it against what you know, then keep, change or ignore it.
            </p>
          </div>
        </section>

        <div className="rounded-card border border-line bg-sand/70 p-4 text-[12.5px] leading-5 text-muted">
          <p>
            Stuck on a specific goal?{" "}
            <Link href="/goals" className="font-bold text-ink underline underline-offset-2">
              Open a goal
            </Link>{" "}
            to edit its plan or log progress — the Guide picks those changes up next time you ask.
          </p>
        </div>
      </aside>
    </div>
  );
}
