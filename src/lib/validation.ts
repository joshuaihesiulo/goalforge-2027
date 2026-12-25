import { z } from "zod";
import { GOAL_CATEGORY_VALUES, OBSTACLES, EXPERIENCE_LEVELS, WEEKLY_TIME_OPTIONS } from "@/lib/domain/categories";
import { isDateOnly, isValidTimeZone } from "@/lib/domain/dates";
import { PRIORITY_VALUES, ROUTINE_DAYS } from "@/lib/domain/plans";
import { buildRecurrenceRule, isValidRecurrenceRule } from "@/lib/domain/recurrence";
import { editionSettingsSchema, limitsSettingsSchema } from "@/lib/domain/access";

export const AREA_OPTIONS = [
  { value: "personal", label: "Personal growth" },
  { value: "career", label: "Career" },
  { value: "education", label: "Education & skills" },
  { value: "business", label: "Business" },
  { value: "financial", label: "Money & savings" },
  { value: "creative", label: "Creative work & content" },
  { value: "health", label: "Health & wellbeing" },
  { value: "relationships", label: "Relationships & community" },
  { value: "spiritual", label: "Faith & purpose" },
  { value: "other", label: "Other" },
] as const;

export const AREA_VALUES = AREA_OPTIONS.map((a) => a.value) as [string, ...string[]];
export const OBSTACLE_VALUES = OBSTACLES.map((o) => o.value) as [string, ...string[]];
export const EXPERIENCE_VALUES = EXPERIENCE_LEVELS.map((e) => e.value) as [string, ...string[]];
export const WEEKLY_MINUTE_VALUES = WEEKLY_TIME_OPTIONS.map((o) => o.value) as [number, ...number[]];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uuidSchema = z.string().regex(UUID_RE, "Invalid identifier");
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, "Enter your email address")
  .max(254, "Email is too long")
  .regex(EMAIL_RE, "Enter a valid email address");

const emptyToNull = (value: unknown) => (value === "" || value === null || value === undefined ? null : value);

export const optionalDateSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .refine((value) => isDateOnly(value), "Enter a valid date")
    .nullable(),
);

export function optionalIntSchema(min: number, max: number, message: string) {
  return z.preprocess(
    emptyToNull,
    z.coerce
      .number({ error: message })
      .int(message)
      .min(min, message)
      .max(max, message)
      .nullable(),
  );
}

export function finiteNumberSchema(min: number, max: number, message: string) {
  return z.preprocess(
    emptyToNull,
    z.coerce.number({ error: message }).finite(message).min(min, message).max(max, message).nullable(),
  );
}

