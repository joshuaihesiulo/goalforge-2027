import { createHmac, timingSafeEqual } from "node:crypto";

export const DEMO_SESSION_COOKIE = "gf_demo_session";
const DEMO_SECRET = "goal-force-local-demo-session-v1";

export function signDemoSession(userId: string): string {
  const sig = createHmac("sha256", DEMO_SECRET).update(userId).digest("hex");
  return `${userId}.${sig}`;
}

export function readDemoSession(value: string | undefined | null): string | null {
  if (!value) return null;
  const idx = value.lastIndexOf(".");
  if (idx <= 0) return null;
  const userId = value.slice(0, idx);
  const provided = value.slice(idx + 1);
  const expected = createHmac("sha256", DEMO_SECRET).update(userId).digest("hex");
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return /^[0-9a-f-]{36}$/i.test(userId) ? userId : null;
}
