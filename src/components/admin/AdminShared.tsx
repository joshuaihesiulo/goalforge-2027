import Link from "next/link";
import clsx from "clsx";
import { BarChart3, CreditCard, LayoutDashboard, Settings, Users } from "lucide-react";
import type { BadgeTone } from "@/components/ui/Badge";

export type AdminSection = "overview" | "users" | "payments" | "analytics" | "settings";

const TABS: { id: AdminSection; href: string; label: string; icon: typeof Users }[] = [
  { id: "overview", href: "/admin", label: "Overview", icon: LayoutDashboard },
  { id: "users", href: "/admin/users", label: "Users", icon: Users },
  { id: "payments", href: "/admin/payments", label: "Payments", icon: CreditCard },
  { id: "analytics", href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { id: "settings", href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminNav({ current }: { current: AdminSection }) {
  return (
    <nav aria-label="Admin sections" className="flex flex-wrap gap-1.5 rounded-card border border-line bg-paper p-1.5">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = tab.id === current;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13.5px] font-bold transition-colors",
              active ? "bg-ink text-white" : "text-ink-soft hover:bg-sand hover:text-ink",
            )}
          >
            <Icon aria-hidden className={clsx("h-4 w-4", active ? "text-gold" : "text-muted")} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

const AUDIT_LABELS: Record<string, string> = {
  user_limits_updated: "AI limits updated",
  entitlement_granted: "Full access granted",
  entitlement_revoked: "Full access revoked",
  settings_updated: "App settings updated",
};

export function auditActionLabel(action: string): string {
  return AUDIT_LABELS[action] ?? action.replace(/_/g, " ");
}

export function auditTone(action: string): BadgeTone {
  if (action.includes("revoked")) return "danger";
  if (action.includes("granted")) return "success";
  if (action.includes("settings")) return "gold";
  return "neutral";
}

export function webhookTone(status: string): BadgeTone {
  switch (status) {
    case "processed":
      return "success";
    case "failed":
      return "danger";
    case "ignored":
      return "neutral";
    default:
      return "warning";
  }
}

export function paymentTone(status: string): BadgeTone {
  switch (status) {
    case "paid":
      return "success";
    case "refunded":
      return "danger";
    case "failed":
      return "danger";
    default:
      return "warning";
  }
}

/** Compact one-line preview of an audit event's metadata for tables. */
export function metadataSummary(metadata: Record<string, unknown> | null | undefined): string {
  if (!metadata || Object.keys(metadata).length === 0) return "—";
  try {
    const text = JSON.stringify(metadata);
    return text.length > 140 ? `${text.slice(0, 137)}…` : text;
  } catch {
    return "—";
  }
}

export function shortId(id: string | null | undefined): string {
  if (!id) return "—";
  return id.length > 8 ? `${id.slice(0, 8)}…` : id;
}
