import type { Metadata } from "next";
import Link from "next/link";
import {
  Bell,
  BellRing,
  CalendarRange,
  CheckCheck,
  CircleCheck,
  ListTodo,
  NotebookPen,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { formatTimestampInZone } from "@/lib/domain/dates";
import type { Notification } from "@/lib/db/types";
import { requireProfile } from "@/server/auth";
import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/server/actions/notifications";
import { listNotifications } from "@/server/services/notifications";

export const metadata: Metadata = {
  title: "Notifications",
  description: "Reminders about due tasks, weekly check-ins, monthly reviews and your account.",
};

const KIND_META: Record<
  Notification["kind"],
  { label: string; icon: typeof Bell; box: string }
> = {
  due_task: { label: "Due task", icon: ListTodo, box: "bg-gold-soft text-ink" },
  weekly_checkin: { label: "Weekly check-in", icon: NotebookPen, box: "bg-gold-soft text-ink" },
  monthly_review: { label: "Monthly review", icon: CalendarRange, box: "bg-gold-soft text-ink" },
  system: { label: "From GOAL-FORCE", icon: Bell, box: "bg-sand text-ink" },
  entitlement: { label: "Full access", icon: Sparkles, box: "bg-success-soft text-success" },
};

/** Only in-app paths are clickable; never render external or protocol-relative links. */
function isSafeInternalLink(link: string): boolean {
  return link.startsWith("/") && !link.startsWith("//") && !link.includes("\\");
}

export default async function NotificationsPage() {
  const { user, profile } = await requireProfile();
  const notifications = await listNotifications(user.id, 80);
  const unread = notifications.filter((notification) => notification.read_at === null);
  const read = notifications.filter((notification) => notification.read_at !== null);

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Gentle reminders about due tasks, weekly check-ins, monthly reviews and your account. Choose what you receive in settings."
        actions={
          <>
            <Link href="/settings" className={buttonClasses("outline", "md")}>
              <BellRing aria-hidden className="h-4 w-4" />
              Reminder settings
            </Link>
            {unread.length > 0 ? (
              <form action={markAllNotificationsReadAction}>
                <SubmitButton variant="dark" size="md" pendingLabel="Marking…" icon={<CheckCheck aria-hidden className="h-4 w-4" />}>
                  Mark all as read
                </SubmitButton>
              </form>
            ) : null}
          </>
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          icon={<Bell aria-hidden className="h-5 w-5" />}
          title="No notifications yet"
          description="When a task is due, a weekly check-in opens or a monthly review is ready, reminders will show up here. You can turn each reminder type on or off in settings."
          action={
            <Link href="/settings" className={buttonClasses("outline", "md")}>
              Choose what you&apos;re reminded about
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6">
          {unread.length > 0 ? (
            <div className="flex items-center gap-2.5">
              <h2 className="font-heading text-lg font-bold text-ink">Unread</h2>
              <Badge tone="gold">{unread.length}</Badge>
            </div>
          ) : (
            <Alert tone="success" title="You're all caught up">
              Every reminder here has been read. New ones will appear at the top.
            </Alert>
          )}

          {unread.length > 0 ? (
            <ul className="grid gap-3">
              {unread.map((notification) => (
                <NotificationCard key={notification.id} notification={notification} timezone={profile.timezone} unread />
              ))}
            </ul>
          ) : null}

          {read.length > 0 ? (
            <section aria-labelledby="notifications-read-heading" className="grid gap-3">
              <div className="flex items-center gap-2.5">
                <h2 id="notifications-read-heading" className="font-heading text-lg font-bold text-ink">
                  Earlier
                </h2>
                <span className="rounded-full bg-sand-deep px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-muted">
                  {read.length}
                </span>
              </div>
              <ul className="grid gap-3">
                {read.map((notification) => (
                  <NotificationCard
                    key={notification.id}
                    notification={notification}
                    timezone={profile.timezone}
                    unread={false}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

function NotificationCard({
  notification,
  timezone,
  unread,
}: {
  notification: Notification;
  timezone: string;
  unread: boolean;
}) {
  const meta = KIND_META[notification.kind] ?? KIND_META.system;
  const Icon = meta.icon;
  const safeLink = isSafeInternalLink(notification.link) ? notification.link : null;

  return (
    <li
      className={
        unread
          ? "rounded-card border border-gold-strong/50 border-l-[5px] border-l-gold bg-paper p-4 sm:p-5"
          : "rounded-card border border-line bg-paper/80 p-4 sm:p-5"
      }
    >
      <div className="flex items-start gap-3.5">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${meta.box}`}>
          <Icon aria-hidden className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <p className="eyebrow text-muted">{meta.label}</p>
              <h3 className="mt-0.5 font-heading text-[15.5px] font-bold leading-snug text-ink">
                {safeLink ? (
                  <Link href={safeLink} className="hover:underline underline-offset-2">
                    {notification.title}
                  </Link>
                ) : (
                  notification.title
                )}
              </h3>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {unread ? <Badge tone="gold">New</Badge> : null}
              <span className="text-[12px] font-bold text-muted">
                {formatTimestampInZone(notification.created_at, timezone)}
              </span>
            </div>
          </div>

          {notification.body ? (
            <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-6 text-ink-soft">{notification.body}</p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {safeLink ? (
              <Link href={safeLink} className={buttonClasses("outline", "sm")}>
                Open
              </Link>
            ) : null}
            {unread ? (
              <form action={markNotificationReadAction.bind(null, notification.id)}>
                <SubmitButton
                  variant="ghost"
                  size="sm"
                  pendingLabel="Saving…"
                  icon={<CircleCheck aria-hidden className="h-3.5 w-3.5" />}
                >
                  Mark as read
                </SubmitButton>
              </form>
            ) : null}
            <ConfirmButton
              title="Delete this notification?"
              description="It will be removed from your inbox. This can't be undone."
              confirmLabel="Delete notification"
              triggerLabel={
                <>
                  <Trash2 aria-hidden className="h-3.5 w-3.5" />
                  Delete
                </>
              }
              triggerVariant="ghost"
              triggerSize="sm"
              triggerClassName="text-danger hover:bg-danger-soft"
              action={deleteNotificationAction.bind(null, notification.id)}
            />
          </div>
        </div>
      </div>
    </li>
  );
}
