import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ReceiptText,
  RefreshCcw,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import { AdminNav, paymentTone, shortId, webhookTone } from "@/components/admin/AdminShared";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader, StatTile } from "@/components/ui/Layout";
import { formatMoneyMinor } from "@/lib/domain/access";
import { formatTimestampInZone } from "@/lib/domain/dates";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth";
import { getAdminProfileMap, type AdminWebhookEvent } from "@/server/services/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Payments — Admin",
  description: "Selar payments, checkout intents and webhook log.",
  robots: { index: false, follow: false },
};

const ADMIN_TZ = "Africa/Lagos";

interface PaymentRow {
  id: string;
  user_id: string | null;
  provider: string;
  provider_reference: string;
  provider_transaction_id: string | null;
  amount_minor: number | null;
  currency: string;
  status: string;
  paid_at: string | null;
  created_at: string;
}

interface IntentRow {
  id: string;
  user_id: string;
  product_key: string;
  provider: string;
  reference: string;
  status: string;
  created_at: string;
  completed_at: string | null;
}

interface WebhookRow extends AdminWebhookEvent {
  payload_hash: string;
}

function money(amountMinor: number | null, currency: string): string {
  if (amountMinor === null) return "—";
  return formatMoneyMinor(amountMinor, currency) ?? `${currency} ${(amountMinor / 100).toLocaleString()}`;
}

