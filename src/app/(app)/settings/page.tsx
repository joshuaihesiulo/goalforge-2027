import type { Metadata } from "next";
import Link from "next/link";
import {
  BellRing,
  Download,
  FileText,
  Gem,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import {
  DeleteAccountForm,
  NotificationSettingsForm,
  ProfileSettingsForm,
} from "@/components/settings/SettingsForms";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { formatTimestampInZone } from "@/lib/domain/dates";
import { getServerEnv } from "@/lib/env";
import { requireProfile } from "@/server/auth";
import { getAccessContext } from "@/server/services/access";
import { isEmailConfigured } from "@/server/services/email";
import { getNotificationSettings } from "@/server/services/notifications";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your profile, time zone, reminders, plan, data export and account.",
};

function describeDaily(limit: number | null): string {
  return limit === null ? "Unlimited" : `${limit} per day`;
}

function describeMonthly(limit: number | null): string {
  return limit === null ? "Unlimited" : `${limit} per month`;
}

function describeTotalAndDaily(total: number | null, daily: number | null): string {
  if (total === null && daily === null) return "Unlimited";
  const parts: string[] = [];
  if (total !== null) parts.push(`${total} total`);
  if (daily !== null) parts.push(`${daily} per day`);
  return parts.join(" · ");
}

function sourceLabel(source: string): string {
  if (source === "selar") return "Selar payment";
  if (source === "admin") return "Granted by support";
  if (source === "promo") return "Promo access";
  return source;
}

