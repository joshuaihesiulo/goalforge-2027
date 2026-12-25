import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CreditCard,
  Gem,
  Gift,
  History,
  KeyRound,
  ListChecks,
  Lock,
  NotebookPen,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  UserRound,
  Wallet,
} from "lucide-react";
import { AdminLimitsForm, AdminGrantForm, AdminRevokeControl } from "@/components/admin/AdminForms";
import {
  AdminNav,
  auditActionLabel,
  auditTone,
  metadataSummary,
  paymentTone,
  shortId,
} from "@/components/admin/AdminShared";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/Layout";
import { formatMoneyMinor } from "@/lib/domain/access";
import { formatTimestampInZone } from "@/lib/domain/dates";
import type { Entitlement, Payment } from "@/lib/db/types";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth";
import { getAccessContext, getUsageSummary } from "@/server/services/access";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account — Admin",
  description: "Account plan, usage and billing details.",
  robots: { index: false, follow: false },
};

const ADMIN_TZ = "Africa/Lagos";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AdminProfile {
  id: string;
  email: string;
  display_name: string;
  timezone: string;
  role: string;
  edition_year: number;
  onboarded_at: string | null;
  created_at: string;
  updated_at: string;
}

interface OverrideRow {
  user_id: string;
  plan_generations_daily: number | null;
  plan_regenerations_daily: number | null;
  clarify_goal_daily: number | null;
  assistant_messages_daily: number | null;
  review_summaries_monthly: number | null;
  note: string;
  updated_at: string;
}

interface AuditRow {
  id: string;
  actor_id: string | null;
  action: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

function planLimitLabel(total: number | null, daily: number | null): string {
  if (total === null && daily === null) return "Unlimited";
  const parts: string[] = [];
  parts.push(daily === null ? "unlimited daily" : `${daily}/day`);
  parts.push(total === null ? "unlimited total" : `${total} total`);
  return parts.join(" · ");
}

function sourceLabel(source: string): string {
  switch (source) {
    case "selar":
      return "Selar payment";
    case "admin":
      return "Admin grant";
    case "promo":
      return "Promo";
    default:
      return source;
  }
}

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  if (!isAdminConfigured()) {
    return (
      <div className="grid gap-6">
        <PageHeader eyebrow="Staff only" title="Account" description="Account plan, usage and billing details." />
        <AdminNav current="users" />
        <Alert tone="warning" title="Admin data isn't connected on this deployment">
          Add <code className="font-bold">SUPABASE_SERVICE_ROLE_KEY</code> on the server to view account details.
        </Alert>
      </div>
    );
  }

  const admin = await createAdminClient();
  const { data: profileRow } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
  const profile = profileRow as AdminProfile | null;
  if (!profile) notFound();

  const [
    overrideRes,
    entitlementsRes,
    paymentsRes,
    auditRes,
    goalsCount,
    activeGoalsCount,
    tasksCount,
    checkInsCount,
    aiMessagesCount,
    plansCount,
    access,
  ] = await Promise.all([
    admin.from("user_limit_overrides").select("*").eq("user_id", id).maybeSingle(),
    admin.from("entitlements").select("*").eq("user_id", id).order("granted_at", { ascending: false }).limit(20),
    admin.from("payments").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
    admin
      .from("admin_audit_events")
      .select("id, actor_id, action, metadata, created_at")
      .eq("target_user_id", id)
      .order("created_at", { ascending: false })
      .limit(12),
    admin.from("goals").select("id", { count: "exact", head: true }).eq("user_id", id).is("deleted_at", null),
    admin
      .from("goals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", id)
      .is("deleted_at", null)
      .is("archived_at", null)
      .in("status", ["not_started", "in_progress", "paused"]),
    admin.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", id),
    admin.from("check_ins").select("id", { count: "exact", head: true }).eq("user_id", id),
    admin.from("ai_messages").select("id", { count: "exact", head: true }).eq("user_id", id),
    admin.from("plan_drafts").select("id", { count: "exact", head: true }).eq("user_id", id).eq("status", "pending"),
    getAccessContext(id),
  ]);

  const usage = await getUsageSummary(id, profile.timezone);
  const override = (overrideRes.data as OverrideRow | null) ?? null;
  const entitlements = (entitlementsRes.data ?? []) as Entitlement[];
  const payments = (paymentsRes.data ?? []) as Payment[];
  const auditRows = (auditRes.data ?? []) as AuditRow[];