export default async function AdminPaymentsPage() {
  await requireAdmin();

  if (!isAdminConfigured()) {
    return (
      <div className="grid gap-6">
        <PageHeader eyebrow="Staff only" title="Payments" description="Selar payments, checkout intents and webhook log." />
        <AdminNav current="payments" />
        <Alert tone="warning" title="Admin data isn't connected on this deployment">
          Add <code className="font-bold">SUPABASE_SERVICE_ROLE_KEY</code> on the server to review payments.
        </Alert>
      </div>
    );
  }

  const admin = await createAdminClient();
  const [
    paidCountRes,
    refundedCountRes,
    failedPaymentsCountRes,
    pendingPaymentsCountRes,
    failedWebhookCountRes,
    receivedWebhookCountRes,
    ignoredWebhookCountRes,
    processedWebhookCountRes,
    paidRowsRes,
    paymentsRes,
    intentsRes,
    webhooksRes,
  ] = await Promise.all([
    admin.from("payments").select("id", { count: "exact", head: true }).eq("status", "paid"),
    admin.from("payments").select("id", { count: "exact", head: true }).eq("status", "refunded"),
    admin.from("payments").select("id", { count: "exact", head: true }).eq("status", "failed"),
    admin.from("payments").select("id", { count: "exact", head: true }).eq("status", "pending"),
    admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("status", "failed"),
    admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("status", "received"),
    admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("status", "ignored"),
    admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("status", "processed"),
    admin.from("payments").select("amount_minor, currency").eq("status", "paid").limit(5000),
    admin
      .from("payments")
      .select("id, user_id, provider, provider_reference, provider_transaction_id, amount_minor, currency, status, paid_at, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("payment_intents")
      .select("id, user_id, product_key, provider, reference, status, created_at, completed_at")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("webhook_events")
      .select("id, provider, event_id, event_type, payload_hash, status, error, received_at, processed_at")
      .order("received_at", { ascending: false })
      .limit(30),
  ]);

  const paidRows = (paidRowsRes.data ?? []) as { amount_minor: number | null; currency: string }[];
  const revenueByCurrency = new Map<string, number>();
  for (const row of paidRows) {
    if (row.amount_minor === null) continue;
    revenueByCurrency.set(row.currency, (revenueByCurrency.get(row.currency) ?? 0) + row.amount_minor);
  }
  const revenueLabel =
    revenueByCurrency.size === 0
      ? "—"
      : Array.from(revenueByCurrency.entries())
          .map(([currency, amount]) => formatMoneyMinor(amount, currency) ?? `${currency} ${(amount / 100).toLocaleString()}`)
          .join(" + ");

  const payments = (paymentsRes.data ?? []) as PaymentRow[];
  const intents = (intentsRes.data ?? []) as IntentRow[];
  const webhooks = (webhooksRes.data ?? []) as WebhookRow[];
  const profiles = await getAdminProfileMap([
    ...payments.map((row) => row.user_id),
    ...intents.map((row) => row.user_id),
  ]);

  const needsAttention = (failedWebhookCountRes.count ?? 0) + (receivedWebhookCountRes.count ?? 0);

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Staff only"
        title="Payments"
        description="Verified Selar payments, pending checkout intents and every webhook event we've received. Access is only granted after a signed payment webhook passes verification."
        actions={
          <Link href="/admin" className={buttonClasses("ghost", "md")}>
            Back to overview
          </Link>
        }
      />
      <AdminNav current="payments" />

      {needsAttention > 0 ? (
        <Alert tone="warning" title="Webhook follow-up may be needed">
          {failedWebhookCountRes.count ?? 0} failed and {receivedWebhookCountRes.count ?? 0} still-claimed webhook event
          {(failedWebhookCountRes.count ?? 0) + (receivedWebhookCountRes.count ?? 0) === 1 ? " is" : "s are"} in the log
          below. If a customer paid but shows as free, find their reference here and verify the event on Selar before
          granting access from their account page.
        </Alert>
      ) : null}

      <section aria-label="Payment totals" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label="Paid" value={paidCountRes.count ?? 0} hint={revenueLabel === "—" ? "No revenue recorded" : `Recorded revenue: ${revenueLabel}`} />
        <StatTile label="Refunded" value={refundedCountRes.count ?? 0} hint="Access revoked automatically" />
        <StatTile
          label="Pending / failed"
          value={(pendingPaymentsCountRes.count ?? 0) + (failedPaymentsCountRes.count ?? 0)}
          hint={`${pendingPaymentsCountRes.count ?? 0} pending · ${failedPaymentsCountRes.count ?? 0} failed`}
        />
        <StatTile
          label="Webhook events"
          value={(processedWebhookCountRes.count ?? 0) + (ignoredWebhookCountRes.count ?? 0) + needsAttention}
          hint={`${processedWebhookCountRes.count ?? 0} processed · ${ignoredWebhookCountRes.count ?? 0} ignored · ${needsAttention} needing attention`}
        />
      </section>

      {/* Payments */}
      <section aria-labelledby="admin-payments-table-heading" className="overflow-hidden rounded-card border border-line bg-paper">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <h2 id="admin-payments-table-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
            <ReceiptText aria-hidden className="h-4 w-4 text-muted" />
            Payments
          </h2>
          <span className="text-[12px] text-muted">Latest {payments.length} of {paidCountRes.count !== null ? "all" : "recorded"} payments</span>
        </div>
        {payments.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted sm:px-5">
            No payments yet. Completed Selar checkouts will appear here after their webhook is verified.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-sand/60 text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">
                  <th scope="col" className="px-4 py-2.5 sm:px-5">Reference</th>
                  <th scope="col" className="px-3 py-2.5">Customer</th>
                  <th scope="col" className="px-3 py-2.5">Amount</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5">Paid / created</th>
                  <th scope="col" className="px-4 py-2.5 sm:px-5">Provider</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => {
                  const profile = payment.user_id ? profiles.get(payment.user_id) : undefined;
                  return (
                    <tr key={payment.id} className="border-b border-line last:border-b-0">
                      <td className="px-4 py-3 sm:px-5">
                        <p className="font-mono text-[12px] font-bold text-ink">{payment.provider_reference}</p>
                        {payment.provider_transaction_id ? (
                          <p className="font-mono text-[11.5px] text-muted">txn {payment.provider_transaction_id}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3">
                        {payment.user_id ? (
                          <Link
                            href={`/admin/users/${payment.user_id}`}
                            className="font-bold text-ink underline-offset-2 hover:underline"
                          >
                            {profile?.display_name || profile?.email || shortId(payment.user_id)}
                          </Link>
                        ) : (
                          <span className="text-muted">No account linked</span>
                        )}
                        {profile ? <p className="text-[12px] text-muted">{profile.email}</p> : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-bold tabular-nums text-ink">
                        {money(payment.amount_minor, payment.currency)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={paymentTone(payment.status)}>{payment.status}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[12px] text-ink-soft">
                        {formatTimestampInZone(payment.paid_at ?? payment.created_at, ADMIN_TZ)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted sm:px-5">{payment.provider}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        {/* Checkout intents */}
        <section aria-labelledby="admin-intents-heading" className="overflow-hidden rounded-card border border-line bg-paper">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
            <h2 id="admin-intents-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <CreditCard aria-hidden className="h-4 w-4 text-muted" />
              Checkout intents
            </h2>
            <span className="text-[12px] text-muted">Latest {intents.length}</span>
          </div>
          <p className="border-b border-line bg-sand/40 px-4 py-2.5 text-[12px] leading-5 text-muted sm:px-5">
            Created when someone opens Selar checkout. An intent on its own never grants access.
          </p>
          {intents.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">No checkout intents yet.</p>
          ) : (
            <div className="max-h-[460px] overflow-auto">
              <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                <thead className="sticky top-0 z-10 bg-sand/95 backdrop-blur">
                  <tr className="border-b border-line text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">
                    <th scope="col" className="px-4 py-2.5 sm:px-5">Reference / user</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5">Created</th>
                    <th scope="col" className="px-4 py-2.5 sm:px-5">Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {intents.map((intent) => {
                    const profile = profiles.get(intent.user_id);
                    return (
                      <tr key={intent.id} className="border-b border-line last:border-b-0">
                        <td className="px-4 py-3 sm:px-5">
                          <p className="font-mono text-[12px] font-bold text-ink">{intent.reference}</p>
                          <Link
                            href={`/admin/users/${intent.user_id}`}
                            className="text-[12px] text-muted underline-offset-2 hover:text-ink hover:underline"
                          >
                            {profile?.email ?? shortId(intent.user_id)}
                          </Link>
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={intent.status === "completed" ? "success" : intent.status === "cancelled" || intent.status === "expired" ? "danger" : "warning"}>
                            {intent.status}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-[12px] text-ink-soft">
                          {formatTimestampInZone(intent.created_at, ADMIN_TZ)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted sm:px-5">
                          {intent.completed_at ? formatTimestampInZone(intent.completed_at, ADMIN_TZ) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Webhook events */}
        <section aria-labelledby="admin-webhooks-heading" className="overflow-hidden rounded-card border border-line bg-paper">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
            <h2 id="admin-webhooks-heading" className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <Webhook aria-hidden className="h-4 w-4 text-muted" />
              Webhook log
            </h2>
            <span className="text-[12px] text-muted">Latest {webhooks.length}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-sand/40 px-4 py-2.5 text-[12px] text-muted sm:px-5">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 aria-hidden className="h-3.5 w-3.5 text-success" />
              {(processedWebhookCountRes.count ?? 0)} processed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-muted" />
              {(ignoredWebhookCountRes.count ?? 0)} ignored
            </span>
            <span className="inline-flex items-center gap-1.5">
              <RefreshCcw aria-hidden className="h-3.5 w-3.5 text-warn" />
              {(receivedWebhookCountRes.count ?? 0)} received
            </span>
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle aria-hidden className="h-3.5 w-3.5 text-danger" />
              {(failedWebhookCountRes.count ?? 0)} failed
            </span>
          </div>
          {webhooks.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted sm:px-5">
              No webhook events received yet. Point your Selar webhook at <code className="font-bold">/api/webhooks/selar</code>.
            </p>
          ) : (
            <ul className="max-h-[460px] divide-y divide-line overflow-auto">
              {webhooks.map((event) => (
                <li key={event.id} className="grid gap-1.5 px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-all font-bold text-ink">{event.event_type || "(no event type)"}</p>
                      <p className="break-all font-mono text-[11.5px] text-muted">
                        {event.provider} · {event.event_id}
                      </p>
                    </div>
                    <Badge tone={webhookTone(event.status)}>{event.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
                    <span>Received {formatTimestampInZone(event.received_at, ADMIN_TZ)}</span>
                    {event.processed_at ? <span>Processed {formatTimestampInZone(event.processed_at, ADMIN_TZ)}</span> : null}
                  </div>
                  {event.error ? (
                    <p className="rounded-md bg-danger-soft px-2.5 py-1.5 text-[12px] leading-5 text-danger">{event.error}</p>
                  ) : null}
                  {event.payload_hash ? (
                    <p className="truncate font-mono text-[11px] text-muted/80" title={event.payload_hash}>
                      payload sha256 {event.payload_hash}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-sand/60 px-4 py-3.5">
        <p className="flex items-center gap-2 text-[13px] leading-5 text-ink-soft">
          <ShieldCheck aria-hidden className="h-4 w-4 shrink-0 text-ink" />
          Refunds sent from Selar revoke full access automatically when their webhook is verified. Manual grants and
          revocations live on each account page.
        </p>
        <Link href="/admin/users" className={buttonClasses("outline", "sm")}>
          Find a user
          <ArrowRight aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
