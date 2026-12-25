import "server-only";
import {
  getDemoColumnTypes,
  getDemoContext,
  getDemoDb,
  scheduleDemoSnapshot,
  setDemoContext,
  withDemoLock,
} from "./bootstrap";
import { DemoAuth } from "./auth";

/**
 * Minimal Supabase-compatible client backed by the embedded PGlite database.
 * Only used in keyless local demo mode; production uses @supabase/ssr and
 * @supabase/supabase-js directly.
 */

export type DemoResult = {
  data: unknown;
  error: { message: string; code?: string; details?: string; hint?: string } | null;
  count: number | null;
  status: number;
  statusText?: string;
};

type Filter =
  | { kind: "simple"; col: string; op: string; value: unknown }
  | { kind: "in"; col: string; values: unknown[] }
  | { kind: "notNull"; col: string }
  | { kind: "raw"; sql: string; values: unknown[] };

const IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const QUALIFIED_COL = /^([a-zA-Z_][a-zA-Z0-9_]*\.)?[a-zA-Z_][a-zA-Z0-9_]*$/;

function assertIdent(value: string, label: string): string {
  if (!IDENT.test(value)) throw new Error(`Invalid ${label}: ${value}`);
  return value;
}

function parseColumns(raw: string): string {
  const parts = raw.split(",").map((p) => p.trim());
  for (const part of parts) {
    if (part !== "*" && !QUALIFIED_COL.test(part)) {
      throw new Error(`Invalid select column: ${part}`);
    }
  }
  return parts.join(", ");
}

function normalizeRows(rows: unknown[], table: string): unknown[] {
  const types = getDemoColumnTypes().get(table);
  return rows.map((row) => {
    if (!row || typeof row !== "object") return row;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      if (value instanceof Date) {
        const type = types?.get(key);
        out[key] =
          type === "date"
            ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
            : value.toISOString();
      } else if (typeof value === "bigint") {
        out[key] = Number(value);
      } else if (Array.isArray(value)) {
        out[key] = value.map((item) => (item instanceof Date ? item.toISOString() : item));
      } else if (value && typeof value === "object" && !(value instanceof Uint8Array)) {
        out[key] = JSON.parse(JSON.stringify(value));
      } else {
        out[key] = value;
      }
    }
    return out;
  });
}

function mapError(error: unknown): DemoResult["error"] {
  const e = error as { message?: string; code?: string; details?: string; hint?: string };
  return {
    message: e?.message ?? "Demo database error",
    code: e?.code,
    details: e?.details,
    hint: e?.hint,
  };
}

function resultFromRows(rows: unknown[], mode: "single" | "maybeSingle" | "list"): DemoResult {
  if (mode === "single") {
    if (rows.length === 0) {
      return {
        data: null,
        error: { message: "The result contains 0 rows", code: "PGRST116", details: "The result contains 0 rows" },
        count: null,
        status: 406,
      };
    }
    if (rows.length > 1) {
      return {
        data: null,
        error: { message: "The result contains more than 1 row", code: "PGRST116" },
        count: null,
        status: 406,
      };
    }
    return { data: rows[0], error: null, count: null, status: 200 };
  }
  if (mode === "maybeSingle") {
    if (rows.length > 1) {
      return {
        data: null,
        error: { message: "The result contains more than 1 row", code: "PGRST116" },
        count: null,
        status: 406,
      };
    }
    return { data: rows[0] ?? null, error: null, count: null, status: 200 };
  }
  return { data: rows, error: null, count: null, status: 200 };
}

function parseOr(expression: string): { sql: string; values: unknown[] } {
  const clauses: string[] = [];
  const values: unknown[] = [];
  for (const part of expression.split(",")) {
    const idx = part.indexOf(".");
    if (idx <= 0) throw new Error(`Unsupported OR filter: ${part}`);
    const col = assertIdent(part.slice(0, idx), "column");
    const rest = part.slice(idx + 1);
    const dot = rest.indexOf(".");
    if (dot <= 0) throw new Error(`Unsupported OR filter: ${part}`);
    const op = rest.slice(0, dot).toLowerCase();
    let value: unknown = rest.slice(dot + 1);
    let sqlOp = "=";
    if (op === "ilike") sqlOp = "ilike";
    else if (op === "like") sqlOp = "like";
    else if (op === "eq") sqlOp = "=";
    else if (op === "neq") sqlOp = "<>";
    else if (op === "is") {
      sqlOp = "is";
      value = value === "null" ? null : value === "true" ? true : value === "false" ? false : value;
    } else throw new Error(`Unsupported OR operator: ${op}`);
    values.push(value);
    clauses.push(`${col} ${sqlOp} $${values.length}`);
  }
  return { sql: `(${clauses.join(" or ")})`, values };
}

