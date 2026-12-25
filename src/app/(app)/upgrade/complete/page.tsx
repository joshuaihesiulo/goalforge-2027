import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react";
import { CheckoutStatusPoller } from "@/components/upgrade/CheckoutStatusPoller";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { requireProfile } from "@/server/auth";
import { getAccessContext } from "@/server/services/access";

export const metadata: Metadata = {
  title: "Confirming your payment",
  description: "Confirming your GOAL-FORCE 2027 full-access payment.",
  robots: { index: false, follow: false },
};

const REFERENCE_RE = /^gf_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function UpgradeCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  const { user } = await requireProfile();
  const query = await searchParams;
  const cookieStore = await cookies();
  const cookieRef = cookieStore.get("gf_checkout_ref")?.value ?? "";

  const candidates = [query.reference ?? "", cookieRef];
  const reference = candidates.find((value) => REFERENCE_RE.test(value)) ?? null;

  const access = await getAccessContext(user.id);

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <PageHeader
        eyebrow="One last step"
        title={access.entitled ? "Payment confirmed" : "Confirming your payment"}
        description="We only unlock full access after Selar confirms your payment to our server. Nothing else is needed from you."
        actions={
          <Link href="/upgrade" className={buttonClasses("ghost", "sm")}>
            <ArrowLeft aria-hidden className="h-4 w-4" />
            Upgrade page
          </Link>
        }
      />

      <CheckoutStatusPoller reference={reference} alreadyPaid={access.entitled} />

      {reference ? (
        <p className="flex items-start gap-2 rounded-xl border border-line bg-sand/60 px-4 py-3 text-[12px] leading-5 text-muted">
          <Lock aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
          <span>
            Checkout reference <code className="font-bold text-ink-soft">{reference}</code>. Keep this if you need to contact
            support about your payment.
          </span>
        </p>
      ) : null}

      <div className="flex items-start gap-2.5 rounded-card border border-line bg-paper p-4 text-[13px] leading-6 text-muted">
        <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
        <p>
          Payments are processed securely by Selar. We never see or store your card details. Refunds revoke full access
          automatically once Selar notifies us.
        </p>
      </div>
    </div>
  );
}
