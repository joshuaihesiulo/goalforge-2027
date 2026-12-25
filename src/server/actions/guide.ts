"use server";

import { revalidatePath } from "next/cache";
import { aiFriendlyMessage } from "@/lib/ai/gemini";
import { AiError, type ChatMessage } from "@/lib/ai/types";
import { todayInTimeZone } from "@/lib/domain/dates";
import { formError, formSuccess, str, zodFailure, type FormState } from "@/lib/forms";
import { log, errorMessage } from "@/lib/server/logger";
import { guideMessageSchema } from "@/lib/validation";
import { requireProfile } from "@/server/auth";
import { guideReplyWithAi } from "@/server/services/ai";
import { logAiGeneration } from "@/server/services/ai-log";
import { checkAiQuota } from "@/server/services/ai-quota";
import { trackEvent } from "@/server/services/analytics";
import { buildGuideContext } from "@/server/services/context";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function ensureConversationId(userId: string): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("ai_conversations")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (existing) return (existing as { id: string }).id;

  const { data: created, error } = await supabase
    .from("ai_conversations")
    .insert({ user_id: userId })
    .select("id")
    .single();
  if (error || !created) {
    // Unique race: read again.
    const { data: raced } = await supabase.from("ai_conversations").select("id").eq("user_id", userId).maybeSingle();
    if (raced) return (raced as { id: string }).id;
    throw new Error(`CONVERSATION_CREATE_FAILED:${error?.code ?? "unknown"}`);
  }
  return (created as { id: string }).id;
}

export async function sendGuideMessageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, profile } = await requireProfile();
  const parsed = guideMessageSchema.safeParse({ content: str(formData, "content") });
  if (!parsed.success) return zodFailure(parsed.error);

  const quota = await checkAiQuota("assistant_chat", user.id, profile.timezone);
  if (!quota.allowed) return formError(quota.message, { upgrade: quota.upgrade });

  const supabase = await createSupabaseServerClient();
  const startedAt = Date.now();
  let model = "";
  let conversationId: string | null = null;
  let userMessageSaved = false;

  try {
    conversationId = await ensureConversationId(user.id);

    const { error: userInsertError } = await supabase.from("ai_messages").insert({
      user_id: user.id,
      conversation_id: conversationId,
      role: "user",
      content: parsed.data.content,
    });
    if (userInsertError) throw new Error(`MESSAGE_SAVE_FAILED:${userInsertError.code ?? "unknown"}`);
    userMessageSaved = true;

    const { data: history } = await supabase
      .from("ai_messages")
      .select("role, content")
      .eq("user_id", user.id)
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(14);

    const ordered: ChatMessage[] = ((history as { role: "user" | "assistant"; content: string }[] | null) ?? [])
      .reverse()
      .map((message) => ({ role: message.role, content: message.content }));

    const context = await buildGuideContext({
      userId: user.id,
      displayName: profile.display_name,
      timezone: profile.timezone,
      today: todayInTimeZone(profile.timezone),
    });

    const result = await guideReplyWithAi({ context, messages: ordered });
    model = result.model;
    const reply = result.reply.trim();
    if (!reply) throw new AiError("AI_INVALID_OUTPUT");

    const { error: assistantInsertError } = await supabase.from("ai_messages").insert({
      user_id: user.id,
      conversation_id: conversationId,
      role: "assistant",
      content: reply.slice(0, 8000),
    });
    if (assistantInsertError) throw new Error(`MESSAGE_SAVE_FAILED:${assistantInsertError.code ?? "unknown"}`);

    await supabase
      .from("ai_conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conversationId)
      .eq("user_id", user.id);

    await logAiGeneration({
      userId: user.id,
      kind: "assistant_chat",
      status: "success",
      model,
      latencyMs: result.latencyMs,
    });
    await trackEvent(user.id, "guide_message_sent", {});

    revalidatePath("/guide");
    revalidatePath("/", "layout");
    return formSuccess("Reply received.", { answer: reply });
  } catch (error) {
    const isAiFailure = error instanceof AiError;
    const code = isAiFailure ? error.code : "AI_UNAVAILABLE";
    await logAiGeneration({
      userId: user.id,
      kind: "assistant_chat",
      status: "error",
      model,
      errorCode: code,
      latencyMs: Date.now() - startedAt,
    });
    log("warn", "guide_message_failed", {
      code,
      has_conversation: Boolean(conversationId),
      user_message_saved: userMessageSaved,
      reason: errorMessage(error).slice(0, 120),
    });
    revalidatePath("/guide");
    if (isAiFailure) {
      return formError(
        userMessageSaved
          ? `Your message was saved, but ${aiFriendlyMessage(error).replace(/^./, (c) => c.toLowerCase())}`
          : aiFriendlyMessage(error),
      );
    }
    return formError(
      userMessageSaved
        ? "Your message was saved, but we couldn't get a reply. Please try again."
        : "We couldn't send your message. Please try again.",
    );
  }
}

/** Clears the signed-in user's AI Guide conversation history. */
export async function clearGuideHistoryAction(): Promise<{ ok: boolean; error?: string }> {
  const { user } = await requireProfile();
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("ai_messages").delete().eq("user_id", user.id);
    if (error) throw error;
    await trackEvent(user.id, "guide_history_cleared", {});
    revalidatePath("/guide");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    log("error", "guide_clear_failed", { reason: errorMessage(error).slice(0, 100) });
    return { ok: false, error: "We couldn't clear the conversation. Please try again." };
  }
}
