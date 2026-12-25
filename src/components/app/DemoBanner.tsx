import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/lib/demo/seed";

/** Visible only in keyless local demo mode. */
export function DemoBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      role="status"
      className="border-b border-gold/40 bg-gold-soft px-4 py-2 text-[12.5px] leading-5 text-ink"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
        <span className="inline-flex items-center gap-1.5 font-bold">
          <FlaskConical aria-hidden className="h-3.5 w-3.5" />
          Local demo mode
        </span>
        <span className="text-ink-soft">
          {compact ? (
            <>
              Demo login: <strong className="font-mono">{DEMO_EMAIL}</strong> /{" "}
              <strong className="font-mono">{DEMO_PASSWORD}</strong>
            </>
          ) : (
            <>
              AI, payments and reminders run locally with sample data — no API keys needed. Sign in with{" "}
              <strong className="font-mono">{DEMO_EMAIL}</strong> /{" "}
              <strong className="font-mono">{DEMO_PASSWORD}</strong>. Set{" "}
              <code className="font-mono">GOALFORGE_DEMO=0</code> to use real services.
            </>
          )}
        </span>
        <Link href="/login" className="font-bold underline underline-offset-2">
          Sign in
        </Link>
      </div>
    </div>
  );
}
