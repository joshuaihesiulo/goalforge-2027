import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BellRing,
  CheckCircle2,
  CircleAlert,
  CreditCard,
  Gem,
  Mail,
  ScrollText,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  Webhook,
} from "lucide-react";
import {
  AdminNav,
  auditActionLabel,
  auditTone,
  metadataSummary,
  paymentTone,
  shortId,
  webhookTone,
} from "@/components/admin/AdminShared";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader, StatTile } from "@/components/ui/Layout";
import { formatMoneyMinor } from "@/lib/domain/access";
import { formatTimestampInZone } from "@/lib/domain/dates";
import { getServerEnv } from "@/lib/env";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth";
import { getAppSettings } from "@/server/services/access";
import { getAdminProfileMap, type AdminWebhookEvent } from "@/server/services/admin";
import { isEmailConfigured } from "@/server/services/email";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin overview",
  description: "Account, payment and system health for GOAL-FORCE.",
  robots: { index: false, follow: false },
};

const ADMIN_TZ = "Africa/Lagos";

interface AuditRow {
  id: string;
  actor_id: string | null;
  action: string;
  target_user_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

interface RecentPayment {
  id: string;
  user_id: string | null;
  provider_reference: string;
  amount_minor: number | null;
  currency: string;
  status: string;
  created_at: string;
  paid_at: string | null;
}

export default async function AdminOverviewPage() {
  await requireAdmin();

  if (!isAdminConfigured()) {
    return (
      <div className="grid gap-6">
        <PageHeader eyebrow="Staff only" title="Admin overview" description="Manage accounts, payments and system settings." />
        <AdminNav current="overview" />
        <Alert tone="warning" title="Admin data isn't connected on this deployment">
          Add <code className="font-bold">SUPABASE_SERVICE_ROLE_KEY</code> to the server environment so admin tools can
          read aggregate account and payment data. No private notes or check-ins are ever exposed here.
        </Alert>
      </div>
    );
  }

  const admin = await createAdminClient();

  const [
    usersCount,
    onboardedCount,
    activeEntitlementsCount,
    paidPaymentsCount,
    refundedPaymentsCount,
    pendingWebhooksCount,
    failedWebhooksCount,
    paymentsRes,
    auditRes,
    webhooksRes,
    settings,
  ] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("profiles").select("id", { count: "exact", head: true }).not("onboarded_at", "is", null),
    admin.from("entitlements").select("id", { count: "exact", head: true }).eq("status", "active"),
    admin.from("payments").select("id", { count: "exact", head: true }).eq("status", "paid"),
    admin.from("payments").select("id", { count: "exact", head: true }).eq("status", "refunded"),
    admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("status", "received"),
    admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("status", "failed"),
    admin
      .from("payments")
      .select("id, user_id, provider_reference, amount_minor, currency, status, created_at, paid_at")
      .order("created_at", { ascending: false })
      .limit(6),
    admin.from("admin_audit_events").select("*").order("created_at", { ascending: false }).limit(8),
    admin
      .from("webhook_events")
      .select("id, provider, event_id, event_type, status, error, received_at, processed_at")
      .order("received_at", { ascending: false })
      .limit(5),
    getAppSettings(),
  ]);

  const recentPayments = (paymentsRes.data ?? []) as RecentPayment[];
  const auditRows = (auditRes.data ?? []) as AuditRow[];
  const recentWebhooks = (webhooksRes.data ?? []) as AdminWebhookEvent[];
  const profiles = await getAdminProfileMap([
    ...recentPayments.map((payment) => payment.user_id),
    ...auditRows.map((row) => row.actor_id),
    ...auditRows.map((row) => row.target_user_id),
  ]);

  const env = getServerEnv();
  const emailConfigured = isEmailConfigured();
  const integrations = [
    {
      name: "Supabase database & auth",
      ok: true,
      detail: "Connected with the service role for admin reads.",
    },
    {
      name: "Gemini AI provider",
      ok: Boolean(env.geminiApiKey),
      detail: env.geminiApiKey ? `Model: ${env.geminiModel}` : "Set GEMINI_API_KEY on the server.",
    },
    {
      name: "Resend email",
      ok: emailConfigured,
      detail: emailConfigured ? `Sending from ${env.emailFrom}` : "Set RESEND_API_KEY and EMAIL_FROM.",
    },
    {
      name: "Selar checkout link",
      ok: Boolean(env.selarCheckoutUrl),
      detail: env.selarCheckoutUrl ? "Checkout button enabled on /upgrade." : "Set SELAR_CHECKOUT_URL.",
    },
    {
      name: "Selar webhook secret",
      ok: Boolean(env.selarWebhookSecret),
      detail: env.selarWebhookSecret
        ? "Payments are verified before access is granted."
        : "Set SELAR_WEBHOOK_SECRET. Without it, payments can't be verified.",
    },
    {
      name: "Reminder cron",
      ok: Boolean(env.cronSecret),
      detail: env.cronSecret ? "Hourly cron endpoint is protected." : "Set CRON_SECRET for /api/cron/reminders.",
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Staff only"
        title="Admin overview"
        description="Account, payment and system health at a glance. Private goals, notes, check-ins and AI conversations are never shown in admin."
        actions={
          <>
            <Link href="/admin/users" className={buttonClasses("primary", "md")}>
              <Users aria-hidden className="h-4 w-4" />
              Manage users
            </Link>
            <Link href="/admin/analytics" className={buttonClasses("outline", "md")}>
              <Activity aria-hidden className="h-4 w-4" />
              Analytics
            </Link>
            <Link href="/admin/settings" className={buttonClasses("outline", "md")}>
              <ShieldCheck aria-hidden className="h-4 w-4" />
              Plan settings
            </Link>
          </>
        }
      />
      <AdminNav current="overview" />

      {(pendingWebhooksCount.count ?? 0) > 0 || (failedWebhooksCount.count ?? 0) > 0 ? (
        <Alert
          tone="warning"
          title="Webhooks need attention"
          action={
            <Link href="/admin/payments" className={buttonClasses("outline", "sm")}>
              Review webhooks
            </Link>
          }
        >
          {failedWebhooksCount.count ?? 0} failed and {pendingWebhooksCount.count ?? 0} received-but-unprocessed Selar webhook
          event{(failedWebhooksCount.count ?? 0) + (pendingWebhooksCount.count ?? 0) === 1 ? "" : "s"} found. Check the
          payments page for details.
        </Alert>
      ) : null}

      <section aria-label="Key totals" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile
          label="Users"
          value={usersCount.count ?? 0}
          hint={`${onboardedCount.count ?? 0} finished onboarding`}
        />
        <StatTile
          label="Full access"
          value={activeEntitlementsCount.count ?? 0}
          hint="Active entitlements"
        />
        <StatTile
          label="Paid payments"
          value={paidPaymentsCount.count ?? 0}
          hint={refundedPaymentsCount.count ? `${refundedPaymentsCount.count} refunded` : "No refunds recorded"}
        />
        <StatTile
          label="Edition"
          value={settings.edition.year}
          hint={`${settings.edition.title} · ${settings.edition.productKey}`}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] xl:items-start">
        <div className="grid gap-6">
          {/* Recent payments */}
          <section aria-labelledby="admin-recent-payments" className="rounded-card border border-line bg-paper">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <h2 id="admin-recent-payments" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <CreditCard aria-hidden className="h-4 w-4 text-muted" />
                Recent payments
              </h2>
              <Link href="/admin/payments" className="inline-flex items-center gap-1 text-[13px] font-bold text-ink underline-offset-2 hover:underline">
                All payments
                <ArrowRight aria-hidden className="h-3.5 w-3.5" />
              </Link>
            </div>
            {recentPayments.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">No payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-sand/60 text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">
                      <th scope="col" className="px-4 py-2.5 sm:px-5">Customer</th>
                      <th scope="col" className="px-3 py-2.5">Amount</th>
                      <th scope="col" className="px-3 py-2.5">Status</th>
                      <th scope="col" className="px-4 py-2.5 sm:px-5">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentPayments.map((payment) => {
                      const profile = payment.user_id ? profiles.get(payment.user_id) : undefined;
                      return (
                        <tr key={payment.id} className="border-b border-line last:border-b-0">
                          <td className="px-4 py-3 sm:px-5">
                            <p className="font-bold text-ink">{profile?.display_name || "Unknown user"}</p>
                            <p className="text-[12px] text-muted">
                              {profile?.email ?? (payment.user_id ? shortId(payment.user_id) : "No account linked")}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-bold tabular-nums text-ink">
                            {payment.amount_minor === null
                              ? "—"
                              : (formatMoneyMinor(payment.amount_minor, payment.currency) ?? `₦${(payment.amount_minor / 100).toLocaleString()}`)}
                          </td>
                          <td className="px-3 py-3">
                            <Badge tone={paymentTone(payment.status)}>{payment.status}</Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted sm:px-5">
                            {formatTimestampInZone(payment.paid_at ?? payment.created_at, ADMIN_TZ)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Recent webhook events */}
          <section aria-labelledby="admin-recent-webhooks" className="rounded-card border border-line bg-paper">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <h2 id="admin-recent-webhooks" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <Webhook aria-hidden className="h-4 w-4 text-muted" />
                Recent Selar webhooks
              </h2>
              <Link href="/admin/payments" className="inline-flex items-center gap-1 text-[13px] font-bold text-ink underline-offset-2 hover:underline">
                Webhook log
                <ArrowRight aria-hidden className="h-3.5 w-3.5" />
              </Link>
            </div>
            {recentWebhooks.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">No webhook events received yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {recentWebhooks.map((event) => (
                  <li key={event.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 sm:px-5">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink">{event.event_type || "(no event type)"}</p>
                      <p className="truncate text-[12px] text-muted">
                        <span className="font-bold text-ink-soft">{event.provider}</span> · {event.event_id}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge tone={webhookTone(event.status)}>{event.status}</Badge>
                      <span className="text-[11.5px] text-muted">{formatTimestampInZone(event.received_at, ADMIN_TZ)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Audit log */}
          <section aria-labelledby="admin-recent-audit" className="rounded-card border border-line bg-paper">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <h2 id="admin-recent-audit" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
                <ScrollText aria-hidden className="h-4 w-4 text-muted" />
                Recent admin actions
              </h2>
              <span className="text-[12px] text-muted">Newest first</span>
            </div>
            {auditRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">No admin actions recorded yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {auditRows.map((event) => {
                  const actor = event.actor_id ? profiles.get(event.actor_id) : undefined;
                  const target = event.target_user_id ? profiles.get(event.target_user_id) : undefined;
                  return (
                    <li key={event.id} className="grid gap-1 px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={auditTone(event.action)}>{auditActionLabel(event.action)}</Badge>
                          {event.target_user_id ? (
                            <Link
                              href={`/admin/users/${event.target_user_id}`}
                              className="text-[13px] font-bold text-ink underline-offset-2 hover:underline"
                            >
                              {target?.email ?? target?.display_name ?? shortId(event.target_user_id)}
                            </Link>
                          ) : (
                            <span className="text-[13px] text-muted">App-wide settings</span>
                          )}
                        </div>
                        <span className="text-[11.5px] text-muted">{formatTimestampInZone(event.created_at, ADMIN_TZ)}</span>
                      </div>
                      <p className="text-[12px] text-muted">
                        by {actor?.email ?? actor?.display_name ?? "System"} ·{" "}
                        <span className="font-mono text-[11.5px] break-all text-ink-soft">{metadataSummary(event.metadata)}</span>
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
          {/* Integrations */}
          <section aria-labelledby="admin-integrations" className="rounded-card border border-line bg-paper p-5">
            <h2 id="admin-integrations" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <Activity aria-hidden className="h-4 w-4 text-muted" />
              System health
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-muted">
              Environment-level integrations. Secrets are never displayed — only whether each one is present.
            </p>
            <ul className="mt-4 grid gap-3">
              {integrations.map((item) => (
                <li key={item.name} className="flex items-start gap-2.5">
                  {item.ok ? (
                    <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  ) : (
                    <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                  )}
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-bold text-ink">
                      {item.name}
                      {item.ok ? null : <Badge tone="warning">Not set</Badge>}
                    </p>
                    <p className="text-[12px] leading-5 text-muted">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Pricing snapshot */}
          <section aria-labelledby="admin-edition" className="rounded-card border border-line bg-paper p-5">
            <h2 id="admin-edition" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <Gem aria-hidden className="h-4 w-4 text-muted" />
              Edition &amp; price
            </h2>
            <dl className="mt-3 grid gap-2 text-[13px]">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">Title</dt>
                <dd className="font-bold text-ink">{settings.edition.title}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">Product key</dt>
                <dd className="font-mono text-[12px] font-bold text-ink">{settings.edition.productKey}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">Price</dt>
                <dd className="font-bold text-ink">
                  {settings.edition.priceMinor === null
                    ? env.publicEditionPrice || "Not set (shows at checkout)"
                    : (formatMoneyMinor(settings.edition.priceMinor, settings.edition.currency) ?? "Not set")}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">Currency</dt>
                <dd className="font-bold text-ink">{settings.edition.currency}</dd>
              </div>
            </dl>
            <Link href="/admin/settings" className={buttonClasses("outline", "sm", "mt-4 w-full")}>
              Edit edition &amp; plan limits
            </Link>
          </section>

          {/* Quick links */}
          <nav aria-label="Admin shortcuts" className="grid gap-2 rounded-card border border-line bg-sand/60 p-4">
            <p className="eyebrow text-muted">Shortcuts</p>
            <Link href="/admin/users" className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-[13.5px] font-bold text-ink hover:bg-paper">
              <span className="flex items-center gap-2"><Users aria-hidden className="h-4 w-4 text-muted" /> All users</span>
              <ArrowRight aria-hidden className="h-3.5 w-3.5 text-muted" />
            </Link>
            <Link href="/admin/payments" className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-[13.5px] font-bold text-ink hover:bg-paper">
              <span className="flex items-center gap-2"><CreditCard aria-hidden className="h-4 w-4 text-muted" /> Payments &amp; webhooks</span>
              <ArrowRight aria-hidden className="h-3.5 w-3.5 text-muted" />
            </Link>
            <Link href="/admin/settings" className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-[13.5px] font-bold text-ink hover:bg-paper">
              <span className="flex items-center gap-2"><Sparkles aria-hidden className="h-4 w-4 text-muted" /> Plan limits &amp; edition</span>
              <ArrowRight aria-hidden className="h-3.5 w-3.5 text-muted" />
            </Link>
            <p className="mt-1 flex items-start gap-2 px-2 text-[12px] leading-5 text-muted">
              <ShieldCheck aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
              Admin views only show account, billing and usage metadata. Private notes, check-ins and AI messages stay
              unreadable to staff by default.
            </p>
          </nav>

          <div className="flex items-start gap-2.5 rounded-card border border-line bg-paper p-4 text-[12.5px] leading-5 text-muted">
            <UserRound aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <div className="grid gap-2">
              <p>Looking to update your own reminders or export your data?</p>
              <div className="flex flex-wrap gap-2">
                <Link href="/settings" className={buttonClasses("ghost", "sm")}>
                  <BellRing aria-hidden className="h-3.5 w-3.5" />
                  My settings
                </Link>
                <Link href="/home" className={buttonClasses("ghost", "sm")}>
                  <Mail aria-hidden className="h-3.5 w-3.5" />
                  Back to app
                </Link>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
