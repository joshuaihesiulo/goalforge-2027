import { randomUUID } from "node:crypto";

/** Pure Firestore filter/key helpers shared with unit tests. */

export type Row = Record<string, unknown>;

export type Filter =
  | { kind: "simple"; col: string; op: string; value: unknown }
  | { kind: "in"; col: string; values: unknown[] }
  | { kind: "notNull"; col: string }
  | { kind: "or"; sql: string; values: unknown[] }
  | { kind: "orClauses"; clauses: Filter[][] };

export const SINGLE_USER_KEY_TABLES = new Set([
  "onboarding_responses",
  "notification_settings",
  "user_limit_overrides",
]);

export const SERVICE_ONLY_TABLES = new Set([
  "app_settings",
  "webhook_events",
  "admin_audit_events",
  "user_limit_overrides",
  "reminder_deliveries",
]);

export function docKeyFor(table: string, row: Row): string {
  if (table === "app_settings") return String(row.key);
  if (SINGLE_USER_KEY_TABLES.has(table)) return String(row.user_id);
  if (table === "check_ins") return `${row.user_id}_${row.kind}_${row.period_start}`;
  if (table === "reminder_deliveries") {
    return `${row.user_id}_${row.kind}_${row.period_key}_${row.channel}`;
  }
  return String(row.id ?? randomUUID());
}

export function parseOr(expression: string): Filter[][] {
  const clauses: Filter[][] = [];
  for (const part of expression.split(",")) {
    const idx = part.indexOf(".");
    if (idx <= 0) continue;
    const col = part.slice(0, idx);
    const rest = part.slice(idx + 1);
    const dot = rest.indexOf(".");
    if (dot <= 0) continue;
    const op = rest.slice(0, dot).toLowerCase();
    const raw = rest.slice(dot + 1);
    clauses.push([{ kind: "simple", col, op: op === "eq" ? "=" : op, value: raw }]);
  }
  return clauses;
}

export function matchesFilters(row: Row, filters: Filter[]): boolean {
  for (const f of filters) {
    if (f.kind === "orClauses") {
      if (!f.clauses.some((group) => matchesFilters(row, group))) return false;
      continue;
    }
    if (f.kind === "or") return true;
    const actual = row[f.col];
    if (f.kind === "notNull") {
      if (actual === null || actual === undefined) return false;
      continue;
    }
    if (f.kind === "in") {
      if (!f.values.some((v) => String(v) === String(actual))) return false;
      continue;
    }
    const expected = f.value;
    const a = actual === undefined ? null : actual;
    const e = expected === undefined ? null : expected;
    switch (f.op) {
      case "=":
        if (e !== null && String(a) !== String(e)) return false;
        if (e === null && a !== null) return false;
        break;
      case "<>":
        if (String(a) === String(e)) return false;
        break;
      case "is":
        if (e === null ? a !== null : String(a) !== String(e)) return false;
        break;
      case ">":
        if (!(String(a) > String(e))) return false;
        break;
      case ">=":
        if (!(String(a) >= String(e))) return false;
        break;
      case "<":
        if (!(String(a) < String(e))) return false;
        break;
      case "<=":
        if (!(String(a) <= String(e))) return false;
        break;
      case "ilike":
      case "like": {
        const pattern = String(e ?? "").replace(/%/g, ".*").replace(/_/g, ".");
        if (!new RegExp(`^${pattern}$`, f.op === "ilike" ? "i" : "").test(String(a ?? ""))) return false;
        break;
      }
      default:
        return false;
    }
  }
  return true;
}
