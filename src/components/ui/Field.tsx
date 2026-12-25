import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import type {
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export const inputClasses =
  "w-full rounded-lg border border-line-strong bg-paper px-3.5 py-2.5 text-[15px] leading-6 text-ink placeholder:text-muted/70 transition-colors focus:border-ink disabled:cursor-not-allowed disabled:bg-sand disabled:text-muted aria-invalid:border-danger aria-invalid:bg-danger-soft/40";

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={clsx("block text-sm font-bold text-ink", className)} {...props} />;
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={clsx(inputClasses, "h-11", className)} {...props} />;
}

export function Textarea({ className, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={clsx(inputClasses, "min-h-[96px] resize-y", className)} {...props} />;
}

export function Select({
  className,
  children,
  wrapperClassName,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { wrapperClassName?: string }) {
  return (
    <div className={clsx("relative", wrapperClassName)}>
      <select className={clsx(inputClasses, "h-11 appearance-none pr-10", className)} {...props}>
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

export function Hint({ className, children, id }: { className?: string; children: ReactNode; id?: string }) {
  return (
    <p className={clsx("text-[13px] leading-5 text-muted", className)} id={id}>
      {children}
    </p>
  );
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-[13px] font-bold leading-5 text-danger">
      {message}
    </p>
  );
}

/** Label + control + hint + error, with ids wired for accessibility. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
  }) {
  return (
    <div className={clsx("grid gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={htmlFor}>{label}</Label>
        {optional ? <span className="text-xs text-muted">Optional</span> : null}
      </div>
      {children}
      {hint && !error ? (
        <p id={`${htmlFor}-hint`} className="text-[13px] leading-5 text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-[13px] font-bold leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
