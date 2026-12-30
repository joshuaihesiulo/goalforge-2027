import Link from "next/link";
import clsx from "clsx";

/**
 * GOALFORGE mark: two offset, angular, filled golden-yellow arrow forms taken
 * from the approved GOALFORGE 2027 brand board — forward-moving, irregular,
 * and deliberately not two arrowheads facing one another.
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
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M12 43 L60 2 L60 47 L45 31 Z" fill={color} />
      <path d="M0 56 L45 18 L45 56 L27 38 Z" fill={color} />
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
            GOALFORGE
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
    <Link href={href} aria-label="GOALFORGE 2027 — home" className="inline-flex rounded-lg">
      {content}
    </Link>
  );
}
