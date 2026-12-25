import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Gem,
  ListChecks,
  NotebookPen,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
} from "lucide-react";
import { CheckoutButton } from "@/components/upgrade/CheckoutButton";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { formatMoneyMinor } from "@/lib/domain/access";
import { formatTimestampInZone } from "@/lib/domain/dates";
import { getServerEnv } from "@/lib/env";
import { requireProfile } from "@/server/auth";
import { getAccessContext } from "@/server/services/access";
import { isCheckoutConfigured } from "@/server/services/payments";

export const metadata: Metadata = {
  title: "Unlock full access",
  description: "Unlock unlimited goals, more AI planning, the AI Guide, AI review summaries and email reminders for the 2027 edition.",
};

function goalLimit(value: number | null): string {
  if (value === null) return "Unlimited";
  if (value === 1) return "1 active goal";
  return `${value} active goals`;
}

function perPeriod(value: number | null, unit: "day" | "month", zeroLabel = "Not included"): string {
  if (value === null) return "Unlimited";
  if (value === 0) return zeroLabel;
  return value === 1 ? `1 per ${unit}` : `${value} per ${unit}`;
}

function planText(total: number | null, daily: number | null, zeroLabel = "Not included"): string {
  if (total === 0 && (daily === null || daily === 0)) return zeroLabel;
  if (total === null && daily === null) return "Unlimited";
  const parts: string[] = [];
  if (total !== null && total > 0) parts.push(`${total} total`);
  if (daily === null) parts.push("unlimited daily");
  else if (daily > 0) parts.push(`${daily} per day`);
  return parts.length > 0 ? parts.join(" · ") : zeroLabel;
}

