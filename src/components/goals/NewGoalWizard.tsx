"use client";

import { useActionState, useState } from "react";
import {
  ArrowRight,
  Check,
  CircleHelp,
  ClipboardList,
  Info,
  LayoutTemplate,
  PencilLine,
  Sparkles,
  Wand2,
} from "lucide-react";
import clsx from "clsx";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { categoryLabel, EXPERIENCE_LEVELS, OBSTACLES, WEEKLY_TIME_OPTIONS } from "@/lib/domain/categories";
import { addDays } from "@/lib/domain/dates";
import { GOAL_TEMPLATES, type GoalTemplate } from "@/lib/domain/templates";
import { IDLE_FORM_STATE } from "@/lib/forms";
import { clarifyGoalAction } from "@/server/actions/plan";
import type { GoalPrefill } from "@/lib/domain/goal-prefill";
import { GoalForm } from "./GoalForm";

type Mode = "choose" | "clarify" | "template" | "form";

export interface WizardContext {
  areas: string[];
  weeklyMinutes: number | null;
  experienceLevel: string | null;
  obstacles: string[];
}

function templateToPrefill(template: GoalTemplate, today: string): GoalPrefill {
  const p = template.prefills;
  return {
    title: p.title,
    category: template.category,
    description: p.description,
    target_outcome: p.targetOutcome,
    success_definition: p.successDefinition,
    target_date: addDays(today, p.horizonDays),
    priority: p.priority,
    progress_mode: p.progressMode,
    manual_start: p.manualStart !== undefined ? String(p.manualStart) : "0",
    manual_current: p.manualCurrent !== undefined ? String(p.manualCurrent) : "0",
    manual_target: p.manualTarget !== undefined && p.manualTarget !== null ? String(p.manualTarget) : "",
    manual_unit: p.manualUnit ?? "",
  };
}

const MODE_CARDS: {
  mode: Mode;
  icon: typeof Sparkles;
  title: string;
  body: string;
  cta: string;
}[] = [
  {
    mode: "clarify",
    icon: Sparkles,
    title: "Describe it — let the AI helper sharpen it",
    body: "Write a rough idea. The helper may ask up to two quick questions, then suggest a clearer title, outcome and success definition for you to review.",
    cta: "Start with an idea",
  },
  {
    mode: "template",
    icon: LayoutTemplate,
    title: "Start from a template",
    body: "Six ready-made starting points — savings, a new skill, sales, content, exams or wellbeing. You review and edit the plan before applying it.",
    cta: "Browse templates",
  },
  {
    mode: "form",
    icon: PencilLine,
    title: "Write it myself",
    body: "You already know the goal. Fill in the details at your own pace and add a plan now or later.",
    cta: "Open the goal form",
  },
];

