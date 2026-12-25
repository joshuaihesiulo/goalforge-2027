import Link from "next/link";
import type { ReactNode } from "react";
import { GoalforgeMark, Logo } from "@/components/brand/Logo";

const POINTS = [
  "Clarify a goal into a clear, measurable outcome.",
  "Review and shape a practical action plan before it applies.",
  "Work from Today, Week and Month views that stay calm.",
  "Check in weekly, review monthly and adjust without guilt.",
];

/**
 * Split layout used by sign-in, sign-up and password recovery pages.
 * On mobile the brand panel collapses into a compact header strip.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh bg-sand lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-ink px-10 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-14">
        <div className="absolute -right-16 top-24 h-40 w-40 hatch-gold opacity-50" aria-hidden />
        <div>
          <Logo href="/" tone="light" />
        </div>

        <div className="relative max-w-md py-12">
          <p className="eyebrow text-gold">GOAL-FORCE 2027</p>
          <p className="mt-5 font-heading text-[38px] font-extrabold leading-[1.08] tracking-[-0.03em] text-white">
            Plan. Organise.
            <br />
            <span className="text-gold">Achieve.</span>
          </p>
          <ul className="mt-8 grid gap-3.5">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3 text-[15px] leading-6 text-white/80">
                <span aria-hidden className="mt-2 h-0.5 w-4 shrink-0 bg-gold" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-3 border-t border-white/15 pt-6">
          <GoalforgeMark className="h-9 w-9 shrink-0 text-gold" />
          <p className="text-[13px] leading-5 text-white/65">
            Your path may be irregular. Your progress can still be intentional.
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <main id="main-content" className="flex flex-col">
        <header className="flex items-center justify-between px-5 py-6 sm:px-8 lg:hidden">
          <Logo href="/" compact />
          <Link href="/" className="rounded-lg px-3 py-2 text-sm font-bold text-ink-soft hover:bg-sand-deep">
            Back home
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-2 sm:px-8 lg:py-12">
          <div className="w-full max-w-[420px]">
            <p className="eyebrow flex items-center gap-2 text-muted">
              <span aria-hidden className="h-0.5 w-5 bg-gold" />
              Your personal goal planner
            </p>
            <h1 className="mt-3 font-heading text-[30px] font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[34px]">
              {title}
            </h1>
            {subtitle ? <p className="mt-2.5 text-[15px] leading-6 text-muted text-wrap-pretty">{subtitle}</p> : null}
            <div className="mt-7">{children}</div>
            {footer ? <div className="mt-7 border-t border-line pt-5 text-sm text-muted">{footer}</div> : null}
          </div>
        </div>

        <footer className="px-5 pb-6 text-center text-xs text-muted sm:px-8">
          <Link href="/privacy" className="font-bold hover:text-ink">
            Privacy
          </Link>
          <span aria-hidden className="mx-2">
            ·
          </span>
          <Link href="/terms" className="font-bold hover:text-ink">
            Terms
          </Link>
        </footer>
      </main>
    </div>
  );
}
