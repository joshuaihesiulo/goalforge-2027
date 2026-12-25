import "server-only";
import { getServerEnv } from "@/lib/env";
import { log } from "@/lib/server/logger";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function textToHtml(text: string): string {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((chunk) => `<p style="margin:0 0 14px;line-height:1.6;color:#262626">${escapeHtml(chunk).replace(/\n/g, "<br />")}</p>`)
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f5f0e8;padding:24px;font-family:Arial,Helvetica,sans-serif"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e7e2d9;border-radius:14px;padding:28px"><p style="margin:0 0 18px;font-size:13px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:#6b6b6b">GOAL-FORCE 2027</p>${paragraphs}<p style="margin:22px 0 0;font-size:13px;color:#6b6b6b">Plan. Organise. Achieve.</p></div></body></html>`;
}

/** Sends a transactional email through Resend's HTTP API (no SDK dependency). */
export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const env = getServerEnv();
  if (!env.resendApiKey || !env.emailFrom) return { ok: false, error: "email_not_configured" };
  if (!params.to || !params.to.includes("@")) return { ok: false, error: "invalid_recipient" };

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [params.to],
        subject: params.subject.slice(0, 180),
        text: params.text,
        html: textToHtml(params.text),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      log("warn", "email_send_failed", { status: response.status });
      return { ok: false, error: `http_${response.status}` };
    }
    return { ok: true };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    log("warn", "email_send_failed", { reason: name });
    return { ok: false, error: name === "TimeoutError" ? "timeout" : "network" };
  }
}

export function isEmailConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.resendApiKey && env.emailFrom);
}
