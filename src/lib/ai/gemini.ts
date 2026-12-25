import "server-only";
import { GoogleGenAI } from "@google/genai";
import { getServerEnv, isDemoMode, isFirebaseMode } from "@/lib/env";
import { getDemoAiProvider } from "@/lib/demo/ai";
import { AiError, type AiProvider, type JsonGenerationRequest, type TextGenerationRequest } from "./types";

const JSON_TIMEOUT_MS = 60_000;
const TEXT_TIMEOUT_MS = 45_000;

function mapSdkError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const status =
    error && typeof error === "object" && "status" in error && typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;

  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return new AiError("AI_TIMEOUT");
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|rate limit|quota/i.test(message)) {
    return new AiError("AI_RATE_LIMITED");
  }
  if (status === 401 || status === 403 || /API key|PERMISSION_DENIED|UNAUTHENTICATED/i.test(message)) {
    return new AiError("AI_NOT_CONFIGURED");
  }
  if (/invalid.*(json schema|argument)|INVALID_ARGUMENT/i.test(message)) {
    return new AiError("AI_UNAVAILABLE", "The AI request was rejected as invalid.");
  }
  return new AiError("AI_UNAVAILABLE");
}

function parseJsonText(raw: string): unknown {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  if (!trimmed) throw new AiError("AI_INVALID_OUTPUT");
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    throw new AiError("AI_INVALID_OUTPUT");
  }
}

export class GeminiProvider implements AiProvider {
  readonly name = "gemini";
  readonly model: string;
  private readonly client: GoogleGenAI | null;

  constructor(options: { apiKey: string; model: string }) {
    this.model = options.model;
    this.client = options.apiKey ? new GoogleGenAI({ apiKey: options.apiKey }) : null;
  }

  private requireClient(): GoogleGenAI {
    if (!this.client) throw new AiError("AI_NOT_CONFIGURED");
    return this.client;
  }

  async generateJson(request: JsonGenerationRequest): Promise<unknown> {
    const client = this.requireClient();
    try {
      const response = await client.models.generateContent({
        model: this.model,
        contents: request.prompt,
        config: {
          systemInstruction: request.system,
          responseMimeType: "application/json",
          responseJsonSchema: request.schema,
          temperature: request.temperature ?? 0.4,
          maxOutputTokens: request.maxOutputTokens ?? 4096,
          abortSignal: AbortSignal.timeout(JSON_TIMEOUT_MS),
        },
      });

      const finishReason = response.candidates?.[0]?.finishReason;
      if (response.promptFeedback?.blockReason) throw new AiError("AI_BLOCKED");
      if (finishReason && !["STOP", "MAX_TOKENS"].includes(String(finishReason))) {
        throw new AiError("AI_BLOCKED");
      }

      let text: string | undefined;
      try {
        text = response.text;
      } catch {
        throw new AiError("AI_INVALID_OUTPUT");
      }
      return parseJsonText(text ?? "");
    } catch (error) {
      throw mapSdkError(error);
    }
  }

  async generateText(request: TextGenerationRequest): Promise<string> {
    const client = this.requireClient();
    try {
      const response = await client.models.generateContent({
        model: this.model,
        contents: request.messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        config: {
          systemInstruction: request.system,
          temperature: request.temperature ?? 0.6,
          maxOutputTokens: request.maxOutputTokens ?? 1200,
          abortSignal: AbortSignal.timeout(TEXT_TIMEOUT_MS),
        },
      });

      if (response.promptFeedback?.blockReason) throw new AiError("AI_BLOCKED");
      const finishReason = response.candidates?.[0]?.finishReason;
      if (finishReason && !["STOP", "MAX_TOKENS"].includes(String(finishReason))) {
        throw new AiError("AI_BLOCKED");
      }

      let text: string | undefined;
      try {
        text = response.text;
      } catch {
        throw new AiError("AI_INVALID_OUTPUT");
      }
      const trimmed = text?.trim();
      if (!trimmed) throw new AiError("AI_INVALID_OUTPUT");
      return trimmed.slice(0, 6000);
    } catch (error) {
      throw mapSdkError(error);
    }
  }
}

export function getAiProvider(): AiProvider {
  if (isDemoMode() && !isFirebaseMode()) return getDemoAiProvider();
  const { geminiApiKey, geminiModel } = getServerEnv();
  return new GeminiProvider({ apiKey: geminiApiKey, model: geminiModel });
}

export function aiFriendlyMessage(error: unknown): string {
  const code = error instanceof AiError ? error.code : "AI_UNAVAILABLE";
  switch (code) {
    case "AI_NOT_CONFIGURED":
      return "AI features aren't set up yet. Add a valid GEMINI_API_KEY on the server and try again.";
    case "AI_RATE_LIMITED":
      return "The AI helper is busy right now. Your work is saved — please try again in a minute.";
    case "AI_TIMEOUT":
      return "The AI helper took too long to respond. Nothing was changed — please try again.";
    case "AI_BLOCKED":
      return "The AI helper couldn't answer that request. Try rephrasing it.";
    case "AI_INVALID_OUTPUT":
      return "The AI helper's response couldn't be read, so nothing was changed. Please try again.";
    default:
      return "The AI helper is unavailable right now. Your saved work is safe — please try again.";
  }
}
