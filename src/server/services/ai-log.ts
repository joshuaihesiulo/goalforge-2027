import "server-only";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AiGenerationKind } from "@/lib/db/types";
import { log } from "@/lib/server/logger";

export interface AiGenerationEntry {
  userId: string;
  kind: AiGenerationKind;
  status: "success" | "error";
  provider?: string;
  model?: string;
  errorCode?: string | null;
  latencyMs?: number | null;
}

/**
 * Records one AI request for usage limits and the admin success-rate view.
 * Logging failures are swallowed: they must never break the user's request.
 */
export async function logAiGeneration(entry: AiGenerationEntry): Promise<void> {
  const record = {
    user_id: entry.userId,
    kind: entry.kind,
    provider: entry.provider ?? "gemini",
    model: (entry.model ?? "").slice(0, 80),
    status: entry.status,
    error_code: entry.errorCode ? entry.errorCode.slice(0, 60) : null,
    latency_ms:
      entry.latencyMs === null || entry.latencyMs === undefined
        ? null
        : Math.max(0, Math.min(600_000, Math.round(entry.latencyMs))),
  };
  try {
    if (isAdminConfigured()) {
      const admin = await createAdminClient();
      const { error } = await admin.from("ai_generations").insert(record);
      if (error) log("warn", "ai_log_failed", { kind: entry.kind, code: error.code });
      return;
    }
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("ai_generations").insert(record);
    if (error) log("warn", "ai_log_failed", { kind: entry.kind, code: error.code });
  } catch {
    log("warn", "ai_log_failed", { kind: entry.kind });
  }
}
