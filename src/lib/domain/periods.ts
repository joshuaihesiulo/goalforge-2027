import { getMonthRange, getWeekRange, monthStartFromKey } from "./dates";

/** Monday–Sunday range containing `date`. */
export function weeklyPeriodFor(date: string): { start: string; end: string; key: string } {
  const { start, end } = getWeekRange(date);
  return { start, end, key: start };
}

/** First and last calendar day of the month containing `date`. */
export function monthlyPeriodFor(date: string): { start: string; end: string; key: string } {
  const { start, end } = getMonthRange(date);
  return { start, end, key: start.slice(0, 7) };
}

export function monthlyPeriodForMonthKey(monthKey: string): { start: string; end: string; key: string } {
  const { start, end } = getMonthRange(monthStartFromKey(monthKey));
  return { start, end, key: monthKey };
}

export function previousMonthKey(monthKey: string): string {
  const start = monthStartFromKey(monthKey);
  const [year, month] = start.split("-").map(Number) as [number, number];
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  return `${prevYear}-${String(prevMonth).padStart(2, "0")}`;
}

export function nextMonthKey(monthKey: string): string {
  const start = monthStartFromKey(monthKey);
  const [year, month] = start.split("-").map(Number) as [number, number];
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
}

/** Builds the day grid (Monday-first, padded with nulls) for a month. */
export function monthGridDates(monthKey: string): (string | null)[] {
  const start = monthStartFromKey(monthKey);
  const { end } = getMonthRange(start);
  const [year, month, day] = start.split("-").map(Number) as [number, number, number];
  const totalDays = Number(end.slice(8, 10));
  const firstDow = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0 Sun
  const leading = (firstDow + 6) % 7; // Monday = 0
  const cells: (string | null)[] = Array.from({ length: leading }, () => null);
  for (let d = 1; d <= totalDays; d += 1) {
    cells.push(`${monthKey}-${String(d).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function dateFromIso(iso: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

/** Calendar dates covered by a list of UTC ISO timestamps (for stats). */
export function isoDateInList(iso: string | null): string | null {
  if (!iso) return null;
  return dateFromIso(iso);
}
