import { createHmac, timingSafeEqual } from "node:crypto";

export const DEMO_SESSION_COOKIE = "gf_demo_session";
export const DEMO_ONBOARDING_COOKIE = "gf_demo_onboarded";
const DEMO_SECRET = "goal-force-local-demo-session-v1";

export interface DemoIdentity {
  uid: string;
  email: string;
  name: string;
  admin: boolean;
}

function signPayload(payload: string): string {
  const sig = createHmac("sha256", DEMO_SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function readSigned(value: string | undefined | null): string | null {
  if (!value) return null;
  const idx = value.lastIndexOf(".");
  if (idx <= 0) return null;
  const payload = value.slice(0, idx);
  const provided = value.slice(idx + 1);
  const expected = createHmac("sha256", DEMO_SECRET).update(payload).digest("hex");
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return payload;
}

/**
 * Stateless demo session: the signed cookie carries the identity so any Vercel
 * serverless instance (each with its own in-memory PGlite) recognises the user.
 */
export function signDemoSession(identity: DemoIdentity): string {
  return signPayload(Buffer.from(JSON.stringify(identity), "utf8").toString("base64url"));
}

export function readDemoSession(value: string | undefined | null): DemoIdentity | null {
  const payload = readSigned(value);
  if (!payload) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<DemoIdentity>;
    if (!parsed.uid || !/^[0-9a-f-]{36}$/i.test(parsed.uid) || !parsed.email) return null;
    return {
      uid: parsed.uid,
      email: String(parsed.email),
      name: String(parsed.name ?? parsed.email.split("@")[0]),
      admin: Boolean(parsed.admin),
    };
  } catch {
    return null;
  }
}

export interface DemoOnboardingState {
  onboardedAt: string;
  answers: Record<string, unknown>;
}

export function signDemoOnboarding(state: DemoOnboardingState): string {
  return signPayload(Buffer.from(JSON.stringify(state), "utf8").toString("base64url"));
}

export function readDemoOnboarding(value: string | undefined | null): DemoOnboardingState | null {
  const payload = readSigned(value);
  if (!payload) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<DemoOnboardingState>;
    return {
      onboardedAt: String(parsed.onboardedAt ?? ""),
      answers: (parsed.answers ?? {}) as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}
