import { createHmac, timingSafeEqual } from "node:crypto";

export type SelarSignatureEncoding = "hex" | "base64" | "base64url";

export function computeSelarSignature(rawBody: string, secret: string, encoding: SelarSignatureEncoding = "hex"): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest(encoding);
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

/**
 * Verifies a Selar webhook signature against the raw request body.
 * Selar's exact header name and encoding are configured per deployment
 * (SELAR_WEBHOOK_HEADER / SELAR_WEBHOOK_SIGNATURE_FORMAT) because the public
 * docs are login-gated; confirm against a live test payload before launch.
 * Accepts the signature with or without a "sha256=" prefix.
 */
export function verifySelarSignature(params: {
  rawBody: string;
  header: string | null | undefined;
  secret: string;
  encoding?: SelarSignatureEncoding | "both";
}): boolean {
  const { rawBody, header, secret } = params;
  if (!secret || !header) return false;
  const provided = header.trim().replace(/^sha256=/i, "").trim();
  if (!provided) return false;

  const mode = params.encoding ?? "both";
  const encodings: SelarSignatureEncoding[] =
    mode === "both" ? ["hex", "base64", "base64url"] : [mode];

  let matched = false;
  for (const encoding of encodings) {
    const expected = computeSelarSignature(rawBody, secret, encoding);
    // Evaluate every candidate so timing does not depend on which matched.
    if (safeEqual(provided, expected)) matched = true;
  }
  return matched;
}
