import { z } from "zod";
import { addDays, diffDays, isDateOnly } from "./dates";

export const PRIORITY_VALUES = ["low", "medium", "high"] as const;
export const ROUTINE_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export const PLAN_LIMITS = {
  minMilestones: 3,
  maxMilestones: 6,
  maxTasksPerMilestone: 5,
  maxTotalTasks: 24,
  maxHorizonDays: 730,
} as const;

// ---------------------------------------------------------------------------
// AI output schemas (validated before anything is saved or shown as a draft)
// ---------------------------------------------------------------------------

const aiTaskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  notes: z.string().trim().max(300).default(""),
  dueInDays: z.number().int().min(0).max(PLAN_LIMITS.maxHorizonDays),
  priority: z.enum(PRIORITY_VALUES).default("medium"),
  estimateMinutes: z.number().int().min(5).max(240).optional(),
});

const aiMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(400).default(""),
  dueInDays: z.number().int().min(0).max(PLAN_LIMITS.maxHorizonDays),
  tasks: z.array(aiTaskSchema).min(1).max(PLAN_LIMITS.maxTasksPerMilestone),
});

export const aiPlanSchema = z.object({
  outcome: z.string().trim().min(3).max(240),
  successDefinition: z.string().trim().min(3).max(500),
  assumptions: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
  milestones: z
    .array(aiMilestoneSchema)
    .min(PLAN_LIMITS.minMilestones)
    .max(PLAN_LIMITS.maxMilestones),
  obstacles: z
    .array(
      z.object({
        obstacle: z.string().trim().min(2).max(240),
        response: z.string().trim().min(2).max(400),
      }),
    )
    .min(1)
    .max(5),
  weeklyRoutine: z
    .array(
      z.object({
        day: z.enum(ROUTINE_DAYS),
        activity: z.string().trim().min(2).max(160),
        minutes: z.number().int().min(10).max(480),
      }),
    )
    .max(7)
    .default([]),
});

export type AiPlan = z.infer<typeof aiPlanSchema>;

export const aiClarifySchema = z.object({
  needsClarification: z.boolean(),
  questions: z.array(z.string().trim().min(3).max(220)).max(3).default([]),
  title: z.string().trim().max(160).default(""),
  targetOutcome: z.string().trim().max(400).default(""),
  successDefinition: z.string().trim().max(400).default(""),
  assumptions: z.array(z.string().trim().min(1).max(240)).max(4).default([]),
});

export type AiClarify = z.infer<typeof aiClarifySchema>;

export interface ClarifySuggestion {
  title: string;
  targetOutcome: string;
  successDefinition: string;
  assumptions: string[];
}

export type ClarifyResult =
  | { type: "questions"; questions: string[] }
  | { type: "suggestion"; suggestion: ClarifySuggestion };

export function normalizeClarify(ai: AiClarify): ClarifyResult {
  if (ai.needsClarification) {
    if (ai.questions.length === 0) throw new Error("Clarification requested without questions");
    return { type: "questions", questions: ai.questions.slice(0, 3) };
  }
  if (ai.title.length < 2 || ai.targetOutcome.length < 3) {
    throw new Error("Clarification suggestion is incomplete");
  }
  return {
    type: "suggestion",
    suggestion: {
      title: ai.title,
      targetOutcome: ai.targetOutcome,
      successDefinition: ai.successDefinition,
      assumptions: ai.assumptions,
    },
  };
}

export const aiReviewSummarySchema = z.object({
  summary: z.string().trim().min(10).max(1200),
});

// ---------------------------------------------------------------------------
// Plan drafts (what the user reviews, edits and applies)
// ---------------------------------------------------------------------------

const optionalDateOnly = z
  .string()
  .default("")
  .refine((value) => value === "" || isDateOnly(value), { message: "Invalid date" });

export const draftTaskSchema = z.object({
  key: z.string().min(1).max(60),
  title: z.string().trim().min(1).max(160),
  notes: z.string().trim().max(300).default(""),
  priority: z.enum(PRIORITY_VALUES).default("medium"),
  dueDate: optionalDateOnly,
  estimateMinutes: z.number().int().min(5).max(240).nullable().default(null),
});

