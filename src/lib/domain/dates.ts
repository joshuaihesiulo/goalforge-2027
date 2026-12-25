// Calendar-date helpers. A "date-only" value is a YYYY-MM-DD string that
// represents a calendar day with no timezone attached. Internally we anchor
// date-only values at 12:00 UTC so date arithmetic never crosses a DST edge.

export const DEFAULT_TIME_ZONE = "Africa/Lagos";

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function isDateOnly(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_ONLY_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function requireDateOnly(value: string): string {
  if (!isDateOnly(value)) throw new Error(`Invalid date-only value: ${value}`);
  return value;
}

function splitDate(value: string): [number, number, number] {
  requireDateOnly(value);
  const [y, m, d] = value.split("-").map(Number);
  return [y!, m!, d!];
}

/** Date object anchored at 12:00 UTC for stable calendar arithmetic. */
export function dateOnlyToUtc(value: string): Date {
  const [y, m, d] = splitDate(value);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

export function utcToDateOnly(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(date: string, days: number): string {
  const dt = dateOnlyToUtc(date);
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(days));
  return utcToDateOnly(dt);
}

/** Whole calendar days from `b` to `a` (a - b). */
export function diffDays(a: string, b: string): number {
  return Math.round((dateOnlyToUtc(a).getTime() - dateOnlyToUtc(b).getTime()) / DAY_MS);
}

/** 0 = Sunday ... 6 = Saturday */
export function dayOfWeek(date: string): number {
  return dateOnlyToUtc(date).getUTCDay();
}

export function getWeekRange(date: string): { start: string; end: string } {
  const offset = (dayOfWeek(date) + 6) % 7; // Monday = 0
  const start = addDays(date, -offset);
  return { start, end: addDays(start, 6) };
}

export function getMonthRange(date: string): { start: string; end: string } {
  const [y, m] = splitDate(date);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return { start: `${y}-${pad(m)}-01`, end: `${y}-${pad(m)}-${pad(lastDay)}` };
}

export function getMonthKey(date: string): string {
  return requireDateOnly(date).slice(0, 7);
}

/** ISO week key, e.g. 2027-W01. Weeks start on Monday. */
export function getWeekKey(date: string): string {
  const [year, month, day] = splitDate(date);
  const dt = new Date(Date.UTC(year, month - 1, day));
  const dayNumber = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNumber); // Thursday of this ISO week
  const isoYear = dt.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const week = Math.ceil(((dt.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

export function monthStartFromKey(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) throw new Error("Invalid month key");
  const value = `${monthKey}-01`;
  requireDateOnly(value);
  return value;
}

export function daysInMonth(monthKey: string): number {
  const start = monthStartFromKey(monthKey);
  return Number(getMonthRange(start).end.slice(8, 10));
}

// ---------------------------------------------------------------------------
// Time zones
// ---------------------------------------------------------------------------

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function safeTimeZone(timeZone: string | null | undefined): string {
  return timeZone && isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function zonedParts(timeZone: string, date: Date): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

/** Today's calendar date in the given time zone (YYYY-MM-DD). */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  const p = zonedParts(timeZone, now);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Offset of the zone from UTC at the given instant, in milliseconds. */
function zoneOffsetMs(timeZone: string, date: Date): number {
  const p = zonedParts(timeZone, date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const floored = Math.floor(date.getTime() / 1000) * 1000;
  return asUtc - floored;
}

function localMidnightUtc(timeZone: string, date: string): Date {
  const [y, m, d] = splitDate(date);
  const target = Date.UTC(y, m - 1, d, 0, 0, 0);
  let candidate = target;
  // Two passes settle the offset even around DST transitions.
  for (let i = 0; i < 2; i += 1) {
    candidate = target - zoneOffsetMs(timeZone, new Date(candidate));
  }
  return new Date(candidate);
}

/** UTC instants bounding "today" in the user's time zone: [start, end). */
export function zonedDayBoundsUtc(timeZone: string, now: Date = new Date()): { start: Date; end: Date; today: string } {
  const today = todayInTimeZone(timeZone, now);
  return {
    today,
    start: localMidnightUtc(timeZone, today),
    end: localMidnightUtc(timeZone, addDays(today, 1)),
  };
}

/** UTC instants bounding the calendar month containing `now` in the user's time zone. */
export function zonedMonthBoundsUtc(timeZone: string, now: Date = new Date()): { start: Date; end: Date } {
  const today = todayInTimeZone(timeZone, now);
  const [y, m] = splitDate(today);
  const startDate = `${y}-${String(m).padStart(2, "0")}-01`;
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { start: localMidnightUtc(timeZone, startDate), end: localMidnightUtc(timeZone, nextMonth) };
}

// ---------------------------------------------------------------------------
// Display formatting
// ---------------------------------------------------------------------------

function noonDate(date: string): Date {
  return dateOnlyToUtc(date);
}

export function formatDateLong(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(noonDate(date));
}

export function formatDateShort(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(noonDate(date));
}

export function formatDateWithYear(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    noonDate(date),
  );
}

export function formatWeekday(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(noonDate(date));
}

export function formatMonthYear(monthKey: string): string {
  const start = monthStartFromKey(monthKey);
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(noonDate(start));
}

export function relativeDayLabel(date: string, today: string): string {
  const delta = diffDays(date, today);
  if (delta === 0) return "Today";
  if (delta === 1) return "Tomorrow";
  if (delta === -1) return "Yesterday";
  return formatDateShort(date);
}

export function formatTimestampInZone(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: safeTimeZone(timeZone),
  }).format(date);
}