export default async function SettingsPage() {
  const { user, profile } = await requireProfile();
  const [access, prefs] = await Promise.all([getAccessContext(user.id), getNotificationSettings(user.id)]);
  const env = getServerEnv();
  const emailConfigured = isEmailConfigured();
  const entitled = access.entitled;
  const limits = access.limits;
  const entitlement = access.entitlement;

  const planRows: { label: string; value: string }[] = [
    {
      label: "Active goals",
      value: limits.maxActiveGoals === null ? "Unlimited" : `${limits.maxActiveGoals}`,
    },
    {
      label: "AI plan generations",
      value: describeTotalAndDaily(limits.planGenerationsTotal, limits.planGenerationsDaily),
    },
    {
      label: "AI plan regenerations",
      value: describeTotalAndDaily(limits.planRegenerationsTotal, limits.planRegenerationsDaily),
    },
    { label: "Goal clarifications", value: describeDaily(limits.clarifyGoalDaily) },
    { label: "AI Guide messages", value: describeDaily(limits.assistantMessagesDaily) },
    { label: "AI review summaries", value: describeMonthly(limits.reviewSummariesMonthly) },
    { label: "Email reminders", value: limits.emailReminders ? "Included" : "Not included" },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Your account"
        title="Settings"
        description="Update how GOAL-FORCE greets you, which time zone it plans in, what reminders you receive and how your data is handled."
        actions={
          <Link href="/onboarding?edit=1" className={buttonClasses("outline", "md")}>
            <Sparkles aria-hidden className="h-4 w-4" />
            Edit planning profile
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="grid gap-6">
          {/* Profile */}
          <section aria-labelledby="settings-profile-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="mb-5 flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
                <UserRound aria-hidden className="h-4 w-4" />
              </span>
              <div>
                <h2 id="settings-profile-heading" className="font-heading text-lg font-bold text-ink">
                  Profile
                </h2>
                <p className="mt-0.5 text-[13px] leading-5 text-muted">
                  Your name and time zone. Everything in the planner — dates, reminders, reviews — follows your time zone.
                </p>
              </div>
            </div>
            <ProfileSettingsForm
              initial={{ display_name: profile.display_name, email: profile.email, timezone: profile.timezone }}
            />
          </section>

          {/* Reminders */}
          <section aria-labelledby="settings-reminders-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="mb-5 flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
                <BellRing aria-hidden className="h-4 w-4" />
              </span>
              <div>
                <h2 id="settings-reminders-heading" className="font-heading text-lg font-bold text-ink">
                  Reminders &amp; notifications
                </h2>
                <p className="mt-0.5 text-[13px] leading-5 text-muted">
                  You choose what you hear about. Turn off anything that feels like noise — nothing is mandatory.
                </p>
              </div>
            </div>
            <NotificationSettingsForm
              initial={prefs}
              emailIncluded={limits.emailReminders}
              emailConfigured={emailConfigured}
            />
          </section>

          {/* Danger zone */}
          <section
            aria-labelledby="settings-danger-heading"
            className="rounded-card border border-danger/30 bg-paper p-5 sm:p-6"
          >
            <div className="mb-5 flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-danger-soft text-danger">
                <TriangleAlert aria-hidden className="h-4 w-4" />
              </span>
              <div>
                <h2 id="settings-danger-heading" className="font-heading text-lg font-bold text-danger">
                  Delete account
                </h2>
                <p className="mt-0.5 text-[13px] leading-5 text-muted">
                  This is permanent. Export your data first if you might want a copy.
                </p>
              </div>
            </div>
            <DeleteAccountForm />
          </section>
        </div>

        {/* Side column */}
        <aside className="grid gap-6">
          {/* Plan */}
          <section aria-labelledby="settings-plan-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span
                  className={
                    entitled
                      ? "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-success-soft text-success"
                      : "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ink text-gold"
                  }
                >
                  <Gem aria-hidden className="h-4 w-4" />
                </span>
                <div>
                  <h2 id="settings-plan-heading" className="font-heading text-lg font-bold text-ink">
                    Your plan
                  </h2>
                  <p className="mt-0.5 text-[13px] leading-5 text-muted">
                    {entitled ? `${access.settings.edition.title} full access` : "Free plan"}
                  </p>
                </div>
              </div>
              <Badge tone={entitled ? "success" : "neutral"}>{entitled ? "Full access" : "Free"}</Badge>
            </div>

            {entitlement ? (
              <div className="mt-4 rounded-xl border border-success/25 bg-success-soft/50 px-3.5 py-3 text-[12.5px] leading-5 text-ink-soft">
                <p className="font-bold text-success">Full access is active.</p>
                <p className="mt-0.5">
                  {sourceLabel(entitlement.source)} · granted {formatTimestampInZone(entitlement.granted_at, profile.timezone)}
                  {entitlement.expires_at
                    ? ` · until ${formatTimestampInZone(entitlement.expires_at, profile.timezone)}`
                    : " · one-time purchase for the 2027 edition"}
                </p>
              </div>
            ) : (
              <p className="mt-4 text-[13px] leading-6 text-muted">
                You&apos;re on the free plan. Unlock full access once for the 2027 edition to remove the active-goal cap and
                open up the AI Guide, AI review summaries, more AI plans and email reminders.
              </p>
            )}

            <dl className="mt-4 grid gap-x-3 gap-y-2 border-t border-line pt-4 text-[13px]">
              {planRows.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="text-right font-bold text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>

            {access.overrides ? (
              <p className="mt-3 text-[12px] leading-5 text-muted">
                Some limits are adjusted for your account by support. These override your plan defaults.
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/upgrade" className={buttonClasses(entitled ? "outline" : "primary", "md", "flex-1")}>
                {entitled ? "View plan details" : "Unlock full access"}
              </Link>
            </div>
          </section>

          {/* Data & privacy */}
          <section aria-labelledby="settings-data-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
                <ShieldCheck aria-hidden className="h-4 w-4" />
              </span>
              <div>
                <h2 id="settings-data-heading" className="font-heading text-lg font-bold text-ink">
                  Data &amp; privacy
                </h2>
                <p className="mt-0.5 text-[13px] leading-5 text-muted">Your data is yours. Take it with you or read how it&apos;s handled.</p>
              </div>
            </div>

            <div className="mt-4 grid gap-2.5">
              <a href="/api/account/export" className={buttonClasses("outline", "md", "w-full justify-start")}>
                <Download aria-hidden className="h-4 w-4" />
                Export my data (JSON)
              </a>
              <Link href="/privacy" className={buttonClasses("ghost", "md", "w-full justify-start")}>
                <ShieldCheck aria-hidden className="h-4 w-4" />
                Privacy notice
              </Link>
              <Link href="/terms" className={buttonClasses("ghost", "md", "w-full justify-start")}>
                <FileText aria-hidden className="h-4 w-4" />
                Terms of use
              </Link>
              <Link href="/forgot-password" className={buttonClasses("ghost", "md", "w-full justify-start")}>
                <KeyRound aria-hidden className="h-4 w-4" />
                Reset my password
              </Link>
            </div>
            <p className="mt-3 text-[12px] leading-5 text-muted">
              The export includes your profile, onboarding answers, goals, milestones, tasks, progress updates, reviews,
              plan drafts, AI Guide messages and billing records as a JSON download.
            </p>
          </section>

          {/* Help */}
          <div className="rounded-card border border-line bg-ink p-5 text-white">
            <h2 className="font-heading text-base font-bold text-white">Need a hand?</h2>
            <p className="mt-1.5 text-[13px] leading-6 text-white/75">
              Questions about your account, a payment or how reminders work? Email support and a human will reply.
            </p>
            <a
              href={`mailto:${env.supportEmail}`}
              className={buttonClasses("primary", "sm", "mt-3")}
            >
              <Mail aria-hidden className="h-3.5 w-3.5" />
              {env.supportEmail}
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
