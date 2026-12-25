import "server-only";
import { headers } from "next/headers";
import { getPublicAppUrl } from "@/lib/env";

/** Absolute origin for auth redirects and checkout return URLs. */
export async function getSiteUrl(): Promise<string> {
  const configured = getPublicAppUrl();
  if (configured) return configured;
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "localhost:3000";
  const proto = headerStore.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Only allow same-site relative redirect targets. */
export function safeNextPath(next: string | null | undefined, fallback = "/home"): string {
  if (!next) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