  const actorIds = auditRows.map((row) => row.actor_id).filter((value): value is string => Boolean(value));
  let actorMap = new Map<string, { email: string; display_name: string }>();
  if (actorIds.length > 0) {
    const { data: actors } = await admin.from("profiles").select("id, email, display_name").in("id", Array.from(new Set(actorIds)));
    actorMap = new Map(((actors ?? []) as { id: string; email: string; display_name: string }[]).map((row) => [row.id, row]));
  }

  const limits = access.limits;
  const entitled = access.entitled;
  const entitlement = access.entitlement;

  const planDefaults = access.settings.limits[access.tier];
  const overrideInitial = {
    plan_generations_daily: override?.plan_generations_daily ?? null,
    plan_regenerations_daily: override?.plan_regenerations_daily ?? null,
    clarify_goal_daily: override?.clarify_goal_daily ?? null,
    assistant_messages_daily: override?.assistant_messages_daily ?? null,
    review_summaries_monthly: override?.review_summaries_monthly ?? null,
    note: override?.note ?? "",
  };
  const overrideDefaults = {
    planGenerationsDaily: planDefaults.planGenerationsDaily,
    planRegenerationsDaily: planDefaults.planRegenerationsDaily,
    clarifyGoalDaily: planDefaults.clarifyGoalDaily,
    assistantMessagesDaily: planDefaults.assistantMessagesDaily,
    reviewSummariesMonthly: planDefaults.reviewSummariesMonthly,
  };

  const usageRows: { label: string; used: string; limit: string }[] = [
    {
      label: "Active goals",
      used: `${activeGoalsCount.count ?? 0} active · ${goalsCount.count ?? 0} total`,
      limit: limits.maxActiveGoals === null ? "Unlimited" : `${limits.maxActiveGoals} active`,
    },
    {
      label: "AI plan generations",
      used: `${usage.planGenerationsToday} today · ${usage.planGenerationsTotal} all time`,
      limit: planLimitLabel(limits.planGenerationsTotal, limits.planGenerationsDaily),
    },
    {
      label: "AI plan regenerations",
      used: `${usage.planRegenerationsToday} today · ${usage.planRegenerationsTotal} all time`,
      limit: planLimitLabel(limits.planRegenerationsTotal, limits.planRegenerationsDaily),
    },
    {
      label: "Goal clarifications",
      used: `${usage.clarifyToday} today`,
      limit: limits.clarifyGoalDaily === null ? "Unlimited" : `${limits.clarifyGoalDaily}/day`,
    },
    {
      label: "AI Guide messages",
      used: `${usage.assistantToday} today`,
      limit: limits.assistantMessagesDaily === null ? "Unlimited" : `${limits.assistantMessagesDaily}/day`,
    },
    {
      label: "AI review summaries",
      used: `${usage.reviewSummariesThisMonth} this month`,
      limit: limits.reviewSummariesMonthly === null ? "Unlimited" : `${limits.reviewSummariesMonthly}/month`,
    },
  ];

