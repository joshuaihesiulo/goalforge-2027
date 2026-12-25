import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { log } from "@/lib/server/logger";
import { verifySelarSignature, type SelarSignatureEncoding } from "@/lib/selar-signature";
import { isAdminConfigured } from "@/lib/supabase/admin";
import { handleSelarWebhook } from "@/server/services/selar";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 200_000;

function signatureEncoding(): SelarSignatureEncoding | "both" {
  const raw = process.env.SELAR_WEBHOOK_SIGNATURE_FORMAT?.trim().toLowerCase();
  if (raw === "hex" || raw === "base64" || raw === "base64url") return raw;
  return "both";
}

function readSignatureHeader(request: NextRequest): string | null {
  const configured = process.env.SELAR_WEBHOOK_HEADER?.trim().toLowerCase();
  const names = [configured, "x-selar-signature", "x-webhook-signature", "x-signature"].filter(
    (name): name is string => Boolean(name),
  );
  for (const name of names) {
    const value = request.headers.get(name);
    if (value) return value;
  }
  return null;
}

/**
 * Selar payment webhook. Every request is verified against the raw body with
 * the configured HMAC secret before any database work. A checkout redirect
 * alone never grants access.
 */
export async function POST(request: NextRequest) {
  if (!isAdminConfigured()) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }

  const secret = getServerEnv().selarWebhookSecret;
  if (!secret) {
    log("error", "selar_webhook_secret_missing", {});
    return NextResponse.json({ ok: false, error: "webhook_not_configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  if (rawBody.length === 0) {
    return NextResponse.json({ ok: false, error: "empty_body" }, { status: 400 });
  }
  if (rawBody.length > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: "payload_too_large" }, { status: 413 });
  }

  const header = readSignatureHeader(request);
  const valid = verifySelarSignature({ rawBody, header, secret, encoding: signatureEncoding() });
  if (!valid) {
    log("warn", "selar_webhook_bad_signature", { has_header: Boolean(header) });
    return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
  }

  const result = await handleSelarWebhook(rawBody);
  return NextResponse.json(
    { ok: result.ok, outcome: result.outcome },
    { status: result.status, headers: { "Cache-Control": "no-store" } },
  );
}
