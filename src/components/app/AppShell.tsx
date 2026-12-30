"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import {
  Bell,
  CalendarDays,
  CalendarRange,
  Gem,
  Home,
  ListChecks,
  LogOut,
  Menu,
  NotebookPen,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { initials } from "@/lib/format";
import { signOutAction } from "@/server/actions/auth";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
}

const PRIMARY_NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/home", label: "Home", icon: Home },
      { href: "/goals", label: "My Goals", icon: Target },
      { href: "/guide", label: "AI Guide", icon: Sparkles },
    ],
  },
  {
    title: "My Plan",
    items: [
      { href: "/breakdown", label: "Targets & to-do", icon: ListChecks },
      { href: "/today", label: "Today", icon: Sun },
      { href: "/week", label: "Week", icon: CalendarDays },
      { href: "/month", label: "Month", icon: CalendarRange },
    ],
  },
  {
    title: "Progress",
    items: [
      { href: "/reviews", label: "Weekly check-in", icon: NotebookPen },
      { href: "/reviews/monthly", label: "Monthly review", icon: CalendarRange },
    ],
  },
];

const MOBILE_TABS: NavItem[] = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/today", label: "Today", icon: Sun },
  { href: "/reviews", label: "Reviews", icon: NotebookPen },
  { href: "/guide", label: "Guide", icon: Sparkles },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export interface ShellProfile {
  displayName: string;
  email: string;
  role: string;
  timezone: string;
}

