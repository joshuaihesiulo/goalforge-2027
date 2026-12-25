import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  Compass,
  PencilLine,
  Repeat,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserRoundCheck,
} from "lucide-react";
import { GoalforgeMark } from "@/components/brand/Logo";
import { MarketingHeader, SiteFooter } from "@/components/marketing/SiteChrome";
import { Alert } from "@/components/ui/Alert";
import { Badge, ProgressBar } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { formatMoneyMinor } from "@/lib/domain/access";
import { formatMinutes } from "@/lib/format";
import { getServerEnv } from "@/lib/env";
import { getCurrentUser } from "@/server/auth";
import { getAppSettings } from "@/server/services/access";

const STEPS = [
  {
    number: "01",
    title: "Clarify what matters",
    body: "Answer a few short questions, or describe a rough idea and let the AI helper sharpen it into a clear, measurable goal. Vague ambitions become specific outcomes you can plan for.",
  },
  {
    number: "02",
    title: "Get a practical plan",
    body: "Turn a goal into milestones, right-sized tasks, a weekly routine, likely obstacles and honest assumptions — shaped around the time you actually have.",
  },
  {
    number: "03",
    title: "Work your plan",
    body: "Open Today to see what needs attention now. Glance at the Week and Month to stay ahead. Tick off tasks, and let recurring ones come back when they should.",
  },
  {
    number: "04",
    title: "Review and adjust",
    body: "Weekly check-ins and monthly reviews show what moved. When life changes, edit the plan or regenerate it — your own edits are never silently overwritten.",
  },
];

const FEATURES = [
  {
    icon: UserRoundCheck,
    title: "Guided onboarding that saves as you go",
    body: "A few short steps about your focus areas, ambitions, available time and what usually gets in the way. Skip what you like and come back later — answers save automatically.",
  },
  {
    icon: Sparkles,
    title: "AI action plans you review first",
    body: "Generate milestones and tasks as a draft. Edit every title, date and priority, then apply it. Regenerating creates a fresh draft and keeps what you changed.",
  },
  {
    icon: CalendarDays,
    title: "Today, Week and Month in one place",
    body: "A clear list view first, with week and month views when you want the wider picture. Deadlines, milestones and priorities stay visible without clutter.",
  },
  {
    icon: Repeat,
    title: "Recurring tasks and simple statuses",
    body: "Set daily, weekly, weekday or monthly repeats. Completing a recurring task schedules the next one automatically. Not started, In progress, Paused, Completed.",
  },
  {
    icon: TrendingUp,
    title: "Progress that reflects real work",
    body: "Track each goal by completed milestones or by a value you update yourself — savings, pages, kilograms, sessions. Weekly and monthly reviews pull the numbers together.",
  },
  {
    icon: Bell,
    title: "Reminders on your terms",
    body: "Supportive in-app and email nudges for due tasks, weekly check-ins and monthly reviews. Turn each one on or off in settings.",
  },
];

const FAQS = [
  {
    q: "What can I do for free?",
    a: "The free tier lets you get the full feel of GOAL-FORCE: guided onboarding, a limited number of active goals, a first AI-generated plan you can edit, goal clarification, the Today/Week/Month planner, manual progress tracking and weekly check-ins.",
  },
  {
    q: "What does full access add?",
    a: "Full access unlocks unlimited active goals, far more AI plan generations and regenerations, the AI Guide assistant, AI review summaries and email reminders. It is a one-time purchase for the 2027 edition.",
  },
  {
    q: "Will AI overwrite the changes I make?",
    a: "No. Plans are created as drafts for you to review. Regenerating makes a new draft that only replaces untouched AI suggestions when you apply it — milestones and tasks you edited, added, started or completed are kept.",
  },
  {
    q: "Who can see my goals and notes?",
    a: "Only you. Every goal, task, note and check-in is scoped to your account with database row-level security. Administrators do not get access to private notes or check-ins by default.",
  },
  {
    q: "How is my payment verified?",
    a: "Payments are processed by Selar. A checkout redirect alone never unlocks access: full access is granted only after a signed payment notification is verified on our server, and refunds revoke it.",
  },
];