export function NewGoalWizard({
  today,
  context,
  planNote,
}: {
  today: string;
  context: WizardContext;
  planNote?: string | null;
}) {
  const [mode, setMode] = useState<Mode>("choose");
  const [prefill, setPrefill] = useState<GoalPrefill>({});
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  // Clarifier form state
  const [clarifyState, clarifyFormAction] = useActionState(clarifyGoalAction, IDLE_FORM_STATE);
  const [idea, setIdea] = useState("");
  const [weeklyMinutes, setWeeklyMinutes] = useState(context.weeklyMinutes !== null ? String(context.weeklyMinutes) : "");
  const [experienceLevel, setExperienceLevel] = useState(context.experienceLevel ?? "");
  const [obstacles, setObstacles] = useState<string[]>(context.obstacles);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const clarification = clarifyState.clarify;
  const questions = clarification?.type === "questions" ? clarification.questions : [];
  const suggestion = clarification?.type === "suggestion" ? clarification.suggestion : null;
  const answersJson = JSON.stringify(
    questions
      .map((question) => ({ question, answer: (answers[question] ?? "").trim() }))
      .filter((item) => item.answer.length > 0),
  );

  function openForm(next: { prefill: GoalPrefill; templateId?: string | null; notice: string | null }) {
    setPrefill(next.prefill);
    setTemplateId(next.templateId ?? null);
    setFormNotice(next.notice);
    setFormKey((key) => key + 1);
    setMode("form");
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  function useSuggestion() {
    if (!suggestion) return;
    openForm({
      prefill: {
        title: suggestion.title,
        target_outcome: suggestion.targetOutcome,
        success_definition: suggestion.successDefinition,
        description: idea.trim(),
      },
      templateId: null,
      notice:
        "AI suggestion loaded. It's a starting point, not a fact — review every field and edit anything that doesn't fit before saving.",
    });
  }

  function toggleObstacle(value: string) {
    setObstacles((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  }

  return (
    <div className="grid gap-5">
      {mode !== "choose" ? (
        <div>
          <Button variant="ghost" size="sm" onClick={() => setMode("choose")} className="-ml-2">
            ← Choose another way
          </Button>
        </div>
      ) : null}

      {mode === "choose" ? (
        <div className="grid gap-5">
          <Alert tone="info" title="No wrong way to start">
            Most people get the clearest goal by describing it in plain words first. However you start, you stay in control of
            every word that gets saved.
          </Alert>
          <div className="grid gap-4">
            {MODE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.mode}
                  className="notch-tr flex flex-col gap-4 rounded-card border border-line bg-paper p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                  <div className="flex items-start gap-4">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold-soft text-ink">
                      <Icon aria-hidden className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="font-heading text-lg font-bold leading-snug text-ink">{card.title}</h2>
                      <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{card.body}</p>
                    </div>
                  </div>
                  <Button
                    variant={card.mode === "clarify" ? "primary" : "outline"}
                    onClick={() => {
                      if (card.mode === "form") openForm({ prefill: {}, templateId: null, notice: null });
                      else setMode(card.mode);
                    }}
                    className="shrink-0 self-start sm:self-center"
                  >
                    {card.cta}
                    <ArrowRight aria-hidden className="h-4 w-4" />
                  </Button>
                </article>
              );
            })}
          </div>
        </div>
      ) : null}

      {mode === "clarify" ? (
        <div className="grid gap-5">
          <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-ink">
                <Wand2 aria-hidden className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-heading text-lg font-bold text-ink">Describe your goal in your own words</h2>
                <p className="mt-1 text-sm leading-6 text-muted">
                  Rough is fine. The helper will either ask up to two short questions or suggest a clearer goal. Nothing is saved
                  until you create the goal.
                </p>
              </div>
            </div>

            <form action={clarifyFormAction} className="mt-5 grid gap-5" noValidate>
              {context.areas.map((area) => (
                <input key={area} type="hidden" name="areas" value={area} />
              ))}
              <input type="hidden" name="answers" value={answersJson} />

              {clarifyState.status === "error" && clarifyState.message ? (
                <Alert
                  tone="error"
                  action={
                    clarifyState.upgrade ? (
                      <a href="/upgrade" className="text-[13px] font-bold text-ink underline underline-offset-2">
                        See full access
                      </a>
                    ) : undefined
                  }
                >
                  {clarifyState.message}
                </Alert>
              ) : null}

              <Field
                label="Your idea"
                htmlFor="idea"
                error={clarifyState.fieldErrors?.idea}
                hint="For example: “I want to get better with money this year” or “I want to start posting my work online”."
              >
                <Textarea
                  id="idea"
                  name="idea"
                  rows={4}
                  maxLength={500}
                  value={idea}
                  onChange={(event) => setIdea(event.target.value)}
                  placeholder="What do you want to achieve, and by when if you have a date in mind?"
                  aria-invalid={clarifyState.fieldErrors?.idea ? true : undefined}
                />
              </Field>

              {questions.length > 0 ? (
                <div className="grid gap-4 rounded-xl border border-gold-strong/40 bg-gold-soft/40 p-4 sm:p-5">
                  <div className="flex items-start gap-2.5">
                    <CircleHelp aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
                    <div>
                      <p className="text-sm font-bold text-ink">A couple of quick questions to sharpen your goal</p>
                      <p className="text-[13px] leading-5 text-muted">Answer as much as you like, then ask for a suggestion again.</p>
                    </div>
                  </div>
                  {questions.map((question, index) => (
                    <Field key={question} label={`Question ${index + 1}`} htmlFor={`answer-${index}`}>
                      <p className="text-sm font-bold leading-6 text-ink">{question}</p>
                      <Input
                        id={`answer-${index}`}
                        value={answers[question] ?? ""}
                        maxLength={500}
                        onChange={(event) => setAnswers((prev) => ({ ...prev, [question]: event.target.value }))}
                        placeholder="Your answer (optional)"
                        className="mt-1"
                      />
                    </Field>
                  ))}
                </div>
              ) : null}

              <details className="rounded-xl border border-line bg-sand/50 p-4">
                <summary className="text-sm font-bold text-ink">Add context (optional)</summary>
                {context.areas.length > 0 ? (
                  <p className="mt-2 text-[13px] leading-5 text-muted">
                    We&apos;ll use the {context.areas.length} focus area{context.areas.length === 1 ? "" : "s"} from your planning profile.
                  </p>
                ) : null}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Time you can give each week" htmlFor="clarify_weekly_minutes">
                    <Select
                      id="clarify_weekly_minutes"
                      name="weekly_minutes"
                      value={weeklyMinutes}
                      onChange={(event) => setWeeklyMinutes(event.target.value)}
                    >
                      <option value="">Not sure yet</option>
                      {WEEKLY_TIME_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Experience with planning" htmlFor="clarify_experience">
                    <Select
                      id="clarify_experience"
                      name="experience_level"
                      value={experienceLevel}
                      onChange={(event) => setExperienceLevel(event.target.value)}
                    >
                      <option value="">Not set</option>
                      {EXPERIENCE_LEVELS.map((level) => (
                        <option key={level.value} value={level.value}>
                          {level.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <fieldset className="mt-4">
                  <legend className="text-sm font-bold text-ink">What tends to get in the way?</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {OBSTACLES.map((obstacle) => (
                      <label
                        key={obstacle.value}
                        className={clsx(
                          "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-bold transition-colors",
                          obstacles.includes(obstacle.value)
                            ? "border-ink bg-ink text-white"
                            : "border-line-strong bg-paper text-ink-soft hover:border-ink",
                        )}
                      >
                        <input
                          type="checkbox"
                          name="obstacles"
                          value={obstacle.value}
                          checked={obstacles.includes(obstacle.value)}
                          onChange={() => toggleObstacle(obstacle.value)}
                          className="sr-only"
                        />
                        {obstacles.includes(obstacle.value) ? <Check aria-hidden className="h-3.5 w-3.5 text-gold" /> : null}
                        {obstacle.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </details>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-1.5 text-[12.5px] leading-5 text-muted sm:max-w-sm">
                  <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  AI suggestions are ideas, not professional advice. You review everything before it&apos;s saved.
                </p>
                <SubmitButton
                  pendingLabel="Thinking…"
                  icon={<Sparkles aria-hidden className="h-4 w-4" />}
                  disabled={idea.trim().length < 8}
                >
                  {questions.length > 0 ? "Suggest my goal" : "Sharpen my goal"}
                </SubmitButton>
              </div>
            </form>
          </section>

          {suggestion ? (
            <section className="rounded-card border-2 border-ink bg-paper p-5 sm:p-6" aria-live="polite">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold" icon={<Sparkles aria-hidden className="h-3 w-3" />}>
                  AI suggestion
                </Badge>
                <span className="text-[13px] text-muted">Review and edit — you decide what gets saved.</span>
              </div>
              <dl className="mt-4 grid gap-3">
                <div>
                  <dt className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Suggested title</dt>
                  <dd className="mt-0.5 font-heading text-lg font-bold text-ink">{suggestion.title}</dd>
                </div>
                <div>
                  <dt className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Target outcome</dt>
                  <dd className="mt-0.5 text-sm leading-6 text-ink-soft">{suggestion.targetOutcome}</dd>
                </div>
                <div>
                  <dt className="text-xs font-bold uppercase tracking-[0.08em] text-muted">How you&apos;ll know</dt>
                  <dd className="mt-0.5 text-sm leading-6 text-ink-soft">{suggestion.successDefinition}</dd>
                </div>
                {suggestion.assumptions.length > 0 ? (
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Assumptions to check</dt>
                    <dd className="mt-1">
                      <ul className="grid gap-1 text-sm leading-6 text-ink-soft">
                        {suggestion.assumptions.map((item) => (
                          <li key={item} className="flex gap-2">
                            <span aria-hidden className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-gold-strong" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                ) : null}
              </dl>
              <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[13px] text-muted">Next you&apos;ll add a category, date and priority.</p>
                <Button onClick={useSuggestion}>
                  Use this goal
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Button>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {mode === "template" ? (
        <div className="grid gap-4">
          <Alert tone="info">
            Templates prefill the goal and create a plan draft. Nothing is added to your planner until you review and apply the
            draft.
          </Alert>
          <div className="grid gap-4 md:grid-cols-2">
            {GOAL_TEMPLATES.map((template) => {
              const taskCount = template.milestones.reduce((sum, m) => sum + m.tasks.length, 0);
              return (
                <article key={template.id} className="flex flex-col rounded-card border border-line bg-paper p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{categoryLabel(template.category)}</Badge>
                    <Badge tone="outline">{template.prefills.horizonDays} days</Badge>
                  </div>
                  <h2 className="mt-3 font-heading text-lg font-bold leading-snug text-ink">{template.name}</h2>
                  <p className="mt-1.5 flex-1 text-sm leading-6 text-muted">{template.tagline}</p>
                  <p className="mt-3 flex items-center gap-1.5 text-[13px] text-muted">
                    <ClipboardList aria-hidden className="h-4 w-4" />
                    {template.milestones.length} milestones · {taskCount} tasks
                  </p>
                  <Button
                    variant="outline"
                    className="mt-4 self-start"
                    onClick={() =>
                      openForm({
                        prefill: templateToPrefill(template, today),
                        templateId: template.id,
                        notice: `“${template.name}” is loaded. Adjust the title, target date and details to fit you, then create the goal to review its plan draft.`,
                      })
                    }
                  >
                    Use this template
                    <ArrowRight aria-hidden className="h-4 w-4" />
                  </Button>
                </article>
              );
            })}
          </div>
        </div>
      ) : null}

      {mode === "form" ? (
        <GoalForm
          key={formKey}
          mode="create"
          initial={prefill}
          templateId={templateId}
          notice={formNotice}
          planNote={planNote}
          onBack={() => setMode("choose")}
          backLabel="Choose another way"
        />
      ) : null}
    </div>
  );
}
