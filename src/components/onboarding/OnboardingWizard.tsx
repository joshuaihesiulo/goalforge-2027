"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Loader2, SkipForward } from "lucide-react";
import clsx from "clsx";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { EXPERIENCE_LEVELS, OBSTACLES, WEEKLY_TIME_OPTIONS } from "@/lib/domain/categories";
import { IDLE_FORM_STATE, type FormState } from "@/lib/forms";
import { saveOnboardingAction } from "@/server/actions/onboarding";

const AREA_OPTIONS = [
  { value: "personal", label: "Personal growth", hint: "Habits, confidence, life admin" },
  { value: "career", label: "Career", hint: "Promotion, new role, visibility" },
  { value: "education", label: "Education & skills", hint: "Courses, exams, certifications" },
  { value: "business", label: "Business", hint: "Sales, clients, systems" },
  { value: "financial", label: "Money & savings", hint: "Savings, debt, budgeting" },
  { value: "creative", label: "Creative work & content", hint: "Writing, art, publishing" },
  { value: "health", label: "Health & wellbeing", hint: "Movement, sleep, energy" },
  { value: "relationships", label: "Relationships & community", hint: "Family, friends, networks" },
  { value: "spiritual", label: "Faith & purpose", hint: "Reflection, service, meaning" },
  { value: "other", label: "Other", hint: "Name an area in your own words" },
] as const;

export interface OnboardingInitial {
  areas: string[];
  ambitions: string;
  motivation: string;
  experience_level: string;
  weekly_minutes: string;
  resources: string;
  obstacles: string[];
  obstacle_other: string;
}

type Answers = OnboardingInitial;

const STEPS = [
  { id: "areas", title: "Where do you want to grow?", intro: "Pick the areas that matter for your 2027. This simply helps the planner talk about your goals in your own terms — you can skip it." },
  { id: "ambitions", title: "What would make 2027 feel worthwhile?", intro: "Big or small — write freely. A sentence or two is plenty; you can always change it later." },
  { id: "experience", title: "How do you like to plan?", intro: "This helps us suggest a starting point and right-size your plans. Skip anything that doesn't fit." },
  { id: "resources", title: "What are you working with?", intro: "Tools, people, time, budget — anything you already have that could help. Optional." },
  { id: "obstacles", title: "What usually gets in the way?", intro: "Naming obstacles up front makes plans more realistic. Optional — choose any that apply." },
  { id: "finish", title: "You're ready to plan.", intro: "Your answers are saved. You can change them any time from Settings → Planning profile." },
] as const;

