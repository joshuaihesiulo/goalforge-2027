import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { buttonClasses } from "@/components/ui/Button";

export function MarketingHeader({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-sand/95 backdrop-blur">
      <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Logo compact />
        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
          <Link href="/#how-it-works" className="text-sm font-bold text-ink-soft transition-colors hover:text-ink">
            How it works
          </Link>
          <Link href="/#features" className="text-sm font-bold text-ink-soft transition-colors hover:text-ink">
            Features
          </Link>
          <Link href="/#pricing" className="text-sm font-bold text-ink-soft transition-colors hover:text-ink">
            Pricing
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          {signedIn ? (
            <Link href="/home" className={buttonClasses("primary", "sm")}>
              Open planner
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden rounded-lg px-3 py-2 text-sm font-bold text-ink transition-colors hover:bg-sand-deep sm:inline-flex"
              >
                Log in
              </Link>
              <Link href="/signup" className={buttonClasses("primary", "sm")}>
                Start free
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ supportEmail = "support@example.com" }: { supportEmail?: string }) {
  return (
    <footer className="border-t border-line bg-sand">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo compact />
            <p className="mt-3 text-sm leading-6 text-muted">
              Your personal goal planner. Set goals, build systems and track your progress — without the overwhelm.
            </p>
            <p className="mt-3 font-heading text-sm font-bold text-ink">Plan. Organise. Achieve.</p>
          </div>
          <div className="flex flex-wrap gap-x-12 gap-y-6 text-sm">
            <nav aria-label="Product" className="grid gap-2.5">
              <p className="eyebrow text-muted">Product</p>
              <Link href="/#how-it-works" className="font-bold text-ink-soft hover:text-ink">
                How it works
              </Link>
              <Link href="/#features" className="font-bold text-ink-soft hover:text-ink">
                Features
              </Link>
              <Link href="/#pricing" className="font-bold text-ink-soft hover:text-ink">
                Pricing
              </Link>
            </nav>
            <nav aria-label="Account" className="grid gap-2.5">
              <p className="eyebrow text-muted">Account</p>
              <Link href="/login" className="font-bold text-ink-soft hover:text-ink">
                Log in
              </Link>
              <Link href="/signup" className="font-bold text-ink-soft hover:text-ink">
                Create account
              </Link>
              <Link href="/upgrade" className="font-bold text-ink-soft hover:text-ink">
                Full access
              </Link>
            </nav>
            <nav aria-label="Legal & support" className="grid gap-2.5">
              <p className="eyebrow text-muted">Trust</p>
              <Link href="/privacy" className="font-bold text-ink-soft hover:text-ink">
                Privacy notice
              </Link>
              <Link href="/terms" className="font-bold text-ink-soft hover:text-ink">
                Terms of use
              </Link>
              <a href={`mailto:${supportEmail}`} className="inline-flex items-center gap-1.5 font-bold text-ink-soft hover:text-ink">
                <Mail aria-hidden className="h-3.5 w-3.5" />
                Support
              </a>
            </nav>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026–2027 GOAL-FORCE. The 2027 edition. Made for everyday goals.</p>
          <p>Your private goals and notes stay yours. They are never shown to administrators by default.</p>
        </div>
      </div>
    </footer>
  );
}
