import "server-only";
import { FieldPath } from "firebase-admin/firestore";
import type { User } from "@supabase/supabase-js";
import { FIREBASE_SESSION_COOKIE, getFirebaseAuth, getFirebaseFirestore } from "./admin";
import {
  docKeyFor,
  matchesFilters,
  parseOr,
  SERVICE_ONLY_TABLES,
  SINGLE_USER_KEY_TABLES,
  type Filter,
  type Row,
} from "./filters";

/**
 * Firebase Auth + Firestore adapter exposing the small Supabase-compatible
 * surface used by GOALFORGE 2027. Activated with DATABASE_PROVIDER=firebase.
 * User-scoped reads are enforced in code (mirroring the Supabase RLS policies).
 */

type Result = {
  data: unknown;
  error: { message: string; code?: string } | null;
  count: number | null;
  status: number;
};

function cleanValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map(cleanValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Row)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, cleanValue(v)]),
    );
  }
  return value;
}

function cleanRow(row: Row): Row {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, cleanValue(v)])) as Row;
}

function resultFromRows(rows: Row[], shape: "list" | "single" | "maybeSingle"): Result {
  if (shape === "single") {
    if (rows.length === 0) return { data: null, error: { message: "The result contains 0 rows", code: "PGRST116" }, count: null, status: 406 };
    if (rows.length > 1) return { data: null, error: { message: "The result contains more than 1 row", code: "PGRST116" }, count: null, status: 406 };
    return { data: rows[0], error: null, count: null, status: 200 };
  }
  if (shape === "maybeSingle") {
    if (rows.length > 1) return { data: null, error: { message: "The result contains more than 1 row", code: "PGRST116" }, count: null, status: 406 };
    return { data: rows[0] ?? null, error: null, count: null, status: 200 };
  }
  return { data: rows, error: null, count: null, status: 200 };
}

export class FirebaseQueryBuilder implements PromiseLike<Result> {
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private values: Row[] = [];
  private onConflict: string | undefined;
  private filters: Filter[] = [];
  private orders: { col: string; desc: boolean }[] = [];
  private limitCount: number | null = null;
  private offsetCount: number | null = null;
  private shape: "list" | "single" | "maybeSingle" = "list";
  private countOption: "exact" | "planned" | "estimated" | null = null;
  private head = false;

  constructor(
    private readonly table: string,
    private readonly role: "user" | "admin",
    private readonly userId: string | null,
  ) {}

