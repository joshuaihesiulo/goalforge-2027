import { CheckCircle2, NotebookPen } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { formatDateWithYear, formatTimestampInZone } from "@/lib/domain/dates";
import type { CheckIn } from "@/lib/db/types";

function snippet(value: string, max = 180): string {
  const trimmed = value.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

/** Older weekly check-ins or monthly reviews, collapsed for easy skimming. */
export function CheckInHistory({
  checkIns,
  timezone,
  emptyText,
}: {
  checkIns: CheckIn[];
  timezone: string;
  emptyText: string;
}) {
  if (checkIns.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-line-strong bg-paper/60 px-4 py-6 text-center text-sm leading-6 text-muted">
        {emptyText}
      </p>
    );
  }

  return (
    <ul className="grid gap-3">
      {checkIns.map((checkIn) => {
        const completed = checkIn.completed_at !== null;
        const preview = checkIn.went_well || checkIn.was_difficult || checkIn.next_steps || "";
        return (
          <li key={checkIn.id} className="rounded-card border border-line bg-paper">
            <details className="group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5 [&::-webkit-details-marker]:hidden">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gold-soft text-ink">
                    <NotebookPen aria-hidden className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-heading text-[15px] font-bold text-ink">
                      {formatDateWithYear(checkIn.period_start)} – {formatDateWithYear(checkIn.period_end)}
                    </p>
                    {!completed && preview ? (
                      <p className="truncate text-[12.5px] text-muted">{snippet(preview, 90)}</p>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {completed ? (
                    <Badge tone="success" icon={<CheckCircle2 aria-hidden className="h-3 w-3" />}>
                      Completed
                    </Badge>
                  ) : (
                    <Badge tone="gold">Draft</Badge>
                  )}
                  <span className="text-[12px] font-bold text-muted group-open:hidden">Open</span>
                  <span className="hidden text-[12px] font-bold text-muted group-open:inline">Close</span>
                </div>
              </summary>
              <div className="grid gap-4 border-t border-line px-4 py-4 sm:px-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <p className="eyebrow text-muted">Went well</p>
                    <p className="mt-1 whitespace-pre-line text-[13.5px] leading-6 text-ink-soft">
                      {checkIn.went_well || <span className="text-muted">Not written yet.</span>}
                    </p>
                  </div>
                  <div>
                    <p className="eyebrow text-muted">Was difficult</p>
                    <p className="mt-1 whitespace-pre-line text-[13.5px] leading-6 text-ink-soft">
                      {checkIn.was_difficult || <span className="text-muted">Not written yet.</span>}
                    </p>
                  </div>
                  <div>
                    <p className="eyebrow text-muted">Next steps</p>
                    <p className="mt-1 whitespace-pre-line text-[13.5px] leading-6 text-ink-soft">
                      {checkIn.next_steps || <span className="text-muted">Not written yet.</span>}
                    </p>
                  </div>
                </div>
                {checkIn.ai_summary ? (
                  <div className="rounded-xl border border-line bg-sand/60 p-3.5">
                    <p className="eyebrow text-muted">AI summary</p>
                    <p className="mt-1 whitespace-pre-line text-[13.5px] leading-6 text-ink-soft">{checkIn.ai_summary}</p>
                  </div>
                ) : null}
                {checkIn.completed_at ? (
                  <p className="text-[12px] text-muted">
                    Completed {formatTimestampInZone(checkIn.completed_at, timezone)}
                  </p>
                ) : null}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
