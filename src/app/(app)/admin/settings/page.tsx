import type { Metadata } from "next";
import { DatabaseZap, Info, ShieldCheck } from "lucide-react";
import { AdminSettingsForm } from "@/components/admin/AdminSettingsForm";
import { AdminNav } from "@/components/admin/AdminShared";
import { Alert } from "@/components/ui/Alert";
import { PageHeader } from "@/components/ui/Layout";
import { getServerEnv } from "@/lib/env";
import { isAdminConfigured } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth";
import { getAppSettings } from "@/server/services/access";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings — Admin",
  description: "Configure edition pricing and plan limits.",
  robots: { index: false, follow: false },
};

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await getAppSettings();
  const env = getServerEnv();

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Staff only"
        title="Plan settings"
        description="Configure the edition title, price and the limits applied to free and full-access accounts. Changes apply immediately and are written to the admin audit log."
      />
      <AdminNav current="settings" />

      {!isAdminConfigured() ? (
        <Alert tone="warning" title="Settings storage isn't connected on this deployment">
          Add <code className="font-bold">SUPABASE_SERVICE_ROLE_KEY</code> on the server to save settings. The form below
          shows the default limits the app falls back to.
        </Alert>
      ) : null}

      <AdminSettingsForm initial={settings} />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-card border border-line bg-paper p-5">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink">
            <Info aria-hidden className="h-4 w-4 text-muted" />
            How limits are applied
          </h2>
          <ul className="mt-3 grid gap-2 text-[13px] leading-6 text-ink-soft">
            <li className="flex gap-2">
              <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-strong" />
              <span><strong className="font-bold text-ink">Blank = unlimited.</strong> Leave a field empty for no cap on that limit. Set <strong className="font-bold text-ink">0</strong> to switch an AI feature off for that plan (it shows as &ldquo;Not included&rdquo; on the upgrade page).</span>
            </li>
            <li className="flex gap-2">
              <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-strong" />
              <span><strong className="font-bold text-ink">Per-account overrides win.</strong> AI daily/monthly overrides set on a user&apos;s account page take priority over these plan defaults.</span>
            </li>
            <li className="flex gap-2">
              <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-strong" />
              <span><strong className="font-bold text-ink">Usage windows use the user&apos;s time zone.</strong> Daily limits reset at midnight and monthly limits at the start of the month in the user&apos;s own time zone.</span>
            </li>
            <li className="flex gap-2">
              <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-strong" />
              <span><strong className="font-bold text-ink">Email reminders</strong> only send when both the plan checkbox is on, the user has email reminders enabled in Settings and the deployment has Resend configured.</span>
            </li>
          </ul>
        </section>

        <section className="rounded-card border border-line bg-paper p-5">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink">
            <DatabaseZap aria-hidden className="h-4 w-4 text-muted" />
            Environment-level configuration
          </h2>
          <p className="mt-1.5 text-[13px] leading-5 text-muted">
            These live in server environment variables and can&apos;t be changed from admin. Values are never shown.
          </p>
          <dl className="mt-3 grid gap-2 text-[13px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Checkout link (SELAR_CHECKOUT_URL)</dt>
              <dd className="font-bold text-ink">{env.selarCheckoutUrl ? "Configured" : "Not set"}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Webhook secret (SELAR_WEBHOOK_SECRET)</dt>
              <dd className="font-bold text-ink">{env.selarWebhookSecret ? "Configured" : "Not set"}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">AI provider key (GEMINI_API_KEY)</dt>
              <dd className="font-bold text-ink">{env.geminiApiKey ? `Configured (${env.geminiModel})` : "Not set"}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Email delivery (RESEND_API_KEY)</dt>
              <dd className="font-bold text-ink">{env.resendApiKey && env.emailFrom ? "Configured" : "Not set"}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Cron protection (CRON_SECRET)</dt>
              <dd className="font-bold text-ink">{env.cronSecret ? "Configured" : "Not set"}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Public fallback price (NEXT_PUBLIC_EDITION_PRICE)</dt>
              <dd className="font-bold text-ink">{env.publicEditionPrice || "Not set"}</dd>
            </div>
          </dl>
          <p className="mt-3.5 flex items-start gap-2 border-t border-line pt-3 text-[12px] leading-5 text-muted">
            <ShieldCheck aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
            Changing the product key after launch would orphan existing entitlements. Only change it before accepting
            live payments.
          </p>
        </section>
      </div>
    </div>
  );
}
