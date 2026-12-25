import { addDays, dayOfWeek, formatDateWithYear, getWeekRange, isDateOnly } from "./dates";

export type RecurrenceFreq = "DAILY" | "WEEKLY" | "MONTHLY";

export interface RecurrenceRule {
  freq: RecurrenceFreq;
  interval: number;
  /** Weekly only. 0 = Monday ... 6 = Sunday. */
  byDay?: number[];
  /** Monthly only. 1..31 (clamped to the month's length). */
  byMonthDay?: number;
  /** Inclusive last date (YYYY-MM-DD). */
  until?: string;
}

export const WEEKDAY_CODES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export function mondayIndex(date: string): number {
  return (dayOfWeek(date) + 6) % 7;
}

function parseWeekdayCode(code: string): number | null {
  const index = WEEKDAY_CODES.indexOf(code.toUpperCase() as (typeof WEEKDAY_CODES)[number]);
  return index === -1 ? null : index;
}

export function parseRecurrenceRule(rule: string | null | undefined): RecurrenceRule | null {
  if (!rule) return null;
  const parts = rule
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  const seen = new Set<string>();
  let freq: RecurrenceFreq | null = null;
  let interval = 1;
  let byDay: number[] | undefined;
  let byMonthDay: number | undefined;
  let until: string | undefined;

  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq <= 0) return null;
    const key = part.slice(0, eq).trim().toUpperCase();
    const value = part.slice(eq + 1).trim();
    if (seen.has(key)) return null;
    seen.add(key);

    switch (key) {
      case "FREQ": {
        const upper = value.toUpperCase();
        if (upper !== "DAILY" && upper !== "WEEKLY" && upper !== "MONTHLY") return null;
        freq = upper;
        break;
      }
      case "INTERVAL": {
        if (!/^\d+$/.test(value)) return null;
        const n = Number(value);
        if (n < 1 || n > 52) return null;
        interval = n;
        break;
      }
      case "BYDAY": {
        const codes = value.split(",").map((c) => c.trim()).filter(Boolean);
        if (codes.length === 0) return null;
        const days: number[] = [];
        for (const code of codes) {
          const index = parseWeekdayCode(code);
          if (index === null) return null;
          if (!days.includes(index)) days.push(index);
        }
        byDay = days.sort((a, b) => a - b);
        break;
      }
      case "BYMONTHDAY": {
        if (!/^\d+$/.test(value)) return null;
        const n = Number(value);
        if (n < 1 || n > 31) return null;
        byMonthDay = n;
        break;
      }
      case "UNTIL": {
        if (!isDateOnly(value)) return null;
        until = value;
        break;
      }
      default:
        return null;
    }
  }

  if (!freq) return null;
  if (freq !== "WEEKLY" && byDay) return null;
  if (freq !== "MONTHLY" && byMonthDay !== undefined) return null;

  return {
    freq,
    interval,
    ...(byDay ? { byDay } : {}),
    ...(byMonthDay !== undefined ? { byMonthDay } : {}),
    ...(until ? { until } : {}),
  };
}

export function isValidRecurrenceRule(rule: string | null | undefined): boolean {
  return parseRecurrenceRule(rule) !== null;
}

