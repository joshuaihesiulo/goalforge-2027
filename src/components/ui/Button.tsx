import clsx from "clsx";
import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "dark" | "outline" | "ghost" | "danger" | "subtle" | "danger-outline";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "border border-gold-strong bg-gold text-ink hover:bg-gold-strong",
  dark: "border border-ink bg-ink text-white hover:bg-ink-soft",
  outline: "border border-line-strong bg-paper text-ink hover:bg-sand",
  ghost: "border border-transparent text-ink hover:bg-sand-deep/70",
  subtle: "border border-line bg-sand text-ink hover:bg-sand-deep",
  danger: "border border-danger bg-danger text-white hover:bg-danger/90",
  "danger-outline": "border border-danger/35 bg-paper text-danger hover:bg-danger-soft",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-[13px]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-[15px]",
  icon: "h-10 w-10 p-0",
};

export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
): string {
  return clsx(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-bold leading-none transition-colors",
    "disabled:pointer-events-none disabled:opacity-55",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}