export function AppShell({
  profile,
  tier,
  editionTitle,
  unreadCount,
  children,
}: {
  profile: ShellProfile;
  tier: "free" | "paid";
  editionTitle: string;
  unreadCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname() || "/home";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const isPaid = tier === "paid";

  const moreLinks: NavItem[] = [
    { href: "/notifications", label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ""}`, icon: Bell },
    { href: "/settings", label: "Settings", icon: Settings },
    { href: "/upgrade", label: isPaid ? "Full access" : "Unlock full access", icon: Gem },
    ...(profile.role === "admin" ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }] : []),
  ];

  return (
    <div className="min-h-dvh bg-sand">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-paper lg:flex">
        <div className="flex h-[68px] items-center border-b border-line px-5">
          <Logo href="/home" compact />
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-5">
          {PRIMARY_NAV.map((group) => (
            <div key={group.title} className="mb-5">
              <p className="px-3 pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{group.title}</p>
              <ul className="grid gap-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        prefetch
                        aria-current={active ? "page" : undefined}
                        className={clsx(
                          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14.5px] font-bold transition-colors",
                          active ? "bg-ink text-white" : "text-ink-soft hover:bg-sand hover:text-ink",
                        )}
                      >
                        <Icon aria-hidden className={clsx("h-[18px] w-[18px] shrink-0", active ? "text-gold" : "text-muted")} />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          <div className="mb-5 border-t border-line pt-4">
            <p className="px-3 pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Account</p>
            <ul className="grid gap-0.5">
              <li>
                <Link
                  href="/notifications"
                  aria-current={isActive(pathname, "/notifications") ? "page" : undefined}
                  className={clsx(
                    "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-[14.5px] font-bold transition-colors",
                    isActive(pathname, "/notifications") ? "bg-ink text-white" : "text-ink-soft hover:bg-sand hover:text-ink",
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Bell aria-hidden className={clsx("h-[18px] w-[18px]", isActive(pathname, "/notifications") ? "text-gold" : "text-muted")} />
                    Notifications
                  </span>
                  {unreadCount > 0 ? (
                    <span className="grid min-w-5 place-items-center rounded-full bg-gold px-1.5 py-0.5 text-[11px] font-extrabold leading-4 text-ink">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  ) : null}
                </Link>
              </li>
              <li>
                <Link
                  href="/settings"
                  aria-current={isActive(pathname, "/settings") ? "page" : undefined}
                  className={clsx(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14.5px] font-bold transition-colors",
                    isActive(pathname, "/settings") ? "bg-ink text-white" : "text-ink-soft hover:bg-sand hover:text-ink",
                  )}
                >
                  <Settings aria-hidden className={clsx("h-[18px] w-[18px]", isActive(pathname, "/settings") ? "text-gold" : "text-muted")} />
                  Settings
                </Link>
              </li>
              {profile.role === "admin" ? (
                <li>
                  <Link
                    href="/admin"
                    aria-current={isActive(pathname, "/admin") ? "page" : undefined}
                    className={clsx(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14.5px] font-bold transition-colors",
                      isActive(pathname, "/admin") ? "bg-ink text-white" : "text-ink-soft hover:bg-sand hover:text-ink",
                    )}
                  >
                    <ShieldCheck aria-hidden className={clsx("h-[18px] w-[18px]", isActive(pathname, "/admin") ? "text-gold" : "text-muted")} />
                    Admin
                  </Link>
                </li>
              ) : null}
            </ul>
          </div>

          {/* Upgrade / plan card */}
          <div className={clsx("rounded-xl border p-4", isPaid ? "border-line bg-sand/70" : "border-ink bg-ink text-white")}>
            <div className="flex items-center gap-2">
              <Gem aria-hidden className={clsx("h-4 w-4", isPaid ? "text-ink" : "text-gold")} />
              <p className={clsx("font-heading text-[13px] font-extrabold", isPaid ? "text-ink" : "text-white")}>
                {isPaid ? "Full access" : "Free plan"}
              </p>
            </div>
            <p className={clsx("mt-1.5 text-[12.5px] leading-5", isPaid ? "text-muted" : "text-white/70")}>
              {isPaid
                ? `${editionTitle} is unlocked on this account.`
                : "Unlock unlimited goals, more AI plans, the AI Guide and email reminders."}
            </p>
            {!isPaid ? (
              <Link href="/upgrade" className={buttonClasses("primary", "sm", "mt-3 w-full")}>
                See full access
              </Link>
            ) : null}
          </div>
        </nav>

        <div className="border-t border-line px-4 py-4">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold text-[13px] font-extrabold text-ink">
              {initials(profile.displayName || profile.email)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink">{profile.displayName || "Your account"}</p>
              <p className="truncate text-xs text-muted">{profile.email}</p>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                title="Sign out"
                aria-label="Sign out"
                className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-sand hover:text-ink"
              >
                <LogOut aria-hidden className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile / main column */}
      <div className="flex min-h-dvh flex-col lg:pl-[248px]">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-line bg-sand/95 backdrop-blur">
          <div className="flex h-[58px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 lg:hidden">
              <Logo href="/home" compact />
            </div>
            <div className="hidden items-center gap-2 lg:flex">
              <Link href="/tasks/new" className={buttonClasses("dark", "sm")}>
                <Plus aria-hidden className="h-4 w-4" />
                Add task
              </Link>
              <Link href="/goals/new" className={buttonClasses("outline", "sm")}>
                <Target aria-hidden className="h-4 w-4" />
                New goal
              </Link>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge tone={isPaid ? "dark" : "neutral"} className="hidden sm:inline-flex">
                {isPaid ? "Full access" : "Free plan"}
              </Badge>
              <Link
                href="/notifications"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
                className="relative grid h-10 w-10 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-sand-deep hover:text-ink"
              >
                <Bell aria-hidden className="h-[18px] w-[18px]" />
                {unreadCount > 0 ? (
                  <span aria-hidden className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-extrabold leading-4 text-ink">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                className="grid h-10 w-10 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-sand-deep hover:text-ink lg:hidden"
              >
                {menuOpen ? <X aria-hidden className="h-5 w-5" /> : <Menu aria-hidden className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Mobile menu panel */}
          {menuOpen ? (
            <div id="mobile-menu" ref={menuRef} className="border-t border-line bg-paper px-4 pb-5 pt-4 lg:hidden">
              <nav aria-label="All sections" className="grid gap-4">
                {PRIMARY_NAV.map((group) => (
                  <div key={group.title}>
                    <p className="pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{group.title}</p>
                    <ul className="grid grid-cols-2 gap-1.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <li key={item.href}>
                            <Link
                              href={item.href}
                              prefetch
                              onClick={() => setMenuOpen(false)}
                              aria-current={isActive(pathname, item.href) ? "page" : undefined}
                              className={clsx(
                                "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-bold",
                                isActive(pathname, item.href) ? "bg-ink text-white" : "bg-sand text-ink-soft",
                              )}
                            >
                              <Icon aria-hidden className="h-4 w-4" />
                              {item.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
                <div>
                  <p className="pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Account</p>
                  <ul className="grid gap-1.5">
                    {moreLinks.map((item) => {
                      const Icon = item.icon;
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            prefetch
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-lg bg-sand px-3 py-2.5 text-sm font-bold text-ink-soft"
                          >
                            <Icon aria-hidden className="h-4 w-4" />
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gold text-xs font-extrabold text-ink">
                      {initials(profile.displayName || profile.email)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{profile.displayName || "Your account"}</p>
                      <p className="truncate text-xs text-muted">{profile.email}</p>
                    </div>
                  </div>
                  <form action={signOutAction}>
                    <button type="submit" className={buttonClasses("outline", "sm")}>
                      <LogOut aria-hidden className="h-4 w-4" />
                      Sign out
                    </button>
                  </form>
                </div>
              </nav>
            </div>
          ) : null}
        </header>

        <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-14">
          {children}
        </main>
      </div>

      {/* Mobile bottom tabs */}
      <nav
        aria-label="Quick navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "flex flex-col items-center gap-1 px-1 py-2.5 text-[11px] font-bold transition-colors",
                    active ? "text-ink" : "text-muted",
                  )}
                >
                  <span
                    className={clsx(
                      "grid h-7 w-10 place-items-center rounded-lg",
                      active ? "bg-ink text-gold" : "text-muted",
                    )}
                  >
                    <Icon aria-hidden className="h-[18px] w-[18px]" />
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
