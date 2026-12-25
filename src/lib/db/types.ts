// Row shapes for the database tables we use in server code. These mirror
// supabase/migrations. Keep them in sync when adding columns.

export type GoalStatus = "not_started" | "in_progress" | "completed" | "paused";
export type Priority = "low" | "medium" | "high";
export type ProgressMode = "milestones" | "manual";
export type CheckInKind = "weekly" | "monthly";
export type DraftStatus = "pending" | "applied" | "discarded" | "superseded";
export type DraftMode = "initial" | "regenerate";
export type AiGenerationKind =
  | "clarify_goal"
  | "generate_plan"
  | "regenerate_plan"
  | "review_summary"
  | "assistant_chat";
export type EntitlementSource = "selar" | "admin" | "promo";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type NotificationKind = "due_task" | "weekly_checkin" | "monthly_review" | "system" | "entitlement";

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  timezone: string;
  role: "user" | "admin";
  edition_year: number;
  onboarded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OnboardingResponse {
  user_id: string;
  areas: string[];
  ambitions: string;
  motivation: string;
  experience_level: "beginner" | "intermediate" | "experienced" | null;
  weekly_minutes: number | null;
  resources: string;
  obstacles: string[];
  obstacle_other: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Goal {
  id: string;
  user_id: string;
  edition_year: number;
  title: string;
  category: string;
  custom_category: string | null;
  description: string;
  target_outcome: string;
  success_definition: string;
  target_date: string | null;
  priority: Priority;
  status: GoalStatus;
  is_top_priority: boolean;
  progress_mode: ProgressMode;
  manual_start: number;
  manual_current: number;
  manual_target: number | null;
  manual_unit: string;
  assumptions: string[];
  obstacles: { obstacle: string; response: string }[];
  weekly_routine: { day: string; activity: string; minutes: number }[];
  source: "manual" | "ai";
  archived_at: string | null;
  completed_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Milestone {
  id: string;
  user_id: string;
  goal_id: string;
  title: string;
  description: string;
  due_date: string | null;
  status: GoalStatus;
  position: number;
  source: "manual" | "ai" | "template";
  user_edited: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  goal_id: string | null;
  milestone_id: string | null;
  title: string;
  notes: string;
  priority: Priority;
  status: GoalStatus;
  due_date: string | null;
  estimate_minutes: number | null;
  recurrence_rule: string | null;
  recurrence_parent_id: string | null;
  source: "manual" | "ai" | "template";
  user_edited: boolean;
  position: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProgressUpdate {
  id: string;
  user_id: string;
  goal_id: string;
  value: number;
  note: string;
  recorded_at: string;
  created_at: string;
}

export interface CheckIn {
  id: string;
  user_id: string;
  kind: CheckInKind;
  period_start: string;
  period_end: string;
  went_well: string;
  was_difficult: string;
  next_steps: string;
  ai_summary: string | null;
  stats: Record<string, unknown>;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlanDraft {
  id: string;
  user_id: string;
  goal_id: string;
  mode: DraftMode;
  payload: unknown;
  status: DraftStatus;
  created_at: string;
  applied_at: string | null;
}

export interface AiConversation {
  id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
}

export interface AiMessage {
  id: string;
  user_id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface AiGeneration {
  id: string;
  user_id: string;
  kind: AiGenerationKind;
  provider: string;
  model: string;
  status: "success" | "error";
  error_code: string | null;
  latency_ms: number | null;
  created_at: string;
}

export interface Entitlement {
  id: string;
  user_id: string;
  product_key: string;
  status: "active" | "revoked";
  source: EntitlementSource;
  payment_id: string | null;
  granted_by: string | null;
  granted_at: string;
  revoked_at: string | null;
  expires_at: string | null;
  notes: string;
}

export interface Payment {
  id: string;
  user_id: string | null;
  provider: string;
  provider_reference: string;
  provider_transaction_id: string | null;
  amount_minor: number | null;
  currency: string;
  status: PaymentStatus;
  raw: Record<string, unknown>;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentIntent {
  id: string;
  user_id: string;
  product_key: string;
  provider: string;
  reference: string;
  status: "created" | "completed" | "cancelled" | "expired";
  created_at: string;
  completed_at: string | null;
}

export interface NotificationSettings {
  user_id: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  weekly_checkin_reminder: boolean;
  due_task_reminder: boolean;
  monthly_review_reminder: boolean;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

export interface UserLimitOverride {
  user_id: string;
  plan_generations_daily: number | null;
  plan_regenerations_daily: number | null;
  clarify_goal_daily: number | null;
  assistant_messages_daily: number | null;
  review_summaries_monthly: number | null;
  note: string;
  updated_by: string | null;
  updated_at: string;
}

export interface AdminAuditEvent {
  id: string;
  actor_id: string | null;
  action: string;
  target_user_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