  select(_columns = "*", options?: { count?: "exact" | "planned" | "estimated"; head?: boolean }): this {
    void _columns;
    if (options?.count) this.countOption = options.count;
    if (options?.head) this.head = true;
    return this;
  }
  insert(values: Row | Row[]): this {
    this.op = "insert";
    this.values = Array.isArray(values) ? values : [values];
    return this;
  }
  upsert(values: Row | Row[], options?: { onConflict?: string }): this {
    this.op = "upsert";
    this.values = Array.isArray(values) ? values : [values];
    this.onConflict = options?.onConflict;
    return this;
  }
  update(values: Row): this {
    this.op = "update";
    this.values = [values];
    return this;
  }
  delete(): this {
    this.op = "delete";
    return this;
  }
  eq(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: value === null ? "is" : "=", value });
    return this;
  }
  neq(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: "<>", value });
    return this;
  }
  is(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: "is", value });
    return this;
  }
  not(col: string, operator: string, value: unknown): this {
    if (operator === "is" && value === null) this.filters.push({ kind: "notNull", col });
    else this.filters.push({ kind: "simple", col, op: "<>", value });
    return this;
  }
  in(col: string, values: unknown[]): this {
    this.filters.push({ kind: "in", col, values: values ?? [] });
    return this;
  }
  gt(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: ">", value });
    return this;
  }
  gte(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: ">=", value });
    return this;
  }
  lt(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: "<", value });
    return this;
  }
  lte(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: "<=", value });
    return this;
  }
  like(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: "like", value });
    return this;
  }
  ilike(col: string, value: unknown): this {
    this.filters.push({ kind: "simple", col, op: "ilike", value });
    return this;
  }
  or(expression: string): this {
    this.filters.push({ kind: "orClauses", clauses: parseOr(expression) });
    return this;
  }
  order(col: string, options?: { ascending?: boolean }): this {
    this.orders.push({ col, desc: options?.ascending === false });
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

  private deny(): Result {
    return { data: null, error: { message: `Firebase permission denied for ${this.table}`, code: "permission-denied" }, count: null, status: 403 };
  }

  private async fetchScoped(): Promise<{ key: string; row: Row }[]> {
    const db = getFirebaseFirestore();
    let query: ReturnType<typeof db.collection> | ReturnType<ReturnType<typeof db.collection>["where"]> = db.collection(this.table);
    if (this.role === "user") {
      if (this.table === "profiles") {
        query = query.where(FieldPath.documentId(), "==", this.userId ?? "");
      } else if (this.table !== "analytics_events" && this.table !== "app_settings" && this.table !== "webhook_events" && this.table !== "admin_audit_events") {
        query = query.where("user_id", "==", this.userId ?? "");
      }
    }
    const snap = await query.get();
    return snap.docs.map((d) => ({ key: d.id, row: { ...(d.data() as Row), id: d.data().id ?? d.id } }));
  }

  private async run(): Promise<Result> {
    try {
      if (this.role === "user" && (SERVICE_ONLY_TABLES.has(this.table) || this.table === "analytics_events" && this.op !== "insert")) {
        return this.deny();
      }
      if (this.role === "user" && (this.table === "payments" || this.table === "entitlements") && this.op !== "select") {
        return this.deny();
      }
      const db = getFirebaseFirestore();

      if (this.op === "insert" || this.op === "upsert") {
        if (this.role === "user" && this.table !== "payment_intents" && this.table !== "analytics_events" && this.table !== "ai_generations" && !["onboarding_responses", "goals", "milestones", "tasks", "progress_updates", "check_ins", "plan_drafts", "ai_conversations", "ai_messages", "notification_settings"].includes(this.table)) {
          return this.deny();
        }
        const out: Row[] = [];
        for (const input of this.values) {
          const row = cleanRow({ ...input });
          if (this.role === "user" && "user_id" in row && row.user_id !== this.userId) return this.deny();
          let key = docKeyFor(this.table, row);
          if (this.op === "upsert" && this.onConflict) {
            const existing = await this.fetchScoped();
            const conflictCols = this.onConflict.split(",").map((c) => c.trim());
            const match = existing.find((e) => conflictCols.every((c) => String(e.row[c]) === String(row[c])));
            if (match) key = match.key;
            else if (!row.id && SINGLE_USER_KEY_TABLES.has(this.table)) key = String(row.user_id);
          }
          row.id = row.id ?? key;
          await db.collection(this.table).doc(key).set(row, { merge: this.op === "upsert" });
          out.push(row);
        }
        return resultFromRows(out, this.shape);
      }

      const scoped = await this.fetchScoped();
      let rows = scoped.map((s) => s.row).filter((row) => matchesFilters(row, this.filters));
      if (this.countOption && this.head) {
        return { data: null, error: null, count: rows.length, status: 200 };
      }

      if (this.op === "update") {
        const patch = cleanRow(this.values[0] ?? {});
        if (this.role === "user" && ("role" in patch || "email" in patch || "edition_year" in patch)) return this.deny();
        const updated: Row[] = [];
        for (const match of scoped.filter((s) => matchesFilters(s.row, this.filters))) {
          const next = cleanRow({ ...match.row, ...patch });
          await db.collection(this.table).doc(match.key).set(next, { merge: true });
          updated.push(next);
        }
        return resultFromRows(updated, this.shape);
      }
      if (this.op === "delete") {
        for (const match of scoped.filter((s) => matchesFilters(s.row, this.filters))) {
          await db.collection(this.table).doc(match.key).delete();
        }
        return resultFromRows([], this.shape);
      }

      if (this.orders.length) {
        rows = [...rows].sort((a, b) => {
          for (const { col, desc } of this.orders) {
            const av = String(a[col] ?? "");
            const bv = String(b[col] ?? "");
            const cmp = av.localeCompare(bv);
            if (cmp !== 0) return desc ? -cmp : cmp;
          }
          return 0;
        });
      }
      const start = this.offsetCount ?? 0;
      if (start > 0 || this.limitCount !== null) {
        rows = rows.slice(start, this.limitCount === null ? undefined : start + this.limitCount);
      }
      const shaped = resultFromRows(rows, this.shape);
      shaped.count = this.countOption ? rows.length : null;
      return shaped;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Firebase request failed";
      return { data: null, error: { message }, count: null, status: 500 };
    }
  }

  then<T1 = Result, T2 = never>(
    onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

export function createFirebaseClient(role: "user" | "admin", userId: string | null): FirebaseClient {
  return new FirebaseClient(role, userId);
}

export class FirebaseClient {
  readonly auth: FirebaseAuth;

  constructor(
    private readonly role: "user" | "admin",
    private readonly userId: string | null,
  ) {
    this.auth = new FirebaseAuth(role, userId);
  }

  from(table: string): FirebaseQueryBuilder {
    return new FirebaseQueryBuilder(table, this.role, this.userId);
  }

  async rpc(name: string, params: Record<string, unknown> = {}): Promise<Result> {
    const client = new FirebaseClient(this.role, this.userId);
    if (name === "complete_task_with_next") {
      const id = String(params.p_task_id ?? "");
      const nextDue = (params.p_next_due as string | null) ?? null;
      const { data: existing } = await client.from("tasks").select("*").eq("id", id).maybeSingle();
      const task = existing as Row | null;
      if (!task) return { data: null, error: { message: "TASK_NOT_FOUND", code: "P0002" }, count: null, status: 404 };
      if (task.status !== "completed") {
        await client.from("tasks").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", id);
        if (task.recurrence_rule && nextDue) {
          const { data: nextExisting } = await client
            .from("tasks")
            .select("id")
            .eq("recurrence_parent_id", id)
            .maybeSingle();
          if (!nextExisting) {
            await client.from("tasks").insert({
              user_id: task.user_id,
              goal_id: task.goal_id ?? null,
              milestone_id: task.milestone_id ?? null,
              title: task.title,
              notes: task.notes ?? "",
              priority: task.priority ?? "medium",
              status: "not_started",
              due_date: nextDue,
              estimate_minutes: task.estimate_minutes ?? null,
              recurrence_rule: task.recurrence_rule,
              recurrence_parent_id: id,
              source: task.source ?? "manual",
              user_edited: false,
              position: task.position ?? 0,
            });
          }
        }
      }
      return { data: { ...task, status: "completed" }, error: null, count: null, status: 200 };
    }

    if (name === "apply_plan_draft") {
      const draftId = String(params.p_draft_id ?? "");
      const payload = params.p_payload as Row | null;
      const { data: draftData } = await client.from("plan_drafts").select("*").eq("id", draftId).maybeSingle();
      const draft = draftData as Row | null;
      if (!draft) return { data: null, error: { message: "DRAFT_NOT_FOUND", code: "P0002" }, count: null, status: 404 };
      if (draft.status !== "pending") return { data: null, error: { message: "DRAFT_NOT_PENDING", code: "P0001" }, count: null, status: 400 };
      const { data: goalData } = await client.from("goals").select("*").eq("id", draft.goal_id).maybeSingle();
      const goal = goalData as Row | null;
      if (!goal) return { data: null, error: { message: "GOAL_NOT_FOUND", code: "P0002" }, count: null, status: 404 };
      if (!payload || !Array.isArray(payload.milestones) || payload.milestones.length === 0) {
        return { data: null, error: { message: "INVALID_PAYLOAD", code: "22023" }, count: null, status: 400 };
      }
      if (draft.mode === "regenerate") {
        const { data: oldTasks } = await client.from("tasks").select("id").eq("goal_id", goal.id).eq("source", "ai").eq("user_edited", false).eq("status", "not_started");
        for (const t of (oldTasks as Row[]) ?? []) await client.from("tasks").delete().eq("id", t.id);
        const { data: oldMilestones } = await client.from("milestones").select("id").eq("goal_id", goal.id).eq("source", "ai").eq("user_edited", false).eq("status", "not_started");
        for (const m of (oldMilestones as Row[]) ?? []) await client.from("milestones").delete().eq("id", m.id);
      }
      let milestonesAdded = 0;
      let tasksAdded = 0;
      for (const m of payload.milestones as Row[]) {
        const { data: msData } = await client.from("milestones").insert({
          user_id: goal.user_id,
          goal_id: goal.id,
          title: String(m.title ?? "").slice(0, 200),
          description: String(m.description ?? "").slice(0, 400),
          due_date: m.dueDate || null,
          source: "ai",
          status: "not_started",
        }).select().single();
        const ms = msData as Row | null;
        if (ms) milestonesAdded++;
        for (const t of ((m.tasks as Row[]) ?? [])) {
          await client.from("tasks").insert({
            user_id: goal.user_id,
            goal_id: goal.id,
            milestone_id: ms?.id ?? null,
            title: String(t.title ?? "").slice(0, 200),
            notes: String(t.notes ?? "").slice(0, 300),
            priority: t.priority ?? "medium",
            due_date: t.dueDate || null,
            estimate_minutes: t.estimateMinutes ?? null,
            source: "ai",
            status: "not_started",
          });
          tasksAdded++;
        }
      }
      const edited = (goal.goal_fields_user_edited ?? {}) as Record<string, boolean>;
      const update: Row = { source: "ai" };
      if (!edited.target_outcome && payload.outcome) update.target_outcome = payload.outcome;
      if (!edited.success_definition && payload.successDefinition) update.success_definition = payload.successDefinition;
      if (!edited.assumptions && payload.assumptions) update.assumptions = payload.assumptions;
      if (!edited.obstacles && payload.obstacles) update.obstacles = payload.obstacles;
      if (!edited.weekly_routine && payload.weeklyRoutine) update.weekly_routine = payload.weeklyRoutine;
      if (goal.status === "not_started") update.status = "in_progress";
      await client.from("goals").update(update).eq("id", goal.id);
      await client.from("plan_drafts").update({ status: "applied", applied_at: new Date().toISOString() }).eq("id", draftId);
      return { data: { milestonesAdded, tasksAdded, milestonesRemoved: 0, tasksRemoved: 0 }, error: null, count: null, status: 200 };
    }
    return { data: null, error: { message: `Unsupported Firebase RPC: ${name}`, code: "PGRST202" }, count: null, status: 404 };
  }
}

const FIREBASE_AUTH_API = "https://identitytoolkit.googleapis.com/v1/accounts";

async function restAuth(action: string, body: Record<string, unknown>): Promise<{ idToken?: string; localId?: string; error?: { message?: string } }> {
  const apiKey = process.env.FIREBASE_API_KEY?.trim() ?? "";
  const response = await fetch(`${FIREBASE_AUTH_API}:${action}?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await response.json()) as { idToken?: string; localId?: string; error?: { message?: string } };
}

let settingsSeeded = false;

/** Mirrors the handle_new_user trigger and default settings seed for Firestore. */
export async function ensureFirebaseUserProfile(uid: string, email: string, name: string, admin = false): Promise<void> {
  const adminClient = new FirebaseClient("admin", null);
  if (!settingsSeeded) {
    const { data: existingLimits } = await adminClient.from("app_settings").select("key").eq("key", "limits").maybeSingle();
    if (!existingLimits) {
      await adminClient.from("app_settings").insert({ key: "limits", value: {
        free: { maxActiveGoals: 2, planGenerationsTotal: 1, planGenerationsDaily: 1, planRegenerationsTotal: 0, planRegenerationsDaily: 0, clarifyGoalDaily: 3, assistantMessagesDaily: 0, reviewSummariesMonthly: 0, emailReminders: false },
        paid: { maxActiveGoals: null, planGenerationsTotal: null, planGenerationsDaily: 10, planRegenerationsTotal: null, planRegenerationsDaily: 5, clarifyGoalDaily: 15, assistantMessagesDaily: 30, reviewSummariesMonthly: 8, emailReminders: true },
      } });
    }
    const { data: existingEdition } = await adminClient.from("app_settings").select("key").eq("key", "edition").maybeSingle();
    if (!existingEdition) {
      await adminClient.from("app_settings").insert({ key: "edition", value: { year: 2027, productKey: "goalforge_2027", title: "GOALFORGE 2027", priceMinor: null, currency: "NGN" } });
    }
    settingsSeeded = true;
  }
  const { data: profile } = await adminClient.from("profiles").select("id").eq("id", uid).maybeSingle();
  if (!profile) {
    await adminClient.from("profiles").insert({
      id: uid,
      email,
      display_name: name || email.split("@")[0],
      timezone: "Africa/Lagos",
      role: admin ? "admin" : "user",
      edition_year: 2027,
      onboarded_at: null,
    });
  }
  const { data: notif } = await adminClient.from("notification_settings").select("user_id").eq("user_id", uid).maybeSingle();
  if (!notif) {
    await adminClient.from("notification_settings").insert({
      user_id: uid,
      in_app_enabled: true,
      email_enabled: true,
      weekly_checkin_reminder: true,
      due_task_reminder: true,
      monthly_review_reminder: true,
    });
  }
}

async function setSessionCookie(idToken: string): Promise<void> {
  // Firebase Admin caps session cookies at 14 days.
  const expiresIn = 60 * 60 * 24 * 14 * 1000;
  const cookie = await getFirebaseAuth().createSessionCookie(idToken, { expiresIn });
  const { cookies } = await import("next/headers");
  const store = await cookies();
  store.set(FIREBASE_SESSION_COOKIE, cookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: expiresIn / 1000,
  });
}

function makeUser(uid: string, email: string, name: string): User {
  const now = new Date().toISOString();
  return {
    id: uid,
    aud: "authenticated",
    role: "authenticated",
    email,
    email_confirmed_at: now,
    phone: "",
    confirmed_at: now,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { display_name: name },
    identities: [],
    created_at: now,
    updated_at: now,
    is_anonymous: false,
  } as User;
}

function authError(message: string, code = "firebase_auth_error") {
  return { message, code, status: 400, name: "AuthApiError" };
}

class FirebaseAuth {
  constructor(
    private readonly role: "user" | "admin",
    private readonly userId: string | null,
  ) {}

  async getUser(): Promise<{ data: { user: User | null }; error: null }> {
    try {
      const { cookies } = await import("next/headers");
      const store = await cookies();
      const token = store.get(FIREBASE_SESSION_COOKIE)?.value;
      if (!token) return { data: { user: null }, error: null };
      const decoded = await getFirebaseAuth().verifySessionCookie(token, true);
      await ensureFirebaseUserProfile(decoded.uid, decoded.email ?? "", decoded.name ?? "");
      return {
        data: {
          user: {
            id: decoded.uid,
            aud: "authenticated",
            role: "authenticated",
            email: decoded.email ?? null,
            email_confirmed_at: new Date(decoded.auth_time * 1000).toISOString(),
            user_metadata: { display_name: decoded.name ?? "" },
            app_metadata: { provider: "email", providers: ["email"] },
            created_at: new Date(decoded.auth_time * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          } as User,
        },
        error: null,
      };
    } catch {
      return { data: { user: null }, error: null };
    }
  }

  async signUp(params: { email: string; password: string; options?: { data?: Record<string, unknown> } }) {
    const email = params.email.trim();
    if (!email || params.password.length < 8) {
      return { data: { user: null, session: null }, error: authError("Invalid email or password.") };
    }
    const result = await restAuth("signUp", { email, password: params.password, returnSecureToken: true });
    if (!result.idToken || !result.localId) {
      return { data: { user: null, session: null }, error: authError(result.error?.message ?? "Sign up failed") };
    }
    const name = String(params.options?.data?.display_name ?? email.split("@")[0]);
    try {
      await getFirebaseAuth().updateUser(result.localId, { displayName: name });
    } catch {
      // Display name is optional; profile creation still uses the fallback.
    }
    await ensureFirebaseUserProfile(result.localId, email, name);
    await setSessionCookie(result.idToken);
    const user = makeUser(result.localId, email, name);
    return { data: { user, session: { user, access_token: "firebase" } }, error: null };
  }

  async signInWithPassword(params: { email: string; password: string }) {
    const result = await restAuth("signInWithPassword", {
      email: params.email.trim(),
      password: params.password,
      returnSecureToken: true,
    });
    if (!result.idToken || !result.localId) {
      return { data: { user: null, session: null }, error: authError("Invalid login credentials", "invalid_credentials") };
    }
    const { cookies } = await import("next/headers");
    const store = await cookies();
    const existing = store.get(FIREBASE_SESSION_COOKIE)?.value;
    let name = "";
    if (existing) {
      try {
        name = (await getFirebaseAuth().verifySessionCookie(existing, true)).name ?? "";
      } catch {
        // ignore
      }
    }
    await ensureFirebaseUserProfile(result.localId, params.email.trim(), name);
    await setSessionCookie(result.idToken);
    const user = makeUser(result.localId, params.email.trim(), name);
    return { data: { user, session: { user, access_token: "firebase" } }, error: null };
  }

  async signOut(): Promise<{ error: null }> {
    try {
      const { cookies } = await import("next/headers");
      (await cookies()).delete(FIREBASE_SESSION_COOKIE);
    } catch {
      // ignore
    }
    return { error: null };
  }

  async resetPasswordForEmail(email: string): Promise<{ error: unknown }> {
    try {
      const result = await restAuth("sendOobCode", {
        requestType: "PASSWORD_RESET",
        email,
        apiKey: process.env.FIREBASE_API_KEY?.trim() ?? "",
      });
      return { error: result.error ? authError(result.error.message ?? "Reset failed") : null };
    } catch {
      return { error: null };
    }
  }

  async updateUser(params: { password?: string }): Promise<{ data: { user: User | null }; error: unknown }> {
    if (this.role !== "user" || !this.userId) return { data: { user: null }, error: authError("Not authenticated") };
    if (!params.password || params.password.length < 8) {
      return { data: { user: null }, error: authError("Password must be at least 8 characters") };
    }
    try {
      await getFirebaseAuth().updateUser(this.userId, { password: params.password });
      return { data: { user: { id: this.userId } as User }, error: null };
    } catch (error) {
      return { data: { user: null }, error };
    }
  }

  readonly admin = {
    deleteUser: async (userId: string): Promise<{ data: { user: null }; error: unknown }> => {
      if (this.role !== "admin") return { data: { user: null }, error: authError("Admin only", "permission-denied") };
      try {
        await getFirebaseAuth().deleteUser(userId);
        const adminClient = new FirebaseClient("admin", null);
        const { data: profile } = await adminClient.from("profiles").select("email").eq("id", userId).maybeSingle();
        await adminClient.from("profiles").delete().eq("id", userId);
        if (profile) {
          const { data: rows } = await adminClient.from("goals").select("id").eq("user_id", userId);
          for (const r of (rows as Row[]) ?? []) await adminClient.from("goals").delete().eq("id", r.id);
        }
        return { data: { user: null }, error: null };
      } catch (error) {
        return { data: { user: null }, error };
      }
    },
  };
}
