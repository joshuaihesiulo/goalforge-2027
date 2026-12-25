import Link from "next/link";
import { Alert } from "@/components/ui/Alert";

const ERROR_MESSAGES: Record<string, string> = {
  task_save: "That change didn't save. Please try again.",
  task_missing: "That task couldn't be found. It may already have been deleted.",
  task_date: "Enter a valid due date for the task.",
};

/** Shared notices for the Today, Week and Month planner pages. */
export function PlannerNotices({
  deleted,
  error,
  returnTo,
}: {
  deleted?: boolean;
  error?: string;
  returnTo: string;
}) {
  const message = error ? (ERROR_MESSAGES[error] ?? null) : null;

  if (!deleted && !message) return null;

  return (
    <div className="grid gap-2">
      {deleted ? (
        <Alert
          tone="success"
          action={
            <Link href={returnTo} className="text-[13px] font-bold text-ink underline underline-offset-2">
              Dismiss
            </Link>
          }
        >
          Task deleted.
        </Alert>
      ) : null}
      {message ? (
        <Alert
          tone="error"
          action={
            <Link href={returnTo} className="text-[13px] font-bold text-ink underline underline-offset-2">
              Dismiss
            </Link>
          }
        >
          {message}
        </Alert>
      ) : null}
    </div>
  );
}