  return (
    <div className="grid gap-6">
      <div>
        <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-[13px] font-bold text-muted hover:text-ink">
          <ArrowLeft aria-hidden className="h-3.5 w-3.5" />
          All users
        </Link>
      </div>

      <PageHeader
        eyebrow="Account"
        title={profile.display_name || profile.email}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{profile.email}</span>
            <span aria-hidden>·</span>
            <span>Joined {formatTimestampInZone(profile.created_at, ADMIN_TZ)}</span>
          </span>
        }
        actions={
          <>
            <Badge tone={entitled ? "success" : "neutral"}>{entitled ? "Full access" : "Free plan"}</Badge>
            {profile.role === "admin" ? <Badge tone="dark">Admin</Badge> : null}
            {!profile.onboarded_at ? <Badge tone="warning">Onboarding unfinished</Badge> : null}
          </>
        }
      />
      <AdminNav current="users" />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] xl:items-start">
        <div className="grid gap-6">
          {/* Account details */}
          <section aria-labelledby="admin-account-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <h2 id="admin-account-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <UserRound aria-hidden className="h-4 w-4 text-muted" />
              Account details
            </h2>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-[13.5px] sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Display name</dt>
                <dd className="mt-0.5 font-bold text-ink">{profile.display_name || "—"}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Email</dt>
                <dd className="mt-0.5 break-all font-bold text-ink">{profile.email}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Time zone</dt>
                <dd className="mt-0.5 font-bold text-ink">{profile.timezone}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Edition year</dt>
                <dd className="mt-0.5 font-bold text-ink">{profile.edition_year}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Onboarding finished</dt>
                <dd className="mt-0.5 font-bold text-ink">
                  {profile.onboarded_at ? formatTimestampInZone(profile.onboarded_at, ADMIN_TZ) : "Not yet"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">User ID</dt>
                <dd className="mt-0.5 break-all font-mono text-[12px] font-bold text-ink-soft">{profile.id}</dd>
              </div>
            </dl>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-4">
              <div className="rounded-xl bg-sand/60 px-3.5 py-3">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Goals</p>
                <p className="mt-0.5 font-heading text-xl font-extrabold tabular-nums text-ink">{goalsCount.count ?? 0}</p>
              </div>
              <div className="rounded-xl bg-sand/60 px-3.5 py-3">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Tasks</p>
                <p className="mt-0.5 font-heading text-xl font-extrabold tabular-nums text-ink">{tasksCount.count ?? 0}</p>
              </div>
              <div className="rounded-xl bg-sand/60 px-3.5 py-3">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Reviews</p>
                <p className="mt-0.5 font-heading text-xl font-extrabold tabular-nums text-ink">{checkInsCount.count ?? 0}</p>
              </div>
              <div className="rounded-xl bg-sand/60 px-3.5 py-3">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">Guide msgs</p>
                <p className="mt-0.5 font-heading text-xl font-extrabold tabular-nums text-ink">{aiMessagesCount.count ?? 0}</p>
              </div>
            </div>
            <p className="mt-3 flex items-start gap-2 text-[12px] leading-5 text-muted">
              <Lock aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-soft" />
              Counts only. Goal titles, notes, check-in text, AI messages and plan content are not readable from admin.
              {plansCount.count ? ` ${plansCount.count} pending AI plan draft${plansCount.count === 1 ? "" : "s"} awaiting the user's review.` : ""}
            </p>
          </section>

          {/* Effective limits & usage */}
          <section aria-labelledby="admin-usage-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id="admin-usage-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                  <SlidersHorizontal aria-hidden className="h-4 w-4 text-muted" />
                  Effective limits &amp; usage
                </h2>
                <p className="mt-1 text-[13px] leading-5 text-muted">
                  {access.tier === "paid" ? "Full access" : "Free"} plan limits
                  {access.overrides ? " with per-account overrides applied" : ""}. Usage windows follow the account&apos;s
                  time zone ({profile.timezone}).
                </p>
              </div>
              {access.overrides ? <Badge tone="gold">Overrides active</Badge> : null}
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">
                    <th scope="col" className="py-2 pr-3">Feature</th>
                    <th scope="col" className="px-3 py-2">Used</th>
                    <th scope="col" className="py-2 pl-3 text-right">Limit</th>
                  </tr>
                </thead>
                <tbody>
                  {usageRows.map((row) => (
                    <tr key={row.label} className="border-b border-line last:border-b-0">
                      <th scope="row" className="py-2.5 pr-3 font-bold text-ink">{row.label}</th>
                      <td className="px-3 py-2.5 text-ink-soft">{row.used}</td>
                      <td className="py-2.5 pl-3 text-right font-bold tabular-nums text-ink">{row.limit}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className="py-2.5 pr-3 font-bold text-ink">Email reminders</th>
                    <td className="px-3 py-2.5 text-ink-soft">—</td>
                    <td className="py-2.5 pl-3 text-right font-bold text-ink">
                      {limits.emailReminders ? "Included" : "Not included"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Limit overrides */}
          <section aria-labelledby="admin-overrides-heading" className="rounded-card border border-line bg-paper p-5 sm:p-6">
            <h2 id="admin-overrides-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <KeyRound aria-hidden className="h-4 w-4 text-muted" />
              Per-account AI limit overrides
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-muted">
              Overrides replace the plan defaults for this account only. Leave a field blank to fall back to the
              {" "}
              {access.tier === "paid" ? "full access" : "free"} plan default. Every change is logged.
            </p>
            <div className="mt-4">
              <AdminLimitsForm userId={profile.id} initial={overrideInitial} defaults={overrideDefaults} />
            </div>
            {override ? (
              <p className="mt-3 text-[12px] leading-5 text-muted">
                Last updated {formatTimestampInZone(override.updated_at, ADMIN_TZ)}
                {override.note ? ` · Note: ${override.note}` : ""}
              </p>
            ) : null}
          </section>

          {/* Entitlements */}
          <section aria-labelledby="admin-entitlements-heading" className="rounded-card border border-line bg-paper">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <h2 id="admin-entitlements-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <Gem aria-hidden className="h-4 w-4 text-muted" />
                Entitlement history
              </h2>
              <span className="text-[12px] text-muted">{entitlements.length} record{entitlements.length === 1 ? "" : "s"}</span>
            </div>
            {entitlements.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted sm:px-5">This account has never had full access.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-sand/50 text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">
                      <th scope="col" className="px-4 py-2.5 sm:px-5">Source</th>
                      <th scope="col" className="px-3 py-2.5">Status</th>
                      <th scope="col" className="px-3 py-2.5">Granted</th>
                      <th scope="col" className="px-3 py-2.5">Revoked</th>
                      <th scope="col" className="px-4 py-2.5 sm:px-5">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entitlements.map((row) => (
                      <tr key={row.id} className="border-b border-line last:border-b-0">
                        <td className="px-4 py-3 sm:px-5">
                          <p className="font-bold text-ink">{sourceLabel(row.source)}</p>
                          <p className="font-mono text-[11.5px] text-muted">{shortId(row.id)} · {row.product_key}</p>
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={row.status === "active" ? "success" : "neutral"}>{row.status}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-[12px] text-ink-soft">
                          {formatTimestampInZone(row.granted_at, ADMIN_TZ)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-[12px] text-muted">
                          {row.revoked_at ? formatTimestampInZone(row.revoked_at, ADMIN_TZ) : "—"}
                        </td>
                        <td className="px-4 py-3 text-[12.5px] text-muted sm:px-5">{row.notes || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Payments */}
          <section aria-labelledby="admin-user-payments-heading" className="rounded-card border border-line bg-paper">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <h2 id="admin-user-payments-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <Wallet aria-hidden className="h-4 w-4 text-muted" />
                Payment history
              </h2>
              <Link href="/admin/payments" className="text-[13px] font-bold text-ink underline-offset-2 hover:underline">
                All payments
              </Link>
            </div>
            {payments.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted sm:px-5">No payments recorded for this account.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-sand/50 text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">
                      <th scope="col" className="px-4 py-2.5 sm:px-5">Reference</th>
                      <th scope="col" className="px-3 py-2.5">Amount</th>
                      <th scope="col" className="px-3 py-2.5">Status</th>
                      <th scope="col" className="px-4 py-2.5 sm:px-5">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id} className="border-b border-line last:border-b-0">
                        <td className="px-4 py-3 sm:px-5">
                          <p className="font-mono text-[12px] font-bold text-ink">{payment.provider_reference}</p>
                          <p className="text-[12px] text-muted">{payment.provider}</p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-bold tabular-nums text-ink">
                          {payment.amount_minor === null
                            ? "—"
                            : (formatMoneyMinor(payment.amount_minor, payment.currency) ?? `${payment.currency} ${payment.amount_minor / 100}`)}
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={paymentTone(payment.status)}>{payment.status}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted sm:px-5">
                          {formatTimestampInZone(payment.paid_at ?? payment.created_at, ADMIN_TZ)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Audit */}
          <section aria-labelledby="admin-user-audit-heading" className="rounded-card border border-line bg-paper">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <h2 id="admin-user-audit-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <ScrollText aria-hidden className="h-4 w-4 text-muted" />
                Admin actions on this account
              </h2>
              <span className="text-[12px] text-muted">{auditRows.length} recent</span>
            </div>
            {auditRows.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted sm:px-5">No admin actions recorded for this account.</p>
            ) : (
              <ul className="divide-y divide-line">
                {auditRows.map((row) => {
                  const actor = row.actor_id ? actorMap.get(row.actor_id) : undefined;
                  return (
                    <li key={row.id} className="grid gap-1 px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone={auditTone(row.action)}>{auditActionLabel(row.action)}</Badge>
                        <span className="text-[11.5px] text-muted">{formatTimestampInZone(row.created_at, ADMIN_TZ)}</span>
                      </div>
                      <p className="text-[12px] leading-5 text-muted">
                        by {actor?.email ?? actor?.display_name ?? "System"} ·{" "}
                        <span className="font-mono text-[11.5px] break-all text-ink-soft">{metadataSummary(row.metadata)}</span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Side column */}
        <aside className="grid gap-6">
          {/* Access summary */}
          <section aria-labelledby="admin-access-heading" className="rounded-card border border-line bg-paper p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 id="admin-access-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <ShieldCheck aria-hidden className="h-4 w-4 text-muted" />
                Access
              </h2>
              <Badge tone={entitled ? "success" : "neutral"}>{entitled ? "Full access" : "Free plan"}</Badge>
            </div>
            {entitlement ? (
              <div className="mt-3 rounded-xl border border-success/25 bg-success-soft/50 px-3.5 py-3 text-[12.5px] leading-5 text-ink-soft">
                <p className="font-bold text-success">
                  Full access active · {sourceLabel(entitlement.source)}
                </p>
                <p className="mt-0.5">
                  Granted {formatTimestampInZone(entitlement.granted_at, ADMIN_TZ)}
                  {entitlement.expires_at ? ` · expires ${formatTimestampInZone(entitlement.expires_at, ADMIN_TZ)}` : " · no expiry"}
                </p>
                {entitlement.notes ? <p className="mt-0.5">Note: {entitlement.notes}</p> : null}
              </div>
            ) : (
              <p className="mt-3 text-[13px] leading-6 text-muted">
                This account is on the free plan. Grant full access for a manual payment, support resolution or promo —
                the user keeps their existing goals either way.
              </p>
            )}

            <div className="mt-4 grid gap-2 border-t border-line pt-4 text-[12.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-muted"><Gift aria-hidden className="h-3.5 w-3.5" /> Standard plan</span>
                <span className="font-bold text-ink">{access.tier === "paid" ? "Full access" : "Free"}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-muted"><ArrowLeft aria-hidden className="h-3.5 w-3.5 rotate-180" /> Entitlement history</span>
                <span className="font-bold text-ink">{entitlements.length}</span>
              </div>
            </div>
          </section>

          {/* Grant / revoke */}
          <section aria-labelledby="admin-grant-heading" className="rounded-card border border-line bg-paper p-5">
            <h2 id="admin-grant-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <Gift aria-hidden className="h-4 w-4 text-muted" />
              {entitled ? "Revoke or re-grant access" : "Grant full access"}
            </h2>
            {!entitled ? (
              <p className="mt-1.5 text-[13px] leading-5 text-muted">
                Use this for manual bank transfers, support resolutions or promo access. Grants are recorded in the audit
                log and notify the user in-app.
              </p>
            ) : (
              <p className="mt-1.5 text-[13px] leading-5 text-muted">
                Revoking returns the account to the free plan immediately without deleting their goals or data. Selar
                refunds revoke access automatically. Re-granting creates a new active entitlement.
              </p>
            )}

            {entitled ? (
              <div className="mt-4 grid gap-2.5 rounded-xl border border-danger/25 bg-danger-soft/40 p-4">
                <p className="text-[13px] font-bold text-danger">Revoke full access</p>
                <AdminRevokeControl userId={profile.id} />
              </div>
            ) : null}

            <div className="mt-4 grid gap-2.5 rounded-xl border border-line bg-sand/50 p-4">
              <p className="text-[13px] font-bold text-ink">{entitled ? "Re-grant full access" : "Grant full access"}</p>
              <AdminGrantForm userId={profile.id} />
            </div>
          </section>

          <section className="rounded-card border border-line bg-sand/60 p-4 text-[12.5px] leading-5 text-muted">
            <h2 className="flex items-center gap-2 font-heading text-[14px] font-bold text-ink">
              <History aria-hidden className="h-4 w-4 text-muted" />
              What admin can and can&apos;t see
            </h2>
            <ul className="mt-2.5 grid gap-2">
              <li className="flex items-start gap-2">
                <Target aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-soft" />
                Account details, plan, usage counts and billing records.
              </li>
              <li className="flex items-start gap-2">
                <NotebookPen aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-soft" />
                Private goal text, notes, check-ins, journal entries and AI conversations are never shown in admin.
              </li>
              <li className="flex items-start gap-2">
                <ListChecks aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-soft" />
                Prefer to see what the user sees? Ask them to export their own data from Settings.
              </li>
            </ul>
          </section>

          <div className="flex items-start gap-2.5 rounded-card border border-line bg-paper p-4 text-[12.5px] leading-5 text-muted">
            <CalendarClock aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <p>
              Dates and times on admin pages are shown in {ADMIN_TZ} (WAT). The user&apos;s own planner runs in{" "}
              {profile.timezone}.
            </p>
          </div>
          <div className="flex items-start gap-2.5 rounded-card border border-line bg-paper p-4 text-[12.5px] leading-5 text-muted">
            <CreditCard aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <p>
              {entitled
                ? "Payments for this account appear in the payment history above. "
                : "No active entitlement. "}
              Full payment records and webhook events are on the{" "}
              <Link href="/admin/payments" className="font-bold text-ink underline underline-offset-2">
                payments page
              </Link>
              .
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
