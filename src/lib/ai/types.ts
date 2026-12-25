export type AiErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_RATE_LIMITED"
  | "AI_TIMEOUT"
  | "AI_UNAVAILABLE"
  | "AI_INVALID_OUTPUT"
  | "AI_BLOCKED";

export class AiError extends Error {
  readonly code: AiErrorCode;

  constructor(code: AiErrorCode, message?: string) {
    super(message ?? code);
    this.name = "AiError";
    this.code = code;
  }
}

export function isAiError(error: unknown): error is AiError {
  return error instanceof AiError;
}

export interface JsonGenerationRequest {
  system: string;
  prompt: string;
  /** JSON Schema describing the expected object. */
  schema: Record<string, unknown>;
  maxOutputTokens?: number;
  temperature?: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface TextGenerationRequest {
  system: string;
  messages: ChatMessage[];
  maxOutputTokens?: number;
  temperature?: number;
}

/**
 * Small provider surface so Gemini can be replaced (OpenAI, OpenRouter, ...)
 * without touching prompts, usage limits or persistence.
 */
export interface AiProvider {
  readonly name: string;
  readonly model: string;
  generateJson(request: JsonGenerationRequest): Promise<unknown>;
  generateText(request: TextGenerationRequest): Promise<string>;
}