function buildFormData(answers: Answers, complete: boolean): FormData {
  const fd = new FormData();
  for (const area of answers.areas) fd.append("areas", area);
  fd.set("ambitions", answers.ambitions);
  fd.set("motivation", answers.motivation);
  fd.set("experience_level", answers.experience_level);
  fd.set("weekly_minutes", answers.weekly_minutes);
  fd.set("resources", answers.resources);
  for (const obstacle of answers.obstacles) fd.append("obstacles", obstacle);
  fd.set("obstacle_other", answers.obstacle_other);
  fd.set("complete", complete ? "true" : "false");
  return fd;
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function OnboardingWizard({
  initial,
  nextPath,
  editMode = false,
}: {
  initial: OnboardingInitial;
  nextPath?: string;
  editMode?: boolean;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(initial);
  const [step, setStep] = useState(0);
  const [pending, setPending] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const lastSavedJson = useRef(JSON.stringify(initial));
  const saveSeq = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const persist = useCallback(async (current: Answers, complete: boolean): Promise<FormState> => {
    const seq = ++saveSeq.current;
    setSaveState("saving");
    setErrorMessage(null);
    let result: FormState;
    try {
      result = await saveOnboardingAction(IDLE_FORM_STATE, buildFormData(current, complete));
    } catch {
      result = { status: "error", message: "Your answers couldn't be saved just now. Check your connection and try again." };
    }
    if (!mounted.current || seq !== saveSeq.current) return result;
    if (result.status === "error") {
      setSaveState("error");
      setErrorMessage(result.message ?? "Your answers couldn't be saved. Please try again.");
      setFieldErrors(result.fieldErrors ?? {});
      return result;
    }
    lastSavedJson.current = JSON.stringify(current);
    setSavedAt(result.savedAt ?? new Date().toISOString());
    setSaveState("saved");
    setFieldErrors({});
    return result;
  }, []);

  // Debounced autosave whenever answers change and differ from the last save.
  useEffect(() => {
    const json = JSON.stringify(answers);
    if (json === lastSavedJson.current) return;
    const timer = setTimeout(() => {
      void persist(answers, false);
    }, 1500);
    return () => clearTimeout(timer);
  }, [answers, persist]);

  function update<K extends keyof Answers>(key: K, value: Answers[K]) {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  }

  function goTo(index: number) {
    setStep(Math.max(0, Math.min(STEPS.length - 1, index)));
    setErrorMessage(null);
    requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  async function handleContinue() {
    if (pending) return;
    setPending(true);
    // Only write when something changed (avoids noisy saves on untouched optional steps).
    const json = JSON.stringify(answers);
    if (json !== lastSavedJson.current || saveState === "error") {
      const result = await persist(answers, false);
      if (result.status === "error") {
        setPending(false);
        return;
      }
    }
    setPending(false);
    goTo(step + 1);
  }

  async function handleFinish(skip = false) {
    if (pending) return;
    setPending(true);
    const result = await persist(answers, true);
    setPending(false);
    if (result.status === "error") return;
    const target = skip ? "/home" : nextPath || result.redirectTo || "/home";
    router.push(target);
    router.refresh();
  }

  const isReview = step === STEPS.length - 1;
  const current = STEPS[step]!;
  const progress = Math.round(((step + 1) / STEPS.length) * 100);

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10">
      {/* Step rail */}
      <nav aria-label="Onboarding steps" className="lg:pt-1">
        <ol className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
          {STEPS.map((item, index) => {
            const state = index < step ? "done" : index === step ? "current" : "upcoming";
            return (
              <li key={item.id} className="shrink-0 lg:shrink">
                <button
                  type="button"
                  onClick={() => (index <= step ? goTo(index) : undefined)}
                  disabled={index > step}
                  aria-current={state === "current" ? "step" : undefined}
                  className={clsx(
                    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-bold transition-colors",
                    state === "current" && "bg-ink text-white",
                    state === "done" && "text-ink hover:bg-sand-deep",
                    state === "upcoming" && "text-muted/70",
                  )}
                >
                  <span
                    className={clsx(
                      "grid h-6 w-6 shrink-0 place-items-center rounded-md border text-[11px] font-extrabold",
                      state === "current" && "border-gold bg-gold text-ink",
                      state === "done" && "border-ink bg-ink text-gold",
                      state === "upcoming" && "border-line-strong bg-paper text-muted",
                    )}
                  >
                    {state === "done" ? <Check aria-hidden className="h-3.5 w-3.5" /> : index + 1}
                  </span>
                  <span className="whitespace-nowrap">{item.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="mt-4 hidden lg:block">
          <div className="flex items-center justify-between text-xs font-bold text-muted">
            <span>
              Step {step + 1} of {STEPS.length}
            </span>
            <span>{progress}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand-deep">
            <div className="h-full rounded-full bg-gold transition-[width] duration-300" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </nav>

      {/* Step card */}
      <section className="rounded-card border border-line bg-paper p-5 sm:p-8" aria-labelledby="onboarding-step-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow text-muted">
            Step {step + 1} of {STEPS.length}
            <span className="lg:hidden"> · {progress}%</span>
          </p>
          <p aria-live="polite" className="flex items-center gap-1.5 text-xs font-bold text-muted">
            {saveState === "saving" ? (
              <>
                <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> Saving…
              </>
            ) : saveState === "saved" ? (
              <>
                <Check aria-hidden className="h-3.5 w-3.5 text-success" /> Saved{savedAt ? ` at ${formatClock(savedAt)}` : ""}
              </>
            ) : saveState === "error" ? (
              <>
                <CircleAlert aria-hidden className="h-3.5 w-3.5 text-danger" /> Not saved
              </>
            ) : (
              "Autosave is on"
            )}
          </p>
        </div>

        <h1
          id="onboarding-step-title"
          ref={headingRef}
          tabIndex={-1}
          className="mt-4 font-heading text-2xl font-extrabold leading-tight tracking-tight text-ink outline-none sm:text-[28px]"
        >
          {!editMode && step === 0 ? "Welcome to GOAL-FORCE." : current.title}
        </h1>
        <p className="mt-2 max-w-xl text-[15px] leading-7 text-muted text-wrap-pretty">{current.intro}</p>

        {errorMessage ? (
          <Alert
            tone="error"
            className="mt-5"
            action={
              <Button variant="outline" size="sm" onClick={() => void persist(answers, false)}>
                Try again
              </Button>
            }
          >
            {errorMessage}
          </Alert>
        ) : null}

        <div className="mt-6">
          {/* Step 1: areas */}
          {current.id === "areas" ? (
            <fieldset>
              <legend className="sr-only">Focus areas</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {AREA_OPTIONS.map((area) => {
                  const checked =
                    area.value === "other"
                      ? answers.areas.some((value) => value === "other" || value.startsWith("other:"))
                      : answers.areas.includes(area.value);
                  return (
                    <label
                      key={area.value}
                      className={clsx(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
                        checked ? "border-ink bg-gold-soft/60" : "border-line bg-paper hover:border-line-strong hover:bg-sand/60",
                      )}
                    >
                      <input
                        type="checkbox"
                        name="areas"
                        value={area.value}
                        checked={checked}
                        onChange={() =>
                          update(
                            "areas",
                            area.value === "other"
                              ? checked
                                ? answers.areas.filter((value) => value !== "other" && !value.startsWith("other:"))
                                : [...answers.areas, "other"]
                              : toggle(answers.areas, area.value),
                          )
                        }
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-ink)]"
                      />
                      <span>
                        <span className="block text-[15px] font-bold text-ink">{area.label}</span>
                        <span className="block text-[13px] text-muted">{area.hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {answers.areas.some((value) => value === "other" || value.startsWith("other:")) ? (
                <div className="mt-3">
                  <Field label="Name your own area" htmlFor="onboarding-area-other">
                    <Input
                      id="onboarding-area-other"
                      value={answers.areas.find((value) => value.startsWith("other:"))?.slice(6) ?? ""}
                      maxLength={60}
                      placeholder="e.g. Language learning, volunteering, travel"
                      onChange={(event) => {
                        const text = event.target.value.slice(0, 60);
                        update(
                          "areas",
                          [...answers.areas.filter((value) => value !== "other" && !value.startsWith("other:")), `other:${text}`],
                        );
                      }}
                    />
                  </Field>
                </div>
              ) : null}
              {fieldErrors.areas ? (
                <p role="alert" className="mt-2 text-[13px] font-bold text-danger">
                  {fieldErrors.areas}
                </p>
              ) : null}
            </fieldset>
          ) : null}

          {/* Step 2: ambitions & motivation */}
          {current.id === "ambitions" ? (
            <div className="grid gap-5">
              <Field label="What would you like to achieve?" htmlFor="ambitions" optional hint="For example: save for a house, get promoted, run a 10k, grow my business." error={fieldErrors.ambitions}>
                <Textarea
                  id="ambitions"
                  name="ambitions"
                  rows={4}
                  maxLength={1000}
                  value={answers.ambitions}
                  onChange={(event) => update("ambitions", event.target.value)}
                  placeholder="Write a few lines about what a good year would look like…"
                  aria-invalid={fieldErrors.ambitions ? true : undefined}
                />
              </Field>
              <Field label="Why does this matter to you right now?" htmlFor="motivation" optional error={fieldErrors.motivation}>
                <Textarea
                  id="motivation"
                  name="motivation"
                  rows={3}
                  maxLength={600}
                  value={answers.motivation}
                  onChange={(event) => update("motivation", event.target.value)}
                  placeholder="What is driving you?"
                  aria-invalid={fieldErrors.motivation ? true : undefined}
                />
              </Field>
            </div>
          ) : null}

          {/* Step 3: experience & time */}
          {current.id === "experience" ? (
            <div className="grid gap-6">
              <fieldset>
                <legend className="text-sm font-bold text-ink">
                  Where are you with goal planning? <span className="ml-1 text-xs font-normal text-muted">Optional</span>
                </legend>
                <div className="mt-2 grid gap-2.5">
                  {EXPERIENCE_LEVELS.map((level) => {
                    const checked = answers.experience_level === level.value;
                    return (
                      <label
                        key={level.value}
                        className={clsx(
                          "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
                          checked ? "border-ink bg-gold-soft/60" : "border-line bg-paper hover:border-line-strong hover:bg-sand/60",
                        )}
                      >
                        <input
                          type="radio"
                          name="experience_level"
                          value={level.value}
                          checked={checked}
                          onChange={() => update("experience_level", level.value)}
                          className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-ink)]"
                        />
                        <span>
                          <span className="block text-[15px] font-bold text-ink">{level.label}</span>
                          <span className="block text-[13px] leading-5 text-muted">{level.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {answers.experience_level ? (
                  <button
                    type="button"
                    onClick={() => update("experience_level", "")}
                    className="mt-2 rounded text-[13px] font-bold text-muted underline underline-offset-2 hover:text-ink"
                  >
                    Clear selection
                  </button>
                ) : null}
              </fieldset>

              <fieldset>
                <legend className="text-sm font-bold text-ink">
                  How much time can you realistically give to your goals each week?{" "}
                  <span className="ml-1 text-xs font-normal text-muted">Optional</span>
                </legend>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  {WEEKLY_TIME_OPTIONS.map((option) => {
                    const checked = answers.weekly_minutes === String(option.value);
                    return (
                      <label
                        key={option.value}
                        className={clsx(
                          "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
                          checked ? "border-ink bg-gold-soft/60" : "border-line bg-paper hover:border-line-strong hover:bg-sand/60",
                        )}
                      >
                        <input
                          type="radio"
                          name="weekly_minutes"
                          value={option.value}
                          checked={checked}
                          onChange={() => update("weekly_minutes", String(option.value))}
                          className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-ink)]"
                        />
                        <span>
                          <span className="block text-[15px] font-bold text-ink">{option.label}</span>
                          <span className="block text-[13px] leading-5 text-muted">{option.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {answers.weekly_minutes ? (
                  <button
                    type="button"
                    onClick={() => update("weekly_minutes", "")}
                    className="mt-2 rounded text-[13px] font-bold text-muted underline underline-offset-2 hover:text-ink"
                  >
                    Clear selection
                  </button>
                ) : null}
                {fieldErrors.weekly_minutes ? (
                  <p role="alert" className="mt-2 text-[13px] font-bold text-danger">
                    {fieldErrors.weekly_minutes}
                  </p>
                ) : null}
              </fieldset>
            </div>
          ) : null}

          {/* Step 4: resources */}
          {current.id === "resources" ? (
            <Field
              label="What tools, people or support do you already have?"
              htmlFor="resources"
              optional
              hint="Examples: a laptop, a savings account, a mentor, a study group, a car, 30 minutes on the bus."
              error={fieldErrors.resources}
            >
              <Textarea
                id="resources"
                name="resources"
                rows={5}
                maxLength={600}
                value={answers.resources}
                onChange={(event) => update("resources", event.target.value)}
                placeholder="List anything that could make your goals easier…"
                aria-invalid={fieldErrors.resources ? true : undefined}
              />
            </Field>
          ) : null}

          {/* Step 5: obstacles */}
          {current.id === "obstacles" ? (
            <fieldset>
              <legend className="sr-only">Common obstacles</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {OBSTACLES.map((obstacle) => {
                  const checked = answers.obstacles.includes(obstacle.value);
                  return (
                    <label
                      key={obstacle.value}
                      className={clsx(
                        "flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors",
                        checked ? "border-ink bg-gold-soft/60" : "border-line bg-paper hover:border-line-strong hover:bg-sand/60",
                      )}
                    >
                      <input
                        type="checkbox"
                        name="obstacles"
                        value={obstacle.value}
                        checked={checked}
                        onChange={() => update("obstacles", toggle(answers.obstacles, obstacle.value))}
                        className="h-4 w-4 shrink-0 accent-[var(--color-ink)]"
                      />
                      <span className="text-[15px] font-bold text-ink">{obstacle.label}</span>
                    </label>
                  );
                })}
              </div>
              {answers.obstacles.includes("other") ? (
                <Field label="Tell us a little more" htmlFor="obstacle_other" optional className="mt-4" error={fieldErrors.obstacle_other}>
                  <Input
                    id="obstacle_other"
                    name="obstacle_other"
                    maxLength={200}
                    value={answers.obstacle_other}
                    onChange={(event) => update("obstacle_other", event.target.value)}
                    placeholder="e.g. Frequent power cuts"
                  />
                </Field>
              ) : null}
              {fieldErrors.obstacles ? (
                <p role="alert" className="mt-2 text-[13px] font-bold text-danger">
                  {fieldErrors.obstacles}
                </p>
              ) : null}
            </fieldset>
          ) : null}

          {/* Step 6: finish */}
          {current.id === "finish" ? (
            <div className="grid gap-4">
              <div className="rounded-xl border border-line bg-sand/60 p-4 sm:p-5">
                <p className="font-heading text-[15px] font-bold text-ink">Your planning profile</p>
                <dl className="mt-3 grid gap-2 text-sm">
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                    <dt className="shrink-0 font-bold text-ink sm:w-36">Focus areas</dt>
                    <dd className="text-ink-soft">
                      {answers.areas.length
                        ? answers.areas
                            .map((value) =>
                              value.startsWith("other:")
                                ? value.slice(6).trim() || "Other"
                                : AREA_OPTIONS.find((a) => a.value === value)?.label ?? value,
                            )
                            .join(", ")
                        : "Not set — that's fine"}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                    <dt className="shrink-0 font-bold text-ink sm:w-36">Weekly time</dt>
                    <dd className="text-ink-soft">
                      {WEEKLY_TIME_OPTIONS.find((o) => String(o.value) === answers.weekly_minutes)?.label ??
                        "Not set — we'll assume about 2–4 hours a week"}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                    <dt className="shrink-0 font-bold text-ink sm:w-36">Experience</dt>
                    <dd className="text-ink-soft">
                      {EXPERIENCE_LEVELS.find((e) => e.value === answers.experience_level)?.label ?? "Not set"}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                    <dt className="shrink-0 font-bold text-ink sm:w-36">Obstacles</dt>
                    <dd className="text-ink-soft">
                      {answers.obstacles.length
                        ? answers.obstacles.map((value) => OBSTACLES.find((o) => o.value === value)?.label ?? value).join(", ")
                        : "None selected"}
                    </dd>
                  </div>
                </dl>
                <p className="mt-4 text-[13px] text-muted">
                  You can edit these answers later in Settings. Nothing here is shared with other users.
                </p>
              </div>

              <Alert tone="info" title="What happens next">
                You&apos;ll land on your home page. From there, create your first goal — type it in yourself or
                describe a rough idea and let the goal clarifier help.
              </Alert>
            </div>
          ) : null}
        </div>

        {/* Footer actions */}
        <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => goTo(step - 1)} disabled={pending}>
                <ArrowLeft aria-hidden className="h-4 w-4" />
                Back
              </Button>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {!isReview && !editMode ? (
              <Button variant="ghost" onClick={() => void handleFinish(true)} disabled={pending} title="Skip the remaining questions and go to your planner">
                <SkipForward aria-hidden className="h-4 w-4" />
                Skip for now
              </Button>
            ) : null}

            {isReview ? (
              <Button size="lg" onClick={() => void handleFinish(false)} disabled={pending} aria-busy={pending}>
                {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
                {pending ? "Setting things up…" : editMode ? "Save and return to settings" : "Go to my planner"}
                {!pending ? <ArrowRight aria-hidden className="h-4 w-4" /> : null}
              </Button>
            ) : (
              <Button size="lg" onClick={() => void handleContinue()} disabled={pending} aria-busy={pending}>
                {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
                {pending ? "Saving…" : "Continue"}
                {!pending ? <ArrowRight aria-hidden className="h-4 w-4" /> : null}
              </Button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
