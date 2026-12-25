import clsx from "clsx";
import type { ReactNode } from "react";

const TONES = {
  neutral: "bg-sand text-ink-soft border-line",
  gold: "bg-gold-soft text-ink border-gold-strong/40",
  dark: "bg-ink text-white border-ink",
  success: "bg-success-soft text-success border-success/20",
  warning: "bg-warn-soft text-warn border-gold-strong/30",
  danger: "bg-danger-soft text-danger border-danger/20",
  outline: "bg-paper text-muted border-line",
} as const;

export type BadgeTone = keyof typeof TONES;

export function Badge({
  tone = "neutral",
  children,
  className,
  icon,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11.5px] font-bold leading-5 tracking-[0.01em] whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function ProgressBar({
  value,
  label,
  className,
  size = "md",
  showValue = false,
}: {
  value: number;
  label: string;
  className?: string;
  size?: "sm" | "md";
  showValue?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
  return (
    <div className={clsx("flex items-center gap-2.5", className)}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className={clsx(
          "relative flex-1 overflow-hidden rounded-full bg-sand-deep",
          size === "sm" ? "h-1.5" : "h-2.5",
        )}
      >
        <div
          className={clsx("h-full rounded-full transition-[width] duration-500", clamped >= 100 ? "bg-success" : "bg-gold")}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showValue ? (
        <span className="w-10 text-right font-heading text-xs font-bold tabular-nums text-ink">{clamped}%</span>
      ) : null}
    </div>
  );
}
