import { redirect } from "next/navigation";
import { AppShell } from "@/components/app/AppShell";
import type { ReactNode } from "react";
import { getCurrentUser, getCurrentProfile } from "@/server/auth";
import { getAccessContext } from "@/server/services/access";
import { getUnreadNotificationCount } from "@/server/services/notifications";
import { trackEvent } from "@/server/services/analytics";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const profile = await getCurrentProfile();
  if (!profile) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
        <p className="eyebrow text-muted">GOAL-FORCE 2027</p>
        <h1 className="mt-3 font-heading text-2xl font-extrabold text-ink">We couldn&apos;t load your profile</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Your account is signed in, but its profile record is missing. This usually means the database migrations
          haven&apos;t been applied yet. Apply them in the Supabase SQL editor, then refresh this page.
        </p>
      </div>
    );
  }

  if (!profile.onboarded_at) redirect("/onboarding");

  // WAU and repeat-session metric (PRD §13). Fire-and-forget: never blocks UI.
  void trackEvent(user.id, "app_opened", {});

  const [access, unreadCount] = await Promise.all([
    getAccessContext(profile.id),
    getUnreadNotificationCount(profile.id),
  ]);

  return (
    <AppShell
      profile={{ displayName: profile.display_name, email: profile.email, role: profile.role, timezone: profile.timezone }}
      tier={access.tier}
      editionTitle={access.settings.edition.title}
      unreadCount={unreadCount}
    >
      {children}
    </AppShell>
  );
}
