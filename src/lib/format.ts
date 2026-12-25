import type { GoalStatus, Priority } from "@/lib/db/types";

export function goalStatusLabel(status: string): string {
  switch (status) {
    case "not_started":
      return "Not started";
    case "in_progress":
      return "In progress";
    case "completed":
      return "Completed";
    case "paused":
      return "Paused";
    default:
      return status;
  }
}

export function goalStatusTone(status: string): "neutral" | "gold" | "success" | "warning" {
  switch (status) {
    case "in_progress":
      return "gold";
    case "completed":
      return "success";
    case "paused":
      return "warning";
    default:
      return "neutral";
  }
}

export function priorityLabel(priority: string): string {
  switch (priority) {
    case "high":
      return "High";
    case "medium":
      return "Medium";
    case "low":
      return "Low";
    default:
      return priority;
  }
}

export function priorityTone(priority: string): "danger" | "gold" | "neutral" {
  switch (priority) {
    case "high":
      return "danger";
    case "medium":
      return "gold";
    default:
      return "neutral";
  }
}

export function priorityRank(priority: Priority | string): number {
  return priority === "high" ? 0 : priority === "medium" ? 1 : 2;
}

export function statusRank(status: GoalStatus | string): number {
  return status === "in_progress" ? 0 : status === "not_started" ? 1 : status === "paused" ? 2 : 3;
}

export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "";
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "G";
  const first = parts[0]![0] ?? "G";
  const second = parts.length > 1 ? (parts[parts.length - 1]![0] ?? "") : "";
  return (first + second).toUpperCase();
}

export function formatNumber(value: number | string | null | undefined): string {
  const n = Number(value);
  if (value === null || value === undefined || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 }).format(n);
}

export function formatMetricValue(value: number | null | undefined, unit: string | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const formatted = formatNumber(value);
  const cleanUnit = unit?.trim() ?? "";
  if (!cleanUnit) return formatted;
  if (cleanUnit.toUpperCase() === "NGN") return `₦${formatted}`;
  if (cleanUnit === "%") return `${formatted}%`;
  return `${formatted} ${cleanUnit}`;
}

export function truncate(value: string, max = 90): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}
