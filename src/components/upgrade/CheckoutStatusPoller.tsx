"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";

type PollState = "checking" | "paid" | "cancelled" | "missing" | "auth" | "not_found" | "timeout" | "network";

interface StatusPayload {
  status: "created" | "completed" | "cancelled" | "expired";
  paid: boolean;
  ready: boolean;
}

const POLL_INTERVAL_MS = 3000;
const MAX_ATTEMPTS = 80; // ~4 minutes of patient checking

/**
 * Read-only status poller for the checkout return page. It asks the server
 * whether the verified Selar webhook has granted access yet — it never grants
 * anything itself.
 */
export function CheckoutStatusPoller({
  reference,
  alreadyPaid,
  sessionExpired,
}: {
  reference: string | null;
  alreadyPaid: boolean;
  sessionExpired?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<PollState>(() => {
    if (alreadyPaid) return "paid";
    if (!reference) return sessionExpired ? "auth" : "missing";
    return "checking";
  });
  const [elapsed, setElapsed] = useState(0);
  const attemptsRef = useRef(0);
  const startedAtRef = useRef(0);
  const stoppedRef = useRef(alreadyPaid);

  const check = useCallback(async () => {
    if (!reference || stoppedRef.current) return;
    attemptsRef.current += 1;
    try {
      const response = await fetch(`/api/checkout/status?reference=${encodeURIComponent(reference)}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (response.status === 401) {
        stoppedRef.current = true;
        setState("auth");
        return;
      }
      if (response.status === 404) {
        stoppedRef.current = true;
        setState("not_found");
        return;
      }
      if (!response.ok) {
        throw new Error(`status_${response.status}`);
      }
      const payload = (await response.json()) as StatusPayload;
      if (payload.paid || payload.status === "completed") {
        stoppedRef.current = true;
        setState("paid");
        router.refresh();
        return;
      }
      if (payload.status === "cancelled" || payload.status === "expired") {
        stoppedRef.current = true;
        setState("cancelled");
        return;
      }
      if (attemptsRef.current >= MAX_ATTEMPTS) {
        stoppedRef.current = true;
        setState("timeout");
      }
    } catch {
      // Transient network errors are tolerated while there is time left.
      if (attemptsRef.current >= MAX_ATTEMPTS) {
        stoppedRef.current = true;
        setState("network");
      }
    }
  }, [reference, router]);

  useEffect(() => {
    let cancelled = false;
    let interval: number | undefined;
    let ticker: number | undefined;
    queueMicrotask(() => {
      if (cancelled) return;
      if (alreadyPaid) {
        setState("paid");
        stoppedRef.current = true;
        return;
      }
      if (!reference || sessionExpired) {
        setState(sessionExpired ? "auth" : "missing");
        return;
      }
      stoppedRef.current = false;
      attemptsRef.current = 0;
      startedAtRef.current = Date.now();
      setState("checking");
      void check();
      interval = window.setInterval(() => {
        if (!stoppedRef.current) void check();
      }, POLL_INTERVAL_MS);
      ticker = window.setInterval(() => {
        if (!stoppedRef.current) {
          setElapsed(Math.floor((Date.now() - (startedAtRef.current || Date.now())) / 1000));
        }
      }, 1000);
    });
    return () => {
      cancelled = true;
      stoppedRef.current = true;
      if (interval !== undefined) window.clearInterval(interval);
      if (ticker !== undefined) window.clearInterval(ticker);
    };
  }, [reference, alreadyPaid, sessionExpired, check]);

  function retry() {
    if (!reference) return;
    stoppedRef.current = false;
    attemptsRef.current = 0;
    startedAtRef.current = Date.now();
    setElapsed(0);
    setState("checking");
    void check();
  }

  if (state === "paid") {
    return (
      <div className="grid gap-4">
        <div className="flex items-start gap-3 rounded-card border border-success/30 bg-success-soft/60 p-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-success text-white">
            <CheckCircle2 aria-hidden className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-heading text-xl font-extrabold text-success">You&apos;re in — full access is active.</h2>
            <p className="mt-1 text-sm leading-6 text-ink-soft">
              Your payment was verified on our server and the 2027 edition is unlocked for this account. Unlimited active
              goals, the AI Guide, AI review summaries, more AI plans and email reminders are ready to use.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/home" className={buttonClasses("primary", "md")}>
            Go to your dashboard
            <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
          <Link href="/goals/new" className={buttonClasses("outline", "md")}>
            Create a goal
          </Link>
          <Link href="/settings" className={buttonClasses("ghost", "md")}>
            View plan in settings
          </Link>
        </div>
        <p className="text-[12.5px] leading-5 text-muted">
          A payment notification will appear in your inbox. Keep your Selar receipt for your records.
        </p>
      </div>
    );
  }

  if (state === "checking") {
    return (
      <div className="grid gap-4">
        <div className="flex items-start gap-3 rounded-card border border-line bg-paper p-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold-soft text-ink">
            <Loader2 aria-hidden className="h-5 w-5 animate-spin" />
          </span>
          <div>
            <h2 className="font-heading text-xl font-extrabold text-ink">Confirming your payment…</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              We&apos;re waiting for Selar&apos;s verified payment notification to reach our server. This page checks
              automatically — you can leave it open.
            </p>
            <p role="status" aria-live="polite" className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-ink-soft">
              <Clock aria-hidden className="h-3.5 w-3.5" />
              Checking… {elapsed > 0 ? `${elapsed}s elapsed` : "just now"}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-xl border border-line bg-sand/70 px-4 py-3 text-[13px] leading-6 text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
          <p>
            Access is only unlocked by a signed payment notification verified on our server. This page can&apos;t grant
            access by itself, even if the URL is edited. If you haven&apos;t finished paying on Selar, you can{" "}
            <Link href="/upgrade" className="font-bold text-ink underline underline-offset-2">
              return to the upgrade page
            </Link>
            .
          </p>
        </div>
      </div>
    );
  }

  if (state === "cancelled") {
    return (
      <div className="grid gap-4">
        <Alert tone="warning" title="This checkout wasn't completed">
          Selar reported that this checkout was cancelled or expired, so access hasn&apos;t been unlocked. You can start a
          fresh checkout whenever you&apos;re ready.
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Link href="/upgrade" className={buttonClasses("primary", "md")}>
            Try again on the upgrade page
          </Link>
          <Link href="/home" className={buttonClasses("outline", "md")}>
            Back to your dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (state === "timeout" || state === "network") {
    return (
      <div className="grid gap-4">
        <Alert tone="warning" title="Still waiting for confirmation">
          {state === "network"
            ? "We couldn't reach the server to check your payment status. Your connection may have dropped."
            : "Selar's payment notification hasn't arrived yet. Sometimes this takes a little longer — your payment is not lost."}{" "}
          Check again in a moment. If you were charged and access still doesn&apos;t appear after a few minutes, contact
          support with your checkout reference.
        </Alert>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={retry} className={buttonClasses("primary", "md")}>
            <RefreshCw aria-hidden className="h-4 w-4" />
            Check again
          </button>
          <Link href="/upgrade" className={buttonClasses("outline", "md")}>
            Back to upgrade
          </Link>
          <Link href="/home" className={buttonClasses("ghost", "md")}>
            Go to dashboard
          </Link>
        </div>
        <p className="text-[12.5px] leading-5 text-muted">
          Once the payment notification is verified, access unlocks on this account automatically — even if you close this
          page.
        </p>
      </div>
    );
  }

  if (state === "auth") {
    return (
      <div className="grid gap-4">
        <Alert tone="warning" title="Please log in again">
          We couldn&apos;t confirm which account this checkout belongs to because your session has ended. Log in with the
          account you paid with and open the upgrade page — access unlocks as soon as the payment is verified.
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Link href="/login?next=/upgrade" className={buttonClasses("primary", "md")}>
            Log in
          </Link>
          <Link href="/upgrade" className={buttonClasses("outline", "md")}>
            Go to upgrade
          </Link>
        </div>
      </div>
    );
  }

  // missing / not_found
  return (
    <div className="grid gap-4">
      <Alert tone="info" title="Nothing to confirm here yet">
        {state === "not_found"
          ? "We couldn't find a checkout with that reference on this account. If you've just paid, open the upgrade page to see your current access."
          : "This page shows the confirmation for a checkout started in this browser. If you've just paid, open the upgrade page — full access appears there as soon as Selar's payment notification is verified."}
      </Alert>
      <div className="flex flex-wrap gap-2">
        <Link href="/upgrade" className={buttonClasses("primary", "md")}>
          Open upgrade page
        </Link>
        <Link href="/settings" className={buttonClasses("outline", "md")}>
          Check my plan in settings
        </Link>
        <Link href="/home" className={buttonClasses("ghost", "md")}>
          <TriangleAlert aria-hidden className="h-4 w-4" />
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