export const draftMilestoneSchema = z.object({
  key: z.string().min(1).max(60),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(400).default(""),
  dueDate: optionalDateOnly,
  tasks: z.array(draftTaskSchema).max(8).default([]),
});

export const draftObstacleSchema = z.object({
  obstacle: z.string().trim().min(1).max(240),
  response: z.string().trim().min(1).max(400),
});

export const draftRoutineItemSchema = z.object({
  day: z.string().trim().min(2).max(12),
  activity: z.string().trim().min(1).max(160),
  minutes: z.number().int().min(5).max(480),
});

export const planDraftPayloadSchema = z
  .object({
    outcome: z.string().trim().max(240).default(""),
    successDefinition: z.string().trim().max(500).default(""),
    assumptions: z.array(z.string().trim().min(1).max(240)).max(8).default([]),
    obstacles: z.array(draftObstacleSchema).max(8).default([]),
    weeklyRoutine: z.array(draftRoutineItemSchema).max(14).default([]),
    milestones: z.array(draftMilestoneSchema).min(1).max(10),
  })
  .superRefine((payload, ctx) => {
    const keys = new Set<string>();
    for (const milestone of payload.milestones) {
      if (keys.has(milestone.key)) {
        ctx.addIssue({ code: "custom", message: "Duplicate milestone key", path: ["milestones"] });
      }
      keys.add(milestone.key);
      for (const task of milestone.tasks) {
        if (keys.has(task.key)) {
          ctx.addIssue({ code: "custom", message: "Duplicate task key", path: ["milestones"] });
          return;
        }
        keys.add(task.key);
      }
    }
  });

export type DraftTask = z.infer<typeof draftTaskSchema>;
export type DraftMilestone = z.infer<typeof draftMilestoneSchema>;
export type PlanDraftPayload = z.infer<typeof planDraftPayloadSchema>;

/**
 * Turns a validated AI plan into a draft payload anchored to real dates.
 * Times are clamped so no suggested date falls outside the goal's target date.
 */
export function buildDraftFromAi(
  ai: AiPlan,
  options: { today: string; targetDate: string | null },
): PlanDraftPayload {
  if (!isDateOnly(options.today)) throw new Error("Invalid reference date");
  const hasTarget = options.targetDate !== null && isDateOnly(options.targetDate);
  const horizon = hasTarget
    ? Math.max(0, Math.min(PLAN_LIMITS.maxHorizonDays, diffDays(options.targetDate!, options.today)))
    : 365;

  let taskCounter = 0;
  const milestones: DraftMilestone[] = ai.milestones.map((milestone, mIndex) => {
    const milestoneOffset = Math.min(milestone.dueInDays, horizon);
    const milestoneDue = addDays(options.today, milestoneOffset);
    return {
      key: `m${mIndex + 1}`,
      title: milestone.title,
      description: milestone.description,
      dueDate: milestoneDue,
      tasks: milestone.tasks.map((task) => {
        taskCounter += 1;
        const taskOffset = Math.min(task.dueInDays, milestoneOffset);
        return {
          key: `t${taskCounter}`,
          title: task.title,
          notes: task.notes,
          priority: task.priority,
          dueDate: addDays(options.today, taskOffset),
          estimateMinutes: task.estimateMinutes ?? null,
        };
      }),
    };
  });

  return {
    outcome: ai.outcome,
    successDefinition: ai.successDefinition,
    assumptions: ai.assumptions,
    obstacles: ai.obstacles,
    weeklyRoutine: ai.weeklyRoutine,
    milestones,
  };
}

/** Counts what applying a draft would add. */
export function summarizeDraft(payload: PlanDraftPayload): { milestones: number; tasks: number } {
  return {
    milestones: payload.milestones.length,
    tasks: payload.milestones.reduce((sum, m) => sum + m.tasks.length, 0),
  };
}

// ---------------------------------------------------------------------------
// Gemini JSON schema helper
// ---------------------------------------------------------------------------

/** Standard JSON Schema with keywords Gemini's structured output rejects stripped out. */
export function toAiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  return stripSchemaKeywords(json) as Record<string, unknown>;
}

function stripSchemaKeywords(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSchemaKeywords);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (key === "$schema" || key === "$id" || key === "additionalProperties" || key === "default") continue;
      out[key] = stripSchemaKeywords(inner);
    }
    return out;
  }
  return value;
}
