import "server-only";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import type { PGlite } from "@electric-sql/pglite";
import { getDemoContext, getDemoDb, setDemoContext, withDemoLock } from "./bootstrap";
import { verifyDemoPassword, hashDemoPassword } from "./seed";
import { DEMO_SESSION_COOKIE, signDemoSession, readDemoSession } from "./session";

export { DEMO_SESSION_COOKIE, signDemoSession, readDemoSession };

type DemoAuthUserRow = {
  id: string;
  email: string | null;
  encrypted_password: string;
  raw_user_meta_data: Record<string, unknown>;
};

function toUser(row: DemoAuthUserRow): User {
  return {
    id: row.id,
    aud: "authenticated",
    role: "authenticated",
    email: row.email,
    email_confirmed_at: new Date().toISOString(),
    phone: "",
    confirmed_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: row.raw_user_meta_data ?? {},
    identities: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_anonymous: false,
  } as User;
}

function authError(message: string, code = "demo_auth_error") {
  return { message, code, status: 400, name: "AuthApiError" };
}

/** Cookie-keyed short-lived cache avoids repeated auth.users lookups per page. */
const SESSION_CACHE = new Map<string, { row: DemoAuthUserRow; at: number }>();
const SESSION_CACHE_TTL_MS = 5000;

/** Auth shim operations need the same privilege Supabase Auth uses on auth.users. */
async function withDemoAdmin<T>(fn: (db: PGlite) => Promise<T>): Promise<T> {
  const db = await getDemoDb();
  return withDemoLock(async () => {
    if (getDemoContext().role !== "admin") {
      await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
      setDemoContext("admin", "");
    }
    return fn(db);
  });
}

async function findUserByEmail(email: string): Promise<DemoAuthUserRow | null> {
  return withDemoAdmin(async (db) => {
    const { rows } = await db.query<DemoAuthUserRow>(
      "select id, email, encrypted_password, raw_user_meta_data from auth.users where lower(email) = lower($1)",
      [email],
    );
    return rows[0] ?? null;
  });
}

async function findUserById(id: string): Promise<DemoAuthUserRow | null> {
  return withDemoAdmin(async (db) => {
    const { rows } = await db.query<DemoAuthUserRow>(
      "select id, email, encrypted_password, raw_user_meta_data from auth.users where id = $1",
      [id],
    );
    return rows[0] ?? null;
  });
}

async function setSessionCookie(userId: string): Promise<void> {
  try {
    const store = await cookies();
    store.set(DEMO_SESSION_COOKIE, signDemoSession(userId), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  } catch {
    // Called from a Server Component render; cookie writes are not allowed there.
  }
}

export class DemoAuth {
  async getUser(): Promise<{ data: { user: User | null }; error: null }> {
    try {
      const store = await cookies();
      const raw = store.get(DEMO_SESSION_COOKIE)?.value;
      const userId = readDemoSession(raw);
      if (!userId) return { data: { user: null }, error: null };
      const cached = raw ? SESSION_CACHE.get(raw) : undefined;
      if (cached && Date.now() - cached.at < SESSION_CACHE_TTL_MS) {
        return { data: { user: toUser(cached.row) }, error: null };
      }
      const row = await findUserById(userId);
      if (row && raw) SESSION_CACHE.set(raw, { row, at: Date.now() });
      return { data: { user: row ? toUser(row) : null }, error: null };
    } catch {
      return { data: { user: null }, error: null };
    }
  }

  async signUp(params: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown> };
  }): Promise<{ data: { user: User | null; session: unknown }; error: unknown }> {
    const email = params.email.trim();
    if (!email || params.password.length < 8) {
      return { data: { user: null, session: null }, error: authError("Invalid email or password.") };
    }
    return withDemoAdmin(async (db) => {
      const existing = await db.query<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [email]);
      if (existing.rows.length > 0) {
        return {
          data: { user: null, session: null },
          error: authError("User already registered"),
        };
      }
      const { rows } = await db.query<DemoAuthUserRow>(
        `insert into auth.users (email, encrypted_password, raw_user_meta_data)
         values ($1, $2, $3::jsonb)
         returning id, email, encrypted_password, raw_user_meta_data`,
        [email, hashDemoPassword(params.password), JSON.stringify(params.options?.data ?? {})],
      );
      const user = toUser(rows[0]!);
      await setSessionCookie(user.id);
      return { data: { user, session: { user, access_token: "demo" } }, error: null };
    });
  }

  async signInWithPassword(params: {
    email: string;
    password: string;
  }): Promise<{ data: { user: User | null; session: unknown }; error: unknown }> {
    const row = await findUserByEmail(params.email.trim());
    if (!row || !verifyDemoPassword(params.password, row.encrypted_password)) {
      return {
        data: { user: null, session: null },
        error: authError("Invalid login credentials", "invalid_credentials"),
      };
    }
    const user = toUser(row);
    await setSessionCookie(user.id);
    return { data: { user, session: { user, access_token: "demo" } }, error: null };
  }

  async signOut(): Promise<{ error: null }> {
    SESSION_CACHE.clear();
    try {
      const store = await cookies();
      store.delete(DEMO_SESSION_COOKIE);
    } catch {
      // ignore
    }
    return { error: null };
  }

  async resetPasswordForEmail(): Promise<{ error: null }> {
    // In local demo mode there is no email delivery; the reset form accepts any password.
    return { error: null };
  }

  async updateUser(params: { password?: string }): Promise<{ data: { user: User | null }; error: unknown }> {
    const store = await cookies();
    const userId = readDemoSession(store.get(DEMO_SESSION_COOKIE)?.value);
    if (!userId) return { data: { user: null }, error: authError("Not authenticated") };
    const password = params.password;
    if (!password || password.length < 8) {
      return { data: { user: null }, error: authError("Password must be at least 8 characters") };
    }
    SESSION_CACHE.clear();
    return withDemoAdmin(async (db) => {
      const { rows } = await db.query<DemoAuthUserRow>(
        `update auth.users set encrypted_password = $2
          where id = $1 returning id, email, encrypted_password, raw_user_meta_data`,
        [userId, hashDemoPassword(password)],
      );
      return { data: { user: rows[0] ? toUser(rows[0]) : null }, error: null };
    });
  }

  async exchangeCodeForSession(): Promise<{ error: null }> {
    return { error: null };
  }

  async verifyOtp(): Promise<{ error: null }> {
    return { error: null };
  }

  readonly admin = {
    deleteUser: async (userId: string): Promise<{ data: { user: null }; error: unknown }> => {
      SESSION_CACHE.clear();
      try {
        await withDemoAdmin(async (db) => {
          await db.query("delete from auth.users where id = $1", [userId]);
        });
        return { data: { user: null }, error: null };
      } catch (error) {
        return { data: { user: null }, error };
      }
    },
  };
}
