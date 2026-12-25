"use client";

import Link from "next/link";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-sand px-5 py-16">
      <main id="main-content" className="w-full max-w-lg rounded-card border border-line bg-paper p-7 text-center sm:p-10">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-xl bg-danger-soft text-danger">
          <TriangleAlert aria-hidden className="h-6 w-6" />
        </span>
        <p className="eyebrow mt-5 text-muted">Something went wrong</p>
        <h1 className="mt-2 font-heading text-2xl font-extrabold text-ink">
          We couldn&apos;t load this page
        </h1>
        <p className="mt-3 text-[15px] leading-7 text-muted">
          This looks like a temporary hiccup. Your saved goals, plans and reviews are not affected. Try again, or head
          back to your planner.
        </p>
        {error.digest ? (
          <p className="mt-3 text-[12px] text-muted">Reference: <code>{error.digest}</code></p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={reset} className={buttonClasses("primary", "md")}>
            <RotateCcw aria-hidden className="h-4 w-4" />
            Try again
          </button>
          <Link href="/home" className={buttonClasses("outline", "md")}>
            Back to your planner
          </Link>
        </div>
      </main>
    </div>
  );
}
