import Link from "next/link";
import clsx from "clsx";

/**
 * GOAL-FORCE mark: two offset, angular, forward-moving arrow strokes.
 * Deliberately irregular — the upper stroke rises in two uneven steps and the
 * lower stroke follows with its own kink, both pointing up and to the right.
 */
export function GoalforgeMark({
  className,
  title,
  color = "currentColor",
}: {
  className?: string;
  title?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={clsx("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5 30 L20 15 L29 22 L47 4 M36 4 H47 V15"
        stroke={color}
        strokeWidth="7"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M17 58 L31 44 L40 51 L58 33 M47 33 H58 V44"
        stroke={color}
        strokeWidth="7"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function Logo({
  href = "/",
  tone = "dark",
  compact = false,
  className,
  wordmark = true,
}: {
  href?: string;
  tone?: "dark" | "light";
  compact?: boolean;
  className?: string;
  wordmark?: boolean;
}) {
  const content = (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <GoalforgeMark className={clsx(compact ? "h-7 w-7" : "h-9 w-9", "text-gold")} />
      {wordmark ? (
        <span className="inline-flex items-baseline gap-1.5 font-heading leading-none">
          <span
            className={clsx(
              "font-extrabold tracking-[-0.03em]",
              compact ? "text-[17px]" : "text-[21px]",
              tone === "dark" ? "text-ink" : "text-white",
            )}
          >
            GOAL-FORCE
          </span>
          <span
            className={clsx(
              "rounded-[5px] px-1.5 py-0.5 font-bold tracking-[0.02em]",
              compact ? "text-[11px]" : "text-xs",
              tone === "dark" ? "bg-ink text-gold" : "bg-gold text-ink",
            )}
          >
            2027
          </span>
        </span>
      ) : null}
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} aria-label="GOAL-FORCE 2027 — home" className="inline-flex rounded-lg">
      {content}
    </Link>
  );
}
