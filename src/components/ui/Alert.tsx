import clsx from "clsx";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

type AlertTone = "info" | "success" | "warning" | "error";

const TONES: Record<AlertTone, { box: string; icon: ReactNode }> = {
  info: {
    box: "border-line-strong bg-sand text-ink",
    icon: <Info aria-hidden className="mt-0.5 h-4.5 w-4.5 shrink-0 text-ink" />,
  },
  success: {
    box: "border-success/25 bg-success-soft text-success",
    icon: <CircleCheck aria-hidden className="mt-0.5 h-4.5 w-4.5 shrink-0" />,
  },
  warning: {
    box: "border-gold-strong/40 bg-warn-soft text-warn",
    icon: <TriangleAlert aria-hidden className="mt-0.5 h-4.5 w-4.5 shrink-0" />,
  },
  error: {
    box: "border-danger/25 bg-danger-soft text-danger",
    icon: <CircleAlert aria-hidden className="mt-0.5 h-4.5 w-4.5 shrink-0" />,
  },
};

export function Alert({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const config = TONES[tone];
  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={clsx("flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-6", config.box, className)}
    >
      {config.icon}
      <div className="min-w-0 flex-1">
        {title ? <p className="font-bold">{title}</p> : null}
        {children ? <div className={clsx(title && "mt-0.5", "text-[13.5px] leading-6 text-ink-soft")}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}