function requiredNumber(min: number, max: number, message: string) {
  return z.coerce.number({ error: message }).finite(message).min(min, message).max(max, message);
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const signUpSchema = z.object({
  display_name: z.string().trim().min(2, "Enter your name (at least 2 characters)").max(60, "Name is too long"),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(72, "Password is too long")
    .regex(/[A-Za-z]/, "Include at least one letter")
    .regex(/[0-9]/, "Include at least one number"),
  accepted_terms: z.literal("on", { error: "Please accept the terms to create an account" }),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(72),
});

export const emailOnlySchema = z.object({ email: emailSchema });

export const passwordUpdateSchema = z
  .object({
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(72, "Password is too long")
      .regex(/[A-Za-z]/, "Include at least one letter")
      .regex(/[0-9]/, "Include at least one number"),
    confirm_password: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

// ---------------------------------------------------------------------------
// Onboarding & profile
// ---------------------------------------------------------------------------

export const onboardingSchema = z.object({
  areas: z
    .array(z.string().trim().min(1).max(80))
    .max(10)
    .refine(
      (values) => values.every((value) => (AREA_VALUES as readonly string[]).includes(value) || value.startsWith("other:")),
      "Choose a listed area or write in your own",
    ),
  ambitions: z.string().trim().max(1000, "Keep this under 1000 characters"),
  motivation: z.string().trim().max(600, "Keep this under 600 characters"),
  experience_level: z.preprocess(emptyToNull, z.enum(EXPERIENCE_VALUES).nullable()),
  weekly_minutes: z.preprocess(
    emptyToNull,
    z.coerce
      .number()
      .int()
      .refine((value) => value === 0 || (WEEKLY_MINUTE_VALUES as number[]).includes(value), "Choose a weekly time option")
      .nullable(),
  ),
  resources: z.string().trim().max(600, "Keep this under 600 characters"),
  obstacles: z.array(z.enum(OBSTACLE_VALUES)).max(7),
  obstacle_other: z.string().trim().max(200, "Keep this under 200 characters"),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const profileUpdateSchema = z.object({
  display_name: z.string().trim().min(2, "Enter your name (at least 2 characters)").max(60, "Name is too long"),
  timezone: z.string().trim().refine((value) => isValidTimeZone(value), "Choose a valid time zone"),
});

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

export const goalInputSchema = z
  .object({
    title: z.string().trim().min(2, "Give your goal a clear title").max(120, "Keep the title under 120 characters"),
    category: z.enum(GOAL_CATEGORY_VALUES as [string, ...string[]], { error: "Choose a category" }),
    custom_category: z.string().trim().max(40, "Keep the custom category under 40 characters").default(""),
    description: z.string().trim().max(600, "Keep the description under 600 characters").default(""),
    target_outcome: z.string().trim().max(300, "Keep the outcome under 300 characters").default(""),
    success_definition: z.string().trim().max(500, "Keep the definition of success under 500 characters").default(""),
    target_date: optionalDateSchema,
    priority: z.enum(PRIORITY_VALUES, { error: "Choose a priority" }),
    is_top_priority: z.boolean(),
    progress_mode: z.enum(["milestones", "manual"]),
    manual_start: finiteNumberSchema(0, 9_999_999_999, "Enter a valid starting value"),
    manual_current: finiteNumberSchema(0, 9_999_999_999, "Enter a valid current value"),
    manual_target: finiteNumberSchema(0, 9_999_999_999, "Enter a valid target value"),
    manual_unit: z.string().trim().max(20, "Keep the unit under 20 characters").default(""),
  })
  .superRefine((data, ctx) => {
    if (data.category === "other" && data.custom_category.length < 2) {
      ctx.addIssue({ code: "custom", message: "Name your custom category", path: ["custom_category"] });
    }
    if (data.progress_mode === "manual") {
      if (data.manual_target === null) {
        ctx.addIssue({ code: "custom", message: "Add a target value", path: ["manual_target"] });
      } else if (data.manual_start !== null && data.manual_target === data.manual_start) {
        ctx.addIssue({ code: "custom", message: "Target must differ from the starting value", path: ["manual_target"] });
      }
      if (data.manual_current === null) {
        ctx.addIssue({ code: "custom", message: "Add your current value", path: ["manual_current"] });
      }
    }
  });

export type GoalInput = z.infer<typeof goalInputSchema>;

export const goalStatusSchema = z.enum(["not_started", "in_progress", "completed", "paused"]);

export const clarifyRequestSchema = z.object({
  idea: z.string().trim().min(8, "Describe your idea in a few more words").max(500, "Keep it under 500 characters"),
  areas: z.array(z.string().trim().max(40)).max(12).default([]),
  weekly_minutes: z.preprocess(emptyToNull, z.coerce.number().int().min(0).max(10080).nullable()).default(null),
  obstacles: z.array(z.string().trim().max(40)).max(8).default([]),
  experience_level: z.string().trim().max(30).nullable().default(null),
  answers: z
    .array(z.object({ question: z.string().trim().min(1).max(240), answer: z.string().trim().max(500) }))
    .max(2)
    .default([]),
});

// ---------------------------------------------------------------------------
// Milestones, tasks, progress
// ---------------------------------------------------------------------------

export const milestoneInputSchema = z.object({
  title: z.string().trim().min(2, "Give the milestone a title").max(160, "Keep the title under 160 characters"),
  description: z.string().trim().max(400, "Keep the description under 400 characters").default(""),
  due_date: optionalDateSchema,
});

export const RECURRENCE_PRESET_VALUES = ["none", "daily", "weekly", "weekdays", "monthly"] as const;
export type RecurrencePresetValue = (typeof RECURRENCE_PRESET_VALUES)[number];

export const taskInputSchema = z
  .object({
    goal_id: z.preprocess(emptyToNull, uuidSchema.nullable()),
    milestone_id: z.preprocess(emptyToNull, uuidSchema.nullable()),
    title: z.string().trim().min(2, "Give the task a clear action").max(160, "Keep the title under 160 characters"),
    notes: z.string().trim().max(600, "Keep notes under 600 characters").default(""),
    priority: z.enum(PRIORITY_VALUES, { error: "Choose a priority" }),
    due_date: optionalDateSchema,
    estimate_minutes: optionalIntSchema(1, 1440, "Enter minutes between 1 and 1440"),
    recurrence_preset: z.enum(RECURRENCE_PRESET_VALUES),
    recurrence_until: optionalDateSchema,
  })
  .superRefine((data, ctx) => {
    if (data.recurrence_preset === "none") {
      if (data.recurrence_until) {
        ctx.addIssue({ code: "custom", message: "Choose a repeat option first", path: ["recurrence_until"] });
      }
      return;
    }
    if (!data.due_date) {
      ctx.addIssue({ code: "custom", message: "Add a due date so the repeat can be scheduled", path: ["due_date"] });
    }
    if (data.due_date && data.recurrence_until && data.recurrence_until < data.due_date) {
      ctx.addIssue({ code: "custom", message: "Repeat end date must be on or after the due date", path: ["recurrence_until"] });
    }
  });

export type TaskInput = z.infer<typeof taskInputSchema>;

export function ruleFromTaskInput(input: Pick<TaskInput, "recurrence_preset" | "recurrence_until">): string | null {
  if (input.recurrence_preset === "none") return null;
  const base = {
    daily: { freq: "DAILY" as const, interval: 1 },
    weekly: { freq: "WEEKLY" as const, interval: 1 },
    weekdays: { freq: "WEEKLY" as const, interval: 1, byDay: [0, 1, 2, 3, 4] },
    monthly: { freq: "MONTHLY" as const, interval: 1 },
  }[input.recurrence_preset];
  return buildRecurrenceRule({ ...base, ...(input.recurrence_until ? { until: input.recurrence_until } : {}) });
}

export const recurrenceRuleSchema = z
  .string()
  .trim()
  .max(120)
  .refine((value) => isValidRecurrenceRule(value), "Invalid repeat rule");

export const progressUpdateSchema = z.object({
  current_value: requiredNumber(0, 9_999_999_999, "Enter a valid number"),
  note: z.string().trim().max(300, "Keep the note under 300 characters").default(""),
});

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export const checkInInputSchema = z
  .object({
    kind: z.enum(["weekly", "monthly"]),
    period_start: z.string().refine((value) => isDateOnly(value), "Invalid period"),
    period_end: z.string().refine((value) => isDateOnly(value), "Invalid period"),
    went_well: z.string().trim().max(1500, "Keep this under 1500 characters").default(""),
    was_difficult: z.string().trim().max(1500, "Keep this under 1500 characters").default(""),
    next_steps: z.string().trim().max(1500, "Keep this under 1500 characters").default(""),
    complete: z.boolean(),
  })
  .refine((data) => data.period_start <= data.period_end, { message: "Invalid period", path: ["period_end"] })
  .refine((data) => !data.complete || data.went_well.length + data.was_difficult.length + data.next_steps.length > 0, {
    message: "Write at least one reflection before completing the review",
    path: ["went_well"],
  });

// ---------------------------------------------------------------------------
// AI Guide
// ---------------------------------------------------------------------------

export const guideMessageSchema = z.object({
  content: z.string().trim().min(1, "Write a message first").max(2000, "Keep messages under 2000 characters"),
});

// ---------------------------------------------------------------------------
// Notifications & settings
// ---------------------------------------------------------------------------

export const notificationSettingsSchema = z.object({
  in_app_enabled: z.boolean(),
  email_enabled: z.boolean(),
  weekly_checkin_reminder: z.boolean(),
  due_task_reminder: z.boolean(),
  monthly_review_reminder: z.boolean(),
});

export const deleteAccountSchema = z.object({
  confirm: z.literal("DELETE", { error: 'Type DELETE exactly to confirm' }),
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const adminOverrideSchema = z.object({
  plan_generations_daily: optionalIntSchema(0, 100000, "Enter 0 or more, or leave blank for the tier default"),
  plan_regenerations_daily: optionalIntSchema(0, 100000, "Enter 0 or more, or leave blank for the tier default"),
  clarify_goal_daily: optionalIntSchema(0, 100000, "Enter 0 or more, or leave blank for the tier default"),
  assistant_messages_daily: optionalIntSchema(0, 100000, "Enter 0 or more, or leave blank for the tier default"),
  review_summaries_monthly: optionalIntSchema(0, 100000, "Enter 0 or more, or leave blank for the tier default"),
  note: z.string().trim().max(300, "Keep the note under 300 characters").default(""),
});

export const adminGrantSchema = z.object({
  user_id: uuidSchema,
  note: z.string().trim().max(300, "Keep the note under 300 characters").default(""),
});

export const adminRevokeSchema = z.object({
  user_id: uuidSchema,
  reason: z.string().trim().max(300, "Keep the reason under 300 characters").default(""),
});

export const adminSettingsSchema = z.object({
  limits: limitsSettingsSchema,
  edition: editionSettingsSchema,
});

// Draft payload schema re-export point for pages.
export { ROUTINE_DAYS };