async function executeSql(params: {
  sql: string;
  values: unknown[];
  role: "user" | "admin";
  userId: string | null;
  write: boolean;
  table?: string;
}): Promise<{ rows: unknown[]; error: DemoResult["error"] }> {
  const db = await getDemoDb();
  return withDemoLock(async () => {
    try {
      const userId = params.userId ?? "";
      const ctx = getDemoContext();
      if (ctx.role !== params.role || ctx.userId !== userId) {
        if (!/^([0-9a-f-]{36})?$/i.test(userId)) return { rows: [], error: { message: "Invalid demo user id" } };
        // One statement sets both role and RLS claim; skip it when unchanged.
        const contextSql =
          params.role === "user"
            ? `set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`
            : `reset role; select set_config('request.jwt.claim.sub', '', false);`;
        await db.exec(contextSql);
        setDemoContext(params.role, userId);
      }
      const result = await db.query(params.sql, params.values);
      if (params.write) scheduleDemoSnapshot(db);
      return { rows: params.table ? normalizeRows(result.rows, params.table) : (result.rows as unknown[]), error: null };
    } catch (error) {
      return { rows: [], error: mapError(error) };
    }
  });
}

export class DemoQueryBuilder implements PromiseLike<DemoResult> {
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private selectCols = "*";
  private countOption: "exact" | "planned" | "estimated" | null = null;
  private head = false;
  private values: Record<string, unknown>[] = [];
  private onConflict: string | undefined;
  private filters: Filter[] = [];
  private orders: string[] = [];
  private limitCount: number | null = null;
  private offsetCount: number | null = null;
  private shape: "single" | "maybeSingle" | "list" = "list";

  constructor(
    private readonly table: string,
    private readonly role: "user" | "admin",
    private readonly userId: string | null,
  ) {
    assertIdent(table, "table");
  }

  select(columns = "*", options?: { count?: "exact" | "planned" | "estimated"; head?: boolean }): this {
    this.selectCols = parseColumns(columns);
    if (options?.count) this.countOption = options.count;
    if (options?.head) this.head = true;
    return this;
  }

  insert(values: Record<string, unknown> | Record<string, unknown>[]): this {
    this.op = "insert";
    this.values = Array.isArray(values) ? values : [values];
    return this;
  }

  upsert(values: Record<string, unknown> | Record<string, unknown>[], options?: { onConflict?: string }): this {
    this.op = "upsert";
    this.values = Array.isArray(values) ? values : [values];
    this.onConflict = options?.onConflict;
    return this;
  }

  update(values: Record<string, unknown>): this {
    this.op = "update";
    this.values = [values];
    return this;
  }

  delete(): this {
    this.op = "delete";
    return this;
  }

  eq(col: string, value: unknown): this {
    const c = assertIdent(col, "column");
    if (value === null) this.filters.push({ kind: "raw", sql: `${c} is null`, values: [] });
    else this.filters.push({ kind: "simple", col: c, op: "=", value });
    return this;
  }

  neq(col: string, value: unknown): this {
    const c = assertIdent(col, "column");
    if (value === null) this.filters.push({ kind: "raw", sql: `${c} is not null`, values: [] });
    else this.filters.push({ kind: "simple", col: c, op: "<>", value });
    return this;
  }

  is(col: string, value: unknown): this {
    const c = assertIdent(col, "column");
    if (value === null) this.filters.push({ kind: "raw", sql: `${c} is null`, values: [] });
    else this.filters.push({ kind: "simple", col: c, op: "is", value });
    return this;
  }

  not(col: string, operator: string, value: unknown): this {
    const c = assertIdent(col, "column");
    if (operator === "is" && value === null) {
      this.filters.push({ kind: "notNull", col: c });
      return this;
    }
    if (operator === "eq") this.filters.push({ kind: "simple", col: c, op: "<>", value });
    else throw new Error(`Unsupported not() operator: ${operator}`);
    return this;
  }

