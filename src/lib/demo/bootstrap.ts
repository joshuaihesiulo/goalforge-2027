import "server-only";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

/**
 * Keyless local demo database.
 *
 * Uses the real Postgres migrations in supabase/migrations plus the real RLS
 * policies on an embedded PGlite instance, so the entire UI can be exercised
 * without any external credentials. State is kept in memory for fast UI
 * testing; set GOALFORGE_DEMO_PERSIST=1 to snapshot to .demo-data/ so edits
 * survive restarts.
 */

export const DEMO_DATA_DIR = path.join(process.cwd(), ".demo-data");
const SNAPSHOT_FILE = path.join(DEMO_DATA_DIR, "demo.dump");
const MIGRATIONS_DIR = path.join(process.cwd(), "supabase", "migrations");

export const DEMO_BOOTSTRAP_SQL = `
  do $$
  begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
      create role service_role nologin bypassrls;
    end if;
  end
  $$;
  create schema if not exists auth;
  create table if not exists auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    encrypted_password text not null default '',
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create or replace function auth.uid() returns uuid
    language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
`;

type DemoGlobal = {
  __goalForceDemoDb?: Promise<PGlite>;
  __goalForceDemoQueue?: Promise<unknown>;
  __goalForceDemoSnapshotTimer?: ReturnType<typeof setTimeout>;
  __goalForceDemoColumnTypes?: Map<string, Map<string, string>>;
  __goalForceDemoRole?: "user" | "admin";
  __goalForceDemoUserId?: string;
};

const g = globalThis as typeof globalThis & DemoGlobal;

export function isDemoPersistenceEnabled(): boolean {
  const flag = process.env.GOALFORGE_DEMO_PERSIST?.trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "on";
}

/** Serializes role switching + queries on the single PGlite connection. */
export async function withDemoLock<T>(fn: () => Promise<T>): Promise<T> {
  const previous = g.__goalForceDemoQueue ?? Promise.resolve();
  const next = previous.then(fn, fn);
  g.__goalForceDemoQueue = next.catch(() => undefined);
  return next;
}

/** Returns the currently active SQL role/user context, if any. */
export function getDemoContext(): { role: "user" | "admin" | undefined; userId: string | undefined } {
  return { role: g.__goalForceDemoRole, userId: g.__goalForceDemoUserId };
}

export function setDemoContext(role: "user" | "admin", userId: string | undefined): void {
  g.__goalForceDemoRole = role;
  g.__goalForceDemoUserId = userId;
}

async function persistSnapshot(db: PGlite): Promise<void> {
  if (!isDemoPersistenceEnabled()) return;
  try {
    mkdirSync(DEMO_DATA_DIR, { recursive: true });
    const blob = await db.dumpDataDir("none");
    writeFileSync(SNAPSHOT_FILE, Buffer.from(await blob.arrayBuffer()));
  } catch {
    // Demo persistence is best-effort; never break a request for it.
  }
}

export function scheduleDemoSnapshot(db: PGlite): void {
  if (!isDemoPersistenceEnabled()) return;
  if (g.__goalForceDemoSnapshotTimer) clearTimeout(g.__goalForceDemoSnapshotTimer);
  // Long debounce so bursts of writes (e.g. analytics events) dump once.
  g.__goalForceDemoSnapshotTimer = setTimeout(() => {
    g.__goalForceDemoSnapshotTimer = undefined;
    void persistSnapshot(db);
  }, 3000);
}

async function initializeDemoDb(): Promise<PGlite> {
  const loadDataDir =
    isDemoPersistenceEnabled() && existsSync(SNAPSHOT_FILE)
      ? new Blob([readFileSync(SNAPSHOT_FILE)])
      : undefined;

  let db: PGlite;
  try {
    db = loadDataDir ? new PGlite({ loadDataDir }) : new PGlite();
    await db.waitReady;
  } catch {
    db = new PGlite();
    await db.waitReady;
  }

  await db.exec(DEMO_BOOTSTRAP_SQL);
  const files = existsSync(MIGRATIONS_DIR)
    ? readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()
    : [];
  for (const file of files) {
    try {
      await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
    } catch (error) {
      // Snapshots may already contain earlier migrations.
      const message = error instanceof Error ? error.message : String(error);
      if (!/already exists|duplicate key/i.test(message)) throw error;
    }
  }

  const { seedDemoData } = await import("./seed");
  await seedDemoData(db);

  // PostgREST returns `date` columns as YYYY-MM-DD and timestamps as ISO strings.
  // PGlite returns JS Date objects, so cache column types to normalize them.
  const types = await db.query<{ table_name: string; column_name: string; data_type: string }>(
    "select table_name, column_name, data_type from information_schema.columns where table_schema = 'public'",
  );
  const byTable = new Map<string, Map<string, string>>();
  for (const row of types.rows) {
    const cols = byTable.get(row.table_name) ?? new Map<string, string>();
    cols.set(row.column_name, row.data_type);
    byTable.set(row.table_name, cols);
  }
  g.__goalForceDemoColumnTypes = byTable;

  await persistSnapshot(db);
  return db;
}

export function getDemoDb(): Promise<PGlite> {
  if (!g.__goalForceDemoDb) {
    g.__goalForceDemoDb = initializeDemoDb().catch((error) => {
      g.__goalForceDemoDb = undefined;
      throw error;
    });
  }
  return g.__goalForceDemoDb;
}

export function getDemoColumnTypes(): Map<string, Map<string, string>> {
  return g.__goalForceDemoColumnTypes ?? new Map();
}
