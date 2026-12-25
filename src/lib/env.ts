// Server and public environment accessors. Values are read lazily so that a
// missing integration never crashes the build — only the feature that needs it.

export interface PublicSupabaseEnv {
  url: string;
  anonKey: string;
}

export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "",
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "",
  };
}

const DEMO_PLACEHOLDER_URL = "http://demo.goal-force.local";
const DEMO_PLACEHOLDER_ANON_KEY = "local-demo-anon-key";

export function isFirebaseConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID?.trim() &&
      process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
      process.env.FIREBASE_PRIVATE_KEY?.trim() &&
      process.env.FIREBASE_API_KEY?.trim(),
  );
}

/** Opt-in Firebase (Auth + Firestore) backend. Disabled by default. */
export function isFirebaseMode(): boolean {
  const flag = process.env.DATABASE_PROVIDER?.trim().toLowerCase();
  return flag === "firebase" || (flag === "" && isFirebaseConfigured());
}

/**
 * Keyless local demo mode activates automatically when neither Supabase nor
 * Firebase credentials are present, so the full UI can be tested offline.
 * Set GOALFORGE_DEMO=0 to require real credentials.
 */
export function isDemoMode(): boolean {
  const flag = process.env.GOALFORGE_DEMO?.trim().toLowerCase();
  if (flag === "0" || flag === "false" || flag === "off") return false;
  if (flag === "1" || flag === "true" || flag === "on") return true;
  if (isFirebaseMode() || (getPublicSupabaseEnv().url && getPublicSupabaseEnv().anonKey)) return false;
  return true;
}

export function isSupabaseConfigured(): boolean {
  if (isFirebaseMode() || isDemoMode()) return true;
  const { url, anonKey } = getPublicSupabaseEnv();
  return Boolean(url && anonKey);
}

export function requirePublicSupabaseEnv(): PublicSupabaseEnv {
  const env = getPublicSupabaseEnv();
  if (env.url && env.anonKey) return env;
  if (isFirebaseMode() || isDemoMode()) {
    return { url: DEMO_PLACEHOLDER_URL, anonKey: DEMO_PLACEHOLDER_ANON_KEY };
  }
  throw new Error("SUPABASE_NOT_CONFIGURED");
}

export interface ServerEnv {
  serviceRoleKey: string;
  geminiApiKey: string;
  geminiModel: string;
  resendApiKey: string;
  emailFrom: string;
  cronSecret: string;
  selarCheckoutUrl: string;
  selarWebhookSecret: string;
  selarApiKey: string;
  publicEditionPrice: string;
  supportEmail: string;
}

export function getServerEnv(): ServerEnv {
  return {
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "",
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() ?? "",
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash",
    resendApiKey: process.env.RESEND_API_KEY?.trim() ?? "",
    emailFrom: process.env.EMAIL_FROM?.trim() ?? "",
    cronSecret: process.env.CRON_SECRET?.trim() ?? "",
    selarCheckoutUrl: process.env.SELAR_CHECKOUT_URL?.trim() ?? "",
    selarWebhookSecret: process.env.SELAR_WEBHOOK_SECRET?.trim() ?? "",
    selarApiKey: process.env.SELAR_API_KEY?.trim() ?? "",
    publicEditionPrice: process.env.NEXT_PUBLIC_EDITION_PRICE?.trim() ?? "",
    supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "support@example.com",
  };
}

export function getPublicAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "").replace(/\/+$/, "");
}