  in(col: string, values: unknown[]): this {
    this.filters.push({ kind: "in", col: assertIdent(col, "column"), values: values ?? [] });
    return this;
  }

  gt(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col: assertIdent(col, "column"), op: ">", value });
    return this;
  }

  gte(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col: assertIdent(col, "column"), op: ">=", value });
    return this;
  }

  lt(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col: assertIdent(col, "column"), op: "<", value });
    return this;
  }

  lte(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col: assertIdent(col, "column"), op: "<=", value });
    return this;
  }

  like(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col: assertIdent(col, "column"), op: "like", value });
    return this;
  }

  ilike(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col: assertIdent(col, "column"), op: "ilike", value });
    return this;
  }

  or(expression: string): this {
    const parsed = parseOr(expression);
    this.filters.push({ kind: "raw", sql: parsed.sql, values: parsed.values });
    return this;
  }

  order(col: string, options?: { ascending?: boolean; nullsFirst?: boolean }): this {
    const c = assertIdent(col, "column");
    const dir = options?.ascending === false ? "desc" : "asc";
    const nulls = options?.nullsFirst === true ? " nulls first" : options?.nullsFirst === false ? " nulls last" : "";
    this.orders.push(`${c} ${dir}${nulls}`);
    return this;
  }

  limit(count: number): this {
    this.limitCount = Math.max(0, Math.floor(count));
    return this;
  }

  range(from: number, to: number): this {
    this.offsetCount = Math.max(0, Math.floor(from));
    this.limitCount = Math.max(0, Math.floor(to) - this.offsetCount + 1);
    return this;
  }

  single(): this {
    this.shape = "single";
    return this;
  }

  maybeSingle(): this {
    this.shape = "maybeSingle";
    return this;
  }

  private buildWhere(values: unknown[]): string {
    if (this.filters.length === 0) return "";
    const clauses: string[] = [];
    for (const f of this.filters) {
      if (f.kind === "raw") {
        values.push(...f.values);
        clauses.push(f.sql);
      } else if (f.kind === "notNull") {
        clauses.push(`${f.col} is not null`);
      } else if (f.kind === "in") {
        if (f.values.length === 0) clauses.push("false");
        else {
          const placeholders = f.values.map((v) => {
            values.push(v);
            return `$${values.length}`;
          });
          clauses.push(`${f.col} in (${placeholders.join(", ")})`);
        }
      } else {
        values.push(f.value);
        clauses.push(`${f.col} ${f.op} $${values.length}`);
      }
    }
    return ` where ${clauses.join(" and ")}`;
  }

  private async run(): Promise<DemoResult> {
    const values: unknown[] = [];
    const where = this.buildWhere(values);
    const table = `public.${this.table}`;

    try {
      if (this.op === "select") {
        if (this.countOption && this.head) {
          const { rows, error } = await executeSql({
            sql: `select count(*)::int as count from ${table}${where}`,
            values,
            role: this.role,
            userId: this.userId,
            write: false,
          });
          if (error) return { data: null, error, count: null, status: 400 };
          return { data: null, error: null, count: (rows[0] as { count?: number } | undefined)?.count ?? 0, status: 200 };
        }
        let sql = `select ${this.selectCols} from ${table}${where}`;
        if (this.orders.length) sql += ` order by ${this.orders.join(", ")}`;
        if (this.limitCount !== null) sql += ` limit ${this.limitCount}`;
        if (this.offsetCount !== null) sql += ` offset ${this.offsetCount}`;
        const { rows, error } = await executeSql({
          sql,
          values,
          role: this.role,
          userId: this.userId,
          write: false,
          table: this.table,
        });
        if (error) return { data: null, error, count: null, status: 400 };
        const shaped = resultFromRows(rows, this.shape);
        shaped.count = this.countOption ? (rows.length as number) : null;
        return shaped;
      }

      if (this.op === "insert" || this.op === "upsert") {
        const rowsToWrite = this.values;
        if (rowsToWrite.length === 0) return { data: [], error: null, count: null, status: 201 };
        const cols = Array.from(new Set(rowsToWrite.flatMap((r) => Object.keys(r))));
        for (const c of cols) assertIdent(c, "column");
        const colSql = cols.map((c) => `"${c}"`).join(", ");
        const placeholders = rowsToWrite.map((row) => {
          const p = cols.map((c) => {
            values.push(row[c] === undefined ? null : row[c]);
            return `$${values.length}`;
          });
          return `(${p.join(", ")})`;
        });
        let sql = `insert into ${table} (${colSql}) values ${placeholders.join(", ")}`;
        if (this.op === "upsert") {
          const conflictCols = (this.onConflict ?? "id")
            .split(",")
            .map((c) => assertIdent(c.trim(), "conflict column"));
          const updates = cols.filter((c) => !conflictCols.includes(c));
          const setSql = (updates.length ? updates : cols).map((c) => `"${c}" = excluded."${c}"`).join(", ");
          sql += ` on conflict (${conflictCols.join(", ")}) do update set ${setSql}`;
        }
        sql += ` returning ${this.selectCols}`;
        const { rows, error } = await executeSql({
          sql,
          values,
          role: this.role,
          userId: this.userId,
          write: true,
          table: this.table,
        });
        if (error) return { data: null, error, count: null, status: 400 };
        return resultFromRows(rows, this.shape);
      }

      if (this.op === "update") {
        const row = this.values[0] ?? {};
        const cols = Object.keys(row);
        for (const c of cols) assertIdent(c, "column");
        const setSql = cols
          .map((c) => {
            values.push(row[c] === undefined ? null : row[c]);
            return `"${c}" = $${values.length}`;
          })
          .join(", ");
        const sql = `update ${table} set ${setSql}${where} returning ${this.selectCols}`;
        const { rows, error } = await executeSql({
          sql,
          values,
          role: this.role,
          userId: this.userId,
          write: true,
          table: this.table,
        });
        if (error) return { data: null, error, count: null, status: 400 };
        return resultFromRows(rows, this.shape);
      }

      const sql = `delete from ${table}${where} returning ${this.selectCols}`;
      const { rows, error } = await executeSql({
        sql,
        values,
        role: this.role,
        userId: this.userId,
        write: true,
        table: this.table,
      });
      if (error) return { data: null, error, count: null, status: 400 };
      return resultFromRows(rows, this.shape);
    } catch (error) {
      return { data: null, error: mapError(error), count: null, status: 400 };
    }
  }

  then<TResult1 = DemoResult, TResult2 = never>(
    onfulfilled?: ((value: DemoResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

export function createDemoClient(role: "user" | "admin", userId: string | null): DemoClient {
  return new DemoClient(role, userId);
}

export class DemoClient {
  readonly auth = new DemoAuth();

  constructor(
    private readonly role: "user" | "admin",
    private readonly userId: string | null,
  ) {}

  from(table: string): DemoQueryBuilder {
    return new DemoQueryBuilder(table, this.role, this.userId);
  }

  async rpc(name: string, params: Record<string, unknown> = {}): Promise<DemoResult> {
    if (name === "complete_task_with_next") {
      const taskId = params.p_task_id;
      const due = params.p_next_due ?? null;
      const { rows, error } = await executeSql({
        sql: "select * from public.complete_task_with_next($1::uuid, $2::date)",
        values: [taskId, due],
        role: this.role,
        userId: this.userId,
        write: true,
        table: "tasks",
      });
      if (error) return { data: null, error, count: null, status: 400 };
      return { data: rows[0] ?? null, error: null, count: null, status: 200 };
    }
    if (name === "apply_plan_draft") {
      const { rows, error } = await executeSql({
        sql: "select public.apply_plan_draft($1::uuid, $2::jsonb) as result",
        values: [params.p_draft_id, params.p_payload === undefined ? null : JSON.stringify(params.p_payload)],
        role: this.role,
        userId: this.userId,
        write: true,
      });
      if (error) return { data: null, error, count: null, status: 400 };
      return { data: (rows[0] as { result?: unknown } | undefined)?.result ?? null, error: null, count: null, status: 200 };
    }
    return {
      data: null,
      error: { message: `Unsupported demo RPC: ${name}`, code: "PGRST202" },
      count: null,
      status: 404,
    };
  }
}
