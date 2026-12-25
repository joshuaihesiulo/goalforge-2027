import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import type { PGlite } from "@electric-sql/pglite";
import { getDemoContext, getDemoDb, setDemoContext, withDemoLock } from "./bootstrap";
import { DEMO_EMAIL, DEMO_PASSWORD, DEMO_SECOND_USER_ID, DEMO_USER_ID, hashDemoPassword, verifyDemoPassword } from "./seed";
import {
  DEMO_ONBOARDING_COOKIE,
  DEMO_SESSION_COOKIE,
  type DemoIdentity,
  readDemoOnboarding,
  readDemoSession,
  signDemoSession,
} from "./session";

export { DEMO_SESSION_COOKIE, signDemoSession, readDemoSession };

interface DemoAccount {
  uid: string;
  email: string;
  name: string;
  passwordHash: string;
  admin: boolean;
}

const ACCOUNTS_COOKIE = "gf_demo_accounts";
const SEED_SECOND_EMAIL = "tunde@goal-force.local";

function identityToUser(identity: DemoIdentity): User {
  return {
    id: identity.uid,
    aud: "authenticated",
    role: "authenticated",
    email: identity.email,
    email_confirmed_at: new Date().toISOString(),
    phone: "",
    confirmed_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { display_name: identity.name },
    identities: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_anonymous: false,
  } as User;
}

function authError(message: string, code = "demo_auth_error") {
  return { message, code, status: 400, name: "AuthApiError" };
}

function accountsFromCookie(raw: string | undefined): DemoAccount[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return Array.isArray(parsed) ? (parsed as DemoAccount[]) : [];
  } catch {
    return [];
  }
}