export default async function UpgradePage({
  searchParams,
}: {
  searchParams: Promise<{ already?: string }>;
}) {
  const { user, profile } = await requireProfile();
  const query = await searchParams;
  const access = await getAccessContext(user.id);
  const { limits, edition } = access.settings;
  const env = getServerEnv();
  const checkoutConfigured = isCheckoutConfigured();
  const priceLabel =
    edition.priceMinor !== null
      ? (formatMoneyMinor(edition.priceMinor, edition.currency) ?? env.publicEditionPrice)
      : env.publicEditionPrice.trim() || null;

  const entitled = access.entitled;
  const entitlement = access.entitlement;

  const rows: { feature: string; free: string; paid: string }[] = [
    {
      feature: "Active goals",
      free: goalLimit(limits.free.maxActiveGoals),
      paid: goalLimit(limits.paid.maxActiveGoals),
    },
    {
      feature: "AI plan generations",
      free: planText(limits.free.planGenerationsTotal, limits.free.planGenerationsDaily),
      paid: planText(limits.paid.planGenerationsTotal, limits.paid.planGenerationsDaily),
    },
    {
      feature: "AI plan regenerations",
      free: planText(limits.free.planRegenerationsTotal, limits.free.planRegenerationsDaily),
      paid: planText(limits.paid.planRegenerationsTotal, limits.paid.planRegenerationsDaily),
    },
    {
      feature: "Goal clarification with AI",
      free: perPeriod(limits.free.clarifyGoalDaily, "day"),
      paid: perPeriod(limits.paid.clarifyGoalDaily, "day"),
    },
    {
      feature: "AI Guide messages",
      free: perPeriod(limits.free.assistantMessagesDaily, "day"),
      paid: perPeriod(limits.paid.assistantMessagesDaily, "day"),
    },
    {
      feature: "AI review summaries",
      free: perPeriod(limits.free.reviewSummariesMonthly, "month"),
      paid: perPeriod(limits.paid.reviewSummariesMonthly, "month"),
    },
    {
      feature: "Email reminders",
      free: limits.free.emailReminders ? "Included" : "In-app only",
      paid: limits.paid.emailReminders ? "Included" : "In-app only",
    },
  ];

  const included = [
    "Everything in the free plan",
    "Unlimited active goals",
    limits.paid.planGenerationsDaily === null
      ? "Unlimited AI plan generations"
      : `${limits.paid.planGenerationsDaily} AI plan generations every day`,
    limits.paid.planRegenerationsDaily === null
      ? "Unlimited plan regenerations that keep your edits"
      : `${limits.paid.planRegenerationsDaily} plan regenerations every day that keep your edits`,
    limits.paid.assistantMessagesDaily === 0
      ? "AI Guide (when enabled)"
      : limits.paid.assistantMessagesDaily === null
        ? "Unlimited AI Guide messages"
        : `AI Guide: ${limits.paid.assistantMessagesDaily} messages a day`,
    limits.paid.reviewSummariesMonthly === 0
      ? "AI review summaries (when enabled)"
      : limits.paid.reviewSummariesMonthly === null
        ? "Unlimited AI review summaries"
        : `${limits.paid.reviewSummariesMonthly} AI review summaries every month`,
    limits.paid.emailReminders ? "Email reminders for tasks and reviews" : "In-app reminders",
    "One-time purchase — no subscription for the 2027 edition",
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="The 2027 edition"
        title={entitled ? "You have full access" : "Unlock full access"}
        description={
          entitled
            ? "Everything in the 2027 edition is already unlocked on this account. No further payment is needed."
            : "Remove the active-goal cap and open up the AI Guide, AI review summaries, more AI plans and email reminders — once, for the whole 2027 edition."
        }
        actions={
          <Link href="/settings" className={buttonClasses("outline", "md")}>
            Plan in settings
          </Link>
        }
      />

      {query.already === "1" ? (
        <Alert tone="success" title="You already have full access">
          This account is already unlocked for the {edition.title} edition — there&apos;s nothing to pay again.
        </Alert>
      ) : null}

      {entitled ? (
        <section className="rounded-card border border-success/30 bg-success-soft/50 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-success text-white">
                <CheckCircle2 aria-hidden className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-heading text-xl font-extrabold text-ink">{edition.title} — full access active</h2>
                {entitlement ? (
                  <p className="mt-1 text-[13px] leading-6 text-ink-soft">
                    {entitlement.source === "selar"
                      ? "Verified Selar payment"
                      : entitlement.source === "admin"
                        ? "Granted by support"
                        : "Promo access"}{" "}
                    · granted {formatTimestampInZone(entitlement.granted_at, profile.timezone)}
                    {entitlement.expires_at
                      ? ` · valid until ${formatTimestampInZone(entitlement.expires_at, profile.timezone)}`
                      : " · one-time access for the 2027 edition"}
                  </p>
                ) : null}
              </div>
            </div>
            <Badge tone="success">Active</Badge>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/home" className={buttonClasses("primary", "md")}>
              Go to your dashboard
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
            <Link href="/guide" className={buttonClasses("outline", "md")}>
              <Sparkles aria-hidden className="h-4 w-4" />
              Open AI Guide
            </Link>
            <Link href="/goals/new" className={buttonClasses("outline", "md")}>
              <Target aria-hidden className="h-4 w-4" />
              Create a goal
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:items-start">
          {/* What you get */}
          <section aria-labelledby="upgrade-included-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <p className="eyebrow text-muted">Full access includes</p>
            <h2 id="upgrade-included-heading" className="mt-1.5 font-heading text-xl font-extrabold text-ink">
              Built for a whole year of goals, not a busy week.
            </h2>
            <ul className="mt-4 grid gap-2.5">
              {included.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[14px] leading-6 text-ink-soft">
                  <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-gold text-ink">
                    <Check aria-hidden className="h-3 w-3" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <div className="mt-6 overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[440px] border-collapse text-left text-[13.5px]">
                <caption className="sr-only">Compare the free plan and full access</caption>
                <thead>
                  <tr className="border-b border-line bg-sand/70">
                    <th scope="col" className="px-4 py-3 font-heading text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">
                      Feature
                    </th>
                    <th scope="col" className="px-4 py-3 text-center font-heading text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">
                      Free
                    </th>
                    <th scope="col" className="bg-ink px-4 py-3 text-center font-heading text-[12px] font-extrabold uppercase tracking-[0.08em] text-gold">
                      Full access
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.feature} className="border-b border-line last:border-b-0">
                      <th scope="row" className="px-4 py-3 font-bold text-ink">
                        {row.feature}
                      </th>
                      <td className="px-4 py-3 text-center text-muted">{row.free}</td>
                      <td className="bg-gold-soft/50 px-4 py-3 text-center font-bold text-ink">{row.paid}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2.5 text-[12px] leading-5 text-muted">
              Limits shown are the standard plan limits. Daily AI limits help keep the service fast and fair; the AI Guide
              and AI review summaries are available on full access.
            </p>
          </section>

          {/* Checkout card */}
          <aside aria-labelledby="upgrade-checkout-heading" className="grid gap-4">
            <section className="rounded-card border border-ink bg-ink p-5 text-white sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold text-ink">
                  <Gem aria-hidden className="h-5 w-5" />
                </span>
                <Badge tone="gold">One-time purchase</Badge>
              </div>
              <h2 id="upgrade-checkout-heading" className="mt-4 font-heading text-xl font-extrabold text-white">
                {edition.title} full access
              </h2>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-heading text-4xl font-extrabold tracking-tight text-white">
                  {priceLabel ?? "Price at checkout"}
                </span>
                {priceLabel ? <span className="text-sm font-bold text-white/60">once</span> : null}
              </div>
              <p className="mt-2 text-[13.5px] leading-6 text-white/70">
                {priceLabel
                  ? "Pay once for the 2027 edition. No recurring subscription."
                  : "The price is confirmed on Selar's secure checkout before you pay. It's a one-time purchase for the 2027 edition."}
              </p>

              <div className="mt-5 grid gap-2.5">
                {!checkoutConfigured ? (
                  <Alert tone="warning" title="Checkout isn't connected on this deployment yet">
                    Add the Selar checkout link on the server to enable payments. Everything free still works in the
                    meantime.
                  </Alert>
                ) : null}
                <CheckoutButton
                  label={priceLabel ? `Unlock full access — ${priceLabel}` : "Unlock full access"}
                  disabled={!checkoutConfigured}
                  disabledLabel="Checkout isn't connected yet"
                />
              </div>

              <p className="mt-3 flex items-start gap-2 text-[12px] leading-5 text-white/60">
                <ShieldCheck aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                <span>
                  You&apos;ll finish on Selar&apos;s secure checkout, then return here. Access unlocks on this account only
                  after Selar confirms your payment to our server — the redirect alone never grants access.
                </span>
              </p>
            </section>

            <section className="rounded-card border border-line bg-paper p-5">
              <h3 className="flex items-center gap-2 font-heading text-[15px] font-bold text-ink">
                <ShieldCheck aria-hidden className="h-4 w-4 text-muted" />
                How unlocking works
              </h3>
              <ol className="mt-3 grid gap-2.5 text-[13px] leading-6 text-muted">
                <li className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sand font-heading text-[11px] font-extrabold text-ink">
                    1
                  </span>
                  Start checkout — we create a pending payment reference for your account.
                </li>
                <li className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sand font-heading text-[11px] font-extrabold text-ink">
                    2
                  </span>
                  Pay securely on Selar. Your card details never touch our servers.
                </li>
                <li className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sand font-heading text-[11px] font-extrabold text-ink">
                    3
                  </span>
                  Selar notifies our server, the payment is verified, and full access switches on here.
                </li>
              </ol>
              <p className="mt-3.5 border-t border-line pt-3 text-[12px] leading-5 text-muted">
                If you pay, close the browser and come back later, access still appears automatically in Settings. Refunds
                revoke full access.
              </p>
            </section>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-card border border-line bg-paper p-4">
                <Target aria-hidden className="h-4 w-4 text-ink" />
                <p className="mt-2 text-[13px] font-bold leading-5 text-ink">Unlimited active goals</p>
                <p className="mt-0.5 text-[12px] leading-5 text-muted">Plan every area of life, not just two.</p>
              </div>
              <div className="rounded-card border border-line bg-paper p-4">
                <Sparkles aria-hidden className="h-4 w-4 text-ink" />
                <p className="mt-2 text-[13px] font-bold leading-5 text-ink">AI Guide &amp; summaries</p>
                <p className="mt-0.5 text-[12px] leading-5 text-muted">Think it through and review with your own data.</p>
              </div>
              <div className="rounded-card border border-line bg-paper p-4">
                <ListChecks aria-hidden className="h-4 w-4 text-ink" />
                <p className="mt-2 text-[13px] font-bold leading-5 text-ink">More AI planning</p>
                <p className="mt-0.5 text-[12px] leading-5 text-muted">Generate and regenerate plans that keep your edits.</p>
              </div>
              <div className="rounded-card border border-line bg-paper p-4">
                <Bell aria-hidden className="h-4 w-4 text-ink" />
                <p className="mt-2 text-[13px] font-bold leading-5 text-ink">Email reminders</p>
                <p className="mt-0.5 text-[12px] leading-5 text-muted">Due tasks and reviews in your inbox, on your terms.</p>
              </div>
            </div>

            <p className="text-[12px] leading-5 text-muted">
              By purchasing you agree to our{" "}
              <Link href="/terms" className="font-bold text-ink underline underline-offset-2">
                Terms of use
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="font-bold text-ink underline underline-offset-2">
                Privacy notice
              </Link>
              . Questions before paying?{" "}
              <a href={`mailto:${env.supportEmail}`} className="font-bold text-ink underline underline-offset-2">
                Email support
              </a>
              .
            </p>
          </aside>
        </div>
      )}

      {!entitled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-sand/70 px-4 py-3.5">
          <p className="flex items-center gap-2 text-[13px] font-bold text-ink-soft">
            <ShieldCheck aria-hidden className="h-4 w-4 text-muted" />
            Not sure yet? Keep planning free — your goals and plans stay yours either way.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/home" className={buttonClasses("outline", "sm")}>
              Back to dashboard
            </Link>
            <Link href="/reviews" className={buttonClasses("ghost", "sm")}>
              <NotebookPen aria-hidden className="h-3.5 w-3.5" />
              Weekly check-in
            </Link>
            <Link href="/today" className={buttonClasses("ghost", "sm")}>
              <Sun aria-hidden className="h-3.5 w-3.5" />
              Today&apos;s tasks
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
