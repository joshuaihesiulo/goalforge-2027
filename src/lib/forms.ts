import type { z } from "zod";
import type { ClarifyResult } from "@/lib/domain/plans";

export type FormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  upgrade?: boolean;
  redirectTo?: string;
  savedAt?: string;
  /** AI goal clarifier result (questions to answer or a goal suggestion). */
  clarify?: ClarifyResult;
  /** AI Guide reply text. */
  answer?: string;
  /** AI review summary text. */
  aiSummary?: string;
  /** Plan draft payload echoed back after applying edits, when useful. */
  draftJson?: string;
};

export const IDLE_FORM_STATE: FormState = { status: "idle" };

export function formError(message: string, extra: Partial<FormState> = {}): FormState {
  return { status: "error", message, ...extra };
}

export function formSuccess(message: string, extra: Partial<FormState> = {}): FormState {
  return { status: "success", message, ...extra };
}

export function zodToFieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "form";
    if (!(key in fields)) fields[key] = issue.message;
  }
  return fields;
}

/** Converts a Zod error into a user-facing form failure with inline messages. */
export function zodFailure(error: z.ZodError): FormState {
  const fieldErrors = zodToFieldErrors(error);
  const first = Object.values(fieldErrors)[0] ?? "Please check the form and try again.";
  return formError(first, { fieldErrors });
}

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string; upgrade?: boolean };

export function str(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function bool(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

export function allStrings(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);
}

/** Reads textarea lines into a list of trimmed, non-empty strings. */
export function lines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