const SAMPLE_TODAY = [
  { title: "Open dedicated savings account", goal: "Save ₦500,000", done: true, minutes: 45 },
  { title: "Draft the first two posts", goal: "Publish consistently", done: false, minutes: 60 },
  { title: "Weekly study session", goal: "Pass the certification", done: false, minutes: 45 },
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const [user, settings, query] = await Promise.all([getCurrentUser(), getAppSettings(), searchParams]);
  const accountDeleted = query.deleted === "1";
  const signedIn = Boolean(user);
  const { limits, edition } = settings;
  const env = getServerEnv();
  const priceLabel =
    edition.priceMinor !== null
      ? (formatMoneyMinor(edition.priceMinor, edition.currency) ?? env.publicEditionPrice)
      : env.publicEditionPrice.trim() || null;

  const freeHighlights = [
    limits.free.maxActiveGoals === null ? "Unlimited active goals" : `Up to ${limits.free.maxActiveGoals} active goals`,
    limits.free.planGenerationsTotal === 1
      ? "1 AI plan generation"
      : limits.free.planGenerationsTotal === null
        ? "AI plan generation"
        : `${limits.free.planGenerationsTotal} AI plan generations`,
    `${limits.free.clarifyGoalDaily} goal clarifications a day`,
    "Today, Week and Month planner",
    "Milestones, tasks and recurring tasks",
    "Manual progress tracking",
    "Weekly check-ins and monthly reviews",
    "In-app notifications",
  ];

  const paidHighlights = [
    "Unlimited active goals",
    limits.paid.planGenerationsDaily === null ? "Unlimited plan generations" : `${limits.paid.planGenerationsDaily} plan generations a day`,
    limits.paid.planRegenerationsDaily === null ? "Unlimited plan regenerations" : `${limits.paid.planRegenerationsDaily} plan regenerations a day`,
    limits.paid.assistantMessagesDaily === null ? "Unlimited AI Guide messages" : `AI Guide: ${limits.paid.assistantMessagesDaily} messages a day`,
    limits.paid.reviewSummariesMonthly === null ? "Unlimited AI review summaries" : `${limits.paid.reviewSummariesMonthly} AI review summaries a month`,
    limits.paid.emailReminders ? "Email reminders for tasks and reviews" : "In-app reminders",
    "Everything in the free tier",
  ];

  return (
    <div className="min-h-dvh bg-sand">
      <MarketingHeader signedIn={signedIn} />

      <main id="main-content">
        {accountDeleted ? (
          <div className="mx-auto max-w-6xl px-5 pt-8 sm:px-8 sm:pt-10">
            <Alert tone="success" title="Your account and data have been deleted.">
              Everything in your GOAL-FORCE account — goals, plans, tasks, reviews and AI history — has been removed.
              You&apos;re welcome back any time; creating a new account starts fresh. If this wasn&apos;t you, contact{" "}
              <a href={`mailto:${env.supportEmail}`} className="font-bold text-ink underline underline-offset-2">
                {env.supportEmail}
              </a>{" "}
              right away.
            </Alert>
          </div>
        ) : null}

        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-10 lg:pb-24 lg:pt-20">
            <div>
              <p className="eyebrow flex items-center gap-2.5 text-ink-soft">
                <span aria-hidden className="h-0.5 w-7 bg-gold" />
                Your personal goal planner
              </p>
              <h1 className="mt-5 font-heading text-[44px] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink sm:text-6xl lg:text-[68px]">
                Plan. Organise.
                <br />
                <span className="mt-1 inline-block bg-gold px-2.5 pb-1 text-ink">Achieve.</span>
              </h1>
              <p className="mt-6 max-w-xl text-[17px] leading-7 text-ink-soft text-wrap-pretty">
                Set goals, build systems and track your progress. GOAL-FORCE turns important ambitions into clear,
                realistic next steps — without making planning feel like a second job.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href={signedIn ? "/home" : "/signup"} className={buttonClasses("primary", "lg")}>
                  {signedIn ? "Open your planner" : "Start planning free"}
                  <ArrowRight aria-hidden className="h-4.5 w-4.5" />
                </Link>
                <Link href="#how-it-works" className={buttonClasses("outline", "lg")}>
                  See how it works
                </Link>
              </div>
              <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Check aria-hidden className="h-4 w-4 text-ink" /> Free to start
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check aria-hidden className="h-4 w-4 text-ink" /> No card required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check aria-hidden className="h-4 w-4 text-ink" /> 2027 edition
                </span>
              </p>
            </div>

            {/* Product preview */}
            <div className="relative mx-auto w-full max-w-[540px] lg:max-w-none">
              <div
                aria-hidden
                className="absolute -right-3 -top-4 hidden h-28 w-28 hatch-gold opacity-70 sm:block"
              />
              <div className="relative rounded-card border border-line bg-paper p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="eyebrow text-muted">Your 2027 focus</p>
                    <p className="mt-1 font-heading text-lg font-extrabold text-ink">Top priorities</p>
                  </div>
                  <Badge tone="gold">Sample preview</Badge>
                </div>
                <ul className="mt-5 grid gap-4">
                  {[
                    { title: "Save ₦500,000", meta: "₦320,000 of ₦500,000", percent: 64, badge: "On track" },
                    { title: "Pass the certification", meta: "2 of 5 milestones done", percent: 40, badge: null },
                    { title: "Publish consistently", meta: "6 of 24 posts out", percent: 25, badge: null },
                  ].map((item) => (
                    <li key={item.title}>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-[15px] font-bold text-ink">{item.title}</p>
                        <span className="font-heading text-sm font-bold tabular-nums text-ink">{item.percent}%</span>
                      </div>
                      <ProgressBar value={item.percent} label={`${item.title} progress (sample)`} className="mt-2" size="sm" />
                      <p className="mt-1 text-xs text-muted">{item.meta}</p>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 rounded-xl border border-line bg-sand/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-heading text-sm font-bold text-ink">Today</p>
                    <span className="text-xs text-muted">3 tasks</span>
                  </div>
                  <ul className="mt-3 grid gap-2.5">
                    {SAMPLE_TODAY.map((task) => (
                      <li key={task.title} className="flex items-start gap-2.5">
                        <span
                          aria-hidden
                          className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border ${
                            task.done ? "border-ink bg-ink text-gold" : "border-line-strong bg-paper"
                          }`}
                        >
                          {task.done ? <Check className="h-3.5 w-3.5" /> : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className={`text-sm leading-5 ${task.done ? "text-muted line-through" : "font-bold text-ink"}`}>
                            {task.title}
                          </p>
                          <p className="text-xs text-muted">
                            {task.goal} · {formatMinutes(task.minutes)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="ml-5 mt-4 flex items-center gap-3.5 rounded-card border border-ink bg-ink p-4 text-white sm:ml-10 sm:p-5">
                <GoalforgeMark className="h-10 w-10 shrink-0 text-gold" />
                <div>
                  <p className="font-heading text-[15px] font-bold leading-snug text-white">
                    Your path may be irregular. Your progress can still be intentional.
                  </p>
                  <p className="mt-1 text-xs text-white/60">The GOAL-FORCE principle</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Promise strip */}
        <section aria-label="Product promise" className="border-y border-line bg-paper">
          <div className="mx-auto grid max-w-6xl gap-px sm:grid-cols-3">
            {[
              { step: "Set meaningful goals", copy: "Clear outcomes, not vague wishes." },
              { step: "Build a practical plan", copy: "Small steps that fit your real week." },
              { step: "Take action and track progress", copy: "See what to do next and how far you've come." },
            ].map((item, index) => (
              <div key={item.step} className="flex items-start gap-4 px-5 py-6 sm:px-8">
                <span className="font-heading text-2xl font-extrabold text-gold">0{index + 1}</span>
                <div>
                  <p className="font-heading text-base font-bold text-ink">{item.step}</p>
                  <p className="mt-0.5 text-sm text-muted">{item.copy}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-24">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
            <div className="max-w-2xl">
              <p className="eyebrow flex items-center gap-2 text-muted">
                <span aria-hidden className="h-0.5 w-5 bg-gold" />
                How it works
              </p>
              <h2 className="mt-3 font-heading text-3xl font-extrabold tracking-tight text-ink sm:text-[40px]">
                From intention to action in four clear steps.
              </h2>
              <p className="mt-4 text-[17px] leading-7 text-ink-soft text-wrap-pretty">
                GOAL-FORCE is a helpful guide, not a complicated project-management tool. Every screen answers one
                question: what is the next useful thing to do?
              </p>
            </div>
            <ol className="mt-10 grid gap-5 md:grid-cols-2">
              {STEPS.map((step) => (
                <li key={step.number} className="relative rounded-card border border-line bg-paper p-6 sm:p-7">
                  <div className="flex items-start gap-4">
                    <span className="font-heading text-[34px] font-extrabold leading-none tracking-tight text-gold">
                      {step.number}
                    </span>
                    <div>
                      <h3 className="font-heading text-xl font-bold text-ink">{step.title}</h3>
                      <p className="mt-2 text-[15px] leading-7 text-ink-soft text-wrap-pretty">{step.body}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-24 border-y border-line bg-paper">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="eyebrow flex items-center gap-2 text-muted">
                  <span aria-hidden className="h-0.5 w-5 bg-gold" />
                  What is inside
                </p>
                <h2 className="mt-3 font-heading text-3xl font-extrabold tracking-tight text-ink sm:text-[40px]">
                  Everything you need to follow through.
                </h2>
              </div>
              <p className="max-w-sm text-[15px] leading-6 text-muted">
                Simple before powerful. Plain language. One obvious next step on every screen.
              </p>
            </div>
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <li key={feature.title} className="rounded-card border border-line bg-sand/50 p-6">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-ink text-gold">
                      <Icon aria-hidden className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 font-heading text-lg font-bold leading-snug text-ink">{feature.title}</h3>
                    <p className="mt-2 text-[14.5px] leading-7 text-ink-soft text-wrap-pretty">{feature.body}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Trust & realistic planning */}
        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-stretch">
            <div className="flex flex-col justify-between rounded-card border border-ink bg-ink p-7 text-white sm:p-9">
              <div>
                <p className="eyebrow text-gold">Built for real life</p>
                <h2 className="mt-4 font-heading text-3xl font-extrabold leading-tight text-white sm:text-[36px]">
                  Progress is rarely a straight line.
                </h2>
                <p className="mt-4 text-[15.5px] leading-7 text-white/75 text-wrap-pretty">
                  The GOAL-FORCE mark is two offset, forward-moving strokes — a reminder that plans hit detours,
                  pauses and course corrections. When that happens, you adjust the plan and keep moving with
                  intention. You are never shamed for a missed task.
                </p>
              </div>
              <div className="mt-8 flex items-center gap-3 border-t border-white/15 pt-6">
                <GoalforgeMark className="h-9 w-9 text-gold" />
                <div>
                  <p className="font-heading text-sm font-bold text-white">GOAL-FORCE 2027</p>
                  <p className="text-xs text-white/60">Plan. Organise. Achieve.</p>
                </div>
              </div>
            </div>

            <div className="grid gap-4">
              {[
                {
                  icon: PencilLine,
                  title: "Your edits are protected",
                  body: "AI plans arrive as editable drafts. Regenerating builds a new draft and only replaces untouched AI suggestions — anything you edited, added, started or completed stays put. You confirm before anything changes.",
                },
                {
                  icon: ShieldCheck,
                  title: "Your private data stays private",
                  body: "Row-level security scopes every goal, task, note and check-in to your account. Administrators can manage access and limits without reading your notes or check-ins by default.",
                },
                {
                  icon: Compass,
                  title: "You stay in control",
                  body: "Pause, archive or delete goals whenever priorities change. Export all your data as JSON, adjust reminder settings, or delete your account and data at any time.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-4 rounded-card border border-line bg-paper p-5 sm:p-6">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold-soft text-ink">
                      <Icon aria-hidden className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-heading text-lg font-bold text-ink">{item.title}</h3>
                      <p className="mt-1.5 text-[14.5px] leading-7 text-ink-soft text-wrap-pretty">{item.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-24 border-y border-line bg-paper">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
            <div className="mx-auto max-w-2xl text-center">
              <p className="eyebrow text-muted">Pricing</p>
              <h2 className="mt-3 font-heading text-3xl font-extrabold tracking-tight text-ink sm:text-[40px]">
                Start free. Unlock the full 2027 edition once.
              </h2>
              <p className="mt-4 text-[16px] leading-7 text-ink-soft">
                No subscription required for the 2027 edition. Full access is a one-time purchase, verified on our
                server before it unlocks.
              </p>
            </div>

            <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
              <div className="flex flex-col rounded-card border border-line bg-sand/50 p-6 sm:p-8">
                <p className="eyebrow text-muted">Free entry</p>
                <p className="mt-2 font-heading text-4xl font-extrabold text-ink">₦0</p>
                <p className="mt-1 text-sm text-muted">Understand the product and plan your first goal.</p>
                <ul className="mt-6 grid flex-1 gap-3">
                  {freeHighlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[14.5px] leading-6 text-ink-soft">
                      <Check aria-hidden className="mt-1 h-4 w-4 shrink-0 text-ink" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <Link href={signedIn ? "/home" : "/signup"} className={buttonClasses("outline", "lg", "mt-7 w-full")}>
                  {signedIn ? "Go to your planner" : "Create a free account"}
                </Link>
              </div>

              <div className="relative flex flex-col rounded-card border-2 border-ink bg-paper p-6 sm:p-8">
                <div className="flex items-center justify-between gap-2">
                  <p className="eyebrow text-muted">Full access</p>
                  <Badge tone="dark">One-time · 2027 edition</Badge>
                </div>
                <p className="mt-2 font-heading text-4xl font-extrabold text-ink">
                  {priceLabel ?? "One-time purchase"}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {priceLabel ? "One payment for the 2027 edition." : "See the secure checkout for the current price."}
                </p>
                <ul className="mt-6 grid flex-1 gap-3">
                  {paidHighlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[14.5px] leading-6 text-ink-soft">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-gold text-ink">
                        <Check aria-hidden className="h-3.5 w-3.5" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <Link href={signedIn ? "/upgrade" : "/signup?next=/upgrade"} className={buttonClasses("primary", "lg", "mt-7 w-full")}>
                  {signedIn ? "Get full access" : "Start free, then upgrade"}
                  <ArrowRight aria-hidden className="h-4.5 w-4.5" />
                </Link>
                <p className="mt-3 text-center text-xs text-muted">
                  Payments by Selar · Access unlocks only after payment is verified.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-20">
          <h2 className="font-heading text-3xl font-extrabold tracking-tight text-ink">Questions, answered.</h2>
          <div className="mt-7 grid gap-3">
            {FAQS.map((faq) => (
              <details key={faq.q} className="group rounded-card border border-line bg-paper px-5 py-4 open:bg-paper">
                <summary className="flex list-none items-center justify-between gap-4 font-heading text-[15.5px] font-bold text-ink marker:hidden [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <span
                    aria-hidden
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-line text-muted transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 text-[14.5px] leading-7 text-ink-soft">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 sm:pb-24">
          <div className="notch-tr relative overflow-hidden rounded-card border border-ink bg-gold px-6 py-10 sm:px-12 sm:py-14">
            <div className="max-w-2xl">
              <p className="eyebrow text-ink/70">The 2027 edition</p>
              <h2 className="mt-3 font-heading text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-[42px]">
                Make 2027 the year your plans turn into progress.
              </h2>
              <p className="mt-4 max-w-xl text-[16px] leading-7 text-ink/80">
                Start with a goal. Leave with a plan you can act on today.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href={signedIn ? "/goals/new" : "/signup"}
                  className={buttonClasses("dark", "lg", "bg-ink text-white hover:bg-ink-soft")}
                >
                  {signedIn ? "Add a goal" : "Start planning free"}
                  <ArrowRight aria-hidden className="h-4.5 w-4.5" />
                </Link>
                <Link href={signedIn ? "/home" : "/login"} className="rounded-lg px-4 py-3 text-sm font-bold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink">
                  {signedIn ? "Back to your planner" : "I already have an account"}
                </Link>
              </div>
            </div>
            <GoalforgeMark className="pointer-events-none absolute -bottom-8 -right-6 hidden h-56 w-56 text-ink/10 sm:block" />
          </div>
        </section>
      </main>

      <SiteFooter supportEmail={env.supportEmail} />
    </div>
  );
}