async function writeAccountsCookie(accounts: DemoAccount[]): Promise<void> {
  try {
    const store = await cookies();
    store.set(ACCOUNTS_COOKIE, Buffer.from(JSON.stringify(accounts.slice(-20)), "utf8").toString("base64url"), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  } catch {
    // Cookie writes are only allowed in Server Actions / Route Handlers.
  }
}

async function readAccountsCookie(): Promise<DemoAccount[]> {
  try {
    const store = await cookies();
    return accountsFromCookie(store.get(ACCOUNTS_COOKIE)?.value);
  } catch {
    return [];
  }
}

async function seededAccounts(): Promise<DemoAccount[]> {
  const hash = hashDemoPassword(DEMO_PASSWORD);
  return [
    { uid: DEMO_USER_ID, email: DEMO_EMAIL, name: "Ada", passwordHash: hash, admin: true },
    { uid: DEMO_SECOND_USER_ID, email: SEED_SECOND_EMAIL, name: "Tunde", passwordHash: hash, admin: false },
  ];
}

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

/**
 * Re-creates the signed-in user in this serverless instance's local PGlite DB
 * (the handle_new_user trigger creates the profile + notification settings).
 */
const PROVISIONED = new Set<string>();

async function ensureDemoUser(identity: DemoIdentity): Promise<void> {
  const store = await cookies();
  const onboarded = readDemoOnboarding(store.get(DEMO_ONBOARDING_COOKIE)?.value);
  const marker = `${identity.uid}:${onboarded?.onboardedAt ?? ""}:${identity.admin}`;
  if (PROVISIONED.has(marker)) return;
  await withDemoAdmin(async (db) => {
    await db.query(
      `insert into auth.users (id, email, encrypted_password, raw_user_meta_data)
       values ($1, $2, '', $3::jsonb)
       on conflict (id) do nothing`,
      [identity.uid, identity.email, JSON.stringify({ display_name: identity.name })],
    );
    if (identity.admin) {
      await db.query("update public.profiles set role = 'admin', display_name = $2 where id = $1", [
        identity.uid,
        identity.name,
      ]);
    }
    if (onboarded?.onboardedAt) {
      await db.query(
        "update public.profiles set onboarded_at = coalesce(onboarded_at, $2::timestamptz) where id = $1",
        [identity.uid, onboarded.onboardedAt],
      );
    }
  });
  PROVISIONED.add(marker);
}

async function setSessionCookie(identity: DemoIdentity): Promise<void> {
  try {
    const store = await cookies();
    store.set(DEMO_SESSION_COOKIE, signDemoSession(identity), {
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
      const identity = readDemoSession(store.get(DEMO_SESSION_COOKIE)?.value);
      if (!identity) return { data: { user: null }, error: null };
      await ensureDemoUser(identity);
      return { data: { user: identityToUser(identity) }, error: null };
    } catch {
      return { data: { user: null }, error: null };
    }
  }

  async signUp(params: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown> };
  }): Promise<{ data: { user: User | null; session: unknown }; error: unknown }> {
    const email = params.email.trim().toLowerCase();
    if (!email || params.password.length < 8) {
      return { data: { user: null, session: null }, error: authError("Invalid email or password.") };
    }
    const existing = [...(await seededAccounts()), ...(await readAccountsCookie())];
    if (existing.some((a) => a.email.toLowerCase() === email)) {
      return { data: { user: null, session: null }, error: authError("User already registered") };
    }
    const uid = randomUUID();
    const name = String(params.options?.data?.display_name ?? email.split("@")[0]);
    const account: DemoAccount = { uid, email, name, passwordHash: hashDemoPassword(params.password), admin: false };
    await writeAccountsCookie([...(await readAccountsCookie()), account]);
    const identity: DemoIdentity = { uid, email, name, admin: false };
    await ensureDemoUser(identity);
    await withDemoAdmin(async (db) => {
      await db.query("update auth.users set encrypted_password = $2 where id = $1", [uid, account.passwordHash]);
    });
    const user = identityToUser(identity);
    await setSessionCookie(identity);
    return { data: { user, session: { user, access_token: "demo" } }, error: null };
  }

  async signInWithPassword(params: {
    email: string;
    password: string;
  }): Promise<{ data: { user: User | null; session: unknown }; error: unknown }> {
    const email = params.email.trim().toLowerCase();
    const candidates = [...(await seededAccounts()), ...(await readAccountsCookie())];
    const account = candidates.find((a) => a.email.toLowerCase() === email);
    if (!account || !verifyDemoPassword(params.password, account.passwordHash)) {
      return {
        data: { user: null, session: null },
        error: authError("Invalid login credentials", "invalid_credentials"),
      };
    }
    const identity: DemoIdentity = { uid: account.uid, email: account.email, name: account.name, admin: account.admin };
    await ensureDemoUser(identity);
    await withDemoAdmin(async (db) => {
      await db.query("update auth.users set encrypted_password = $2 where id = $1", [account.uid, account.passwordHash]);
    });
    const user = identityToUser(identity);
    await setSessionCookie(identity);
    return { data: { user, session: { user, access_token: "demo" } }, error: null };
  }

  async signOut(): Promise<{ error: null }> {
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
    const identity = readDemoSession(store.get(DEMO_SESSION_COOKIE)?.value);
    if (!identity) return { data: { user: null }, error: authError("Not authenticated") };
    const password = params.password;
    if (!password || password.length < 8) {
      return { data: { user: null }, error: authError("Password must be at least 8 characters") };
    }
    const hash = hashDemoPassword(password);
    const accounts = await readAccountsCookie();
    const idx = accounts.findIndex((a) => a.uid === identity.uid);
    if (idx >= 0) {
      accounts[idx]!.passwordHash = hash;
      await writeAccountsCookie(accounts);
    }
    await ensureDemoUser(identity);
    await withDemoAdmin(async (db) => {
      await db.query("update auth.users set encrypted_password = $2 where id = $1", [identity.uid, hash]);
    });
    return { data: { user: identityToUser(identity) }, error: null };
  }

  async exchangeCodeForSession(): Promise<{ error: null }> {
    return { error: null };
  }

  async verifyOtp(): Promise<{ error: null }> {
    return { error: null };
  }

  readonly admin = {
    deleteUser: async (userId: string): Promise<{ data: { user: null }; error: unknown }> => {
      try {
        const accounts = (await readAccountsCookie()).filter((a) => a.uid !== userId);
        await writeAccountsCookie(accounts);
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
