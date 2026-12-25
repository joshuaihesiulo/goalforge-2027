import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { buttonClasses } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-sand">
      <header className="border-b border-line bg-sand/95">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center px-5 sm:px-8">
          <Logo compact />
        </div>
      </header>
      <main id="main-content" className="flex flex-1 items-center justify-center px-5 py-16">
        <div className="w-full max-w-lg rounded-card border border-line bg-paper p-7 text-center sm:p-10">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-xl bg-gold-soft text-ink">
            <Compass aria-hidden className="h-6 w-6" />
          </span>
          <p className="eyebrow mt-5 text-muted">404</p>
          <h1 className="mt-2 font-heading text-2xl font-extrabold text-ink sm:text-3xl">
            That page isn&apos;t on the map
          </h1>
          <p className="mt-3 text-[15px] leading-7 text-muted">
            The link may have changed, or the item you were looking for may have been deleted. Your saved goals and
            plans are safe — head back to your planner and pick up where you left off.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Link href="/home" className={buttonClasses("primary", "md")}>
              <ArrowLeft aria-hidden className="h-4 w-4" />
              Back to your planner
            </Link>
            <Link href="/" className={buttonClasses("outline", "md")}>
              Home page
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