export function buildRecurrenceRule(rule: RecurrenceRule): string {
  const parts = [`FREQ=${rule.freq}`, `INTERVAL=${rule.interval}`];
  if (rule.freq === "WEEKLY" && rule.byDay?.length) {
    const days = [...new Set(rule.byDay)].sort((a, b) => a - b).map((d) => WEEKDAY_CODES[d]);
    parts.push(`BYDAY=${days.join(",")}`);
  }
  if (rule.freq === "MONTHLY" && rule.byMonthDay) parts.push(`BYMONTHDAY=${rule.byMonthDay}`);
  if (rule.until) parts.push(`UNTIL=${rule.until}`);
  return parts.join(";");
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * The first occurrence strictly after `fromDate`, or null when the rule is
 * invalid or has ended.
 */
export function nextOccurrence(rule: string | null | undefined, fromDate: string): string | null {
  if (!isDateOnly(fromDate)) return null;
  const parsed = parseRecurrenceRule(rule);
  if (!parsed) return null;

  let candidate: string | null = null;

  if (parsed.freq === "DAILY") {
    candidate = addDays(fromDate, parsed.interval);
  } else if (parsed.freq === "WEEKLY") {
    if (parsed.byDay && parsed.byDay.length > 0) {
      const weekStart = getWeekRange(fromDate).start;
      outer: for (let cycle = 0; cycle < 520; cycle += 1) {
        const cycleStart = addDays(weekStart, cycle * 7 * parsed.interval);
        for (const day of parsed.byDay) {
          const probe = addDays(cycleStart, day);
          if (probe > fromDate) {
            candidate = probe;
            break outer;
          }
        }
      }
    } else {
      candidate = addDays(fromDate, 7 * parsed.interval);
    }
  } else {
    const [year, month, day] = fromDate.split("-").map(Number) as [number, number, number];
    const targetMonthAbsolute = year * 12 + (month - 1) + parsed.interval;
    const targetYear = Math.floor(targetMonthAbsolute / 12);
    const targetMonth = targetMonthAbsolute % 12;
    const desiredDay = parsed.byMonthDay ?? Math.min(day, daysInMonth(targetYear, targetMonth));
    const clampedDay = Math.min(desiredDay, daysInMonth(targetYear, targetMonth));
    candidate = `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
  }

  if (!candidate) return null;
  if (parsed.until && candidate > parsed.until) return null;
  return candidate;
}

export interface RecurrencePreset {
  value: "none" | "daily" | "weekly" | "weekdays" | "monthly";
  label: string;
  rule: string | null;
}

export const RECURRENCE_PRESETS: RecurrencePreset[] = [
  { value: "none", label: "Does not repeat", rule: null },
  { value: "daily", label: "Every day", rule: "FREQ=DAILY;INTERVAL=1" },
  { value: "weekly", label: "Every week", rule: "FREQ=WEEKLY;INTERVAL=1" },
  { value: "weekdays", label: "Every weekday (Mon–Fri)", rule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR" },
  { value: "monthly", label: "Every month", rule: "FREQ=MONTHLY;INTERVAL=1" },
];

export function presetForRule(rule: string | null | undefined): RecurrencePreset["value"] {
  const parsed = parseRecurrenceRule(rule);
  if (!parsed) return "none";
  const base = buildRecurrenceRule({ ...parsed, until: undefined });
  const match = RECURRENCE_PRESETS.find((p) => p.rule === base);
  return match?.value ?? "none";
}

export function ruleFromPreset(preset: string, until?: string | null): string | null {
  const found = RECURRENCE_PRESETS.find((p) => p.value === preset);
  if (!found?.rule) return null;
  if (until && isDateOnly(until)) return `${found.rule};UNTIL=${until}`;
  return found.rule;
}

export function describeRecurrenceRule(rule: string | null | undefined): string {
  const parsed = parseRecurrenceRule(rule);
  if (!parsed) return "Does not repeat";
  let text: string;
  if (parsed.freq === "DAILY") {
    text = parsed.interval === 1 ? "Every day" : `Every ${parsed.interval} days`;
  } else if (parsed.freq === "WEEKLY") {
    const base = parsed.interval === 1 ? "Every week" : `Every ${parsed.interval} weeks`;
    text = parsed.byDay?.length ? `${base} on ${parsed.byDay.map((d) => WEEKDAY_LABELS[d]).join(", ")}` : base;
  } else {
    const base = parsed.interval === 1 ? "Every month" : `Every ${parsed.interval} months`;
    text = parsed.byMonthDay ? `${base} on day ${parsed.byMonthDay}` : base;
  }
  if (parsed.until) text += `, until ${formatDateWithYear(parsed.until)}`;
  return text;
}
