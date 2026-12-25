-- GOAL-FORCE 2027 — initial schema
-- All user-owned rows are scoped by user_id and protected with RLS (see 003_rls_policies.sql).

-- ---------------------------------------------------------------------------
-- Profiles & onboarding
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '',
  timezone text not null default 'Africa/Lagos',
  role text not null default 'user' check (role in ('user', 'admin')),
  edition_year integer not null default 2027,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.onboarding_responses (
  user_id uuid primary key references auth.users (id) on delete cascade,
  areas text[] not null default '{}',
  ambitions text not null default '',
  motivation text not null default '',
  experience_level text check (experience_level in ('beginner', 'intermediate', 'experienced')),
  weekly_minutes integer check (weekly_minutes is null or (weekly_minutes >= 0 and weekly_minutes <= 10080)),
  resources text not null default '',
  obstacles text[] not null default '{}',
  obstacle_other text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Goals, milestones, tasks
-- ---------------------------------------------------------------------------

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  edition_year integer not null default 2027,
  title text not null check (char_length(title) between 1 and 160),
  category text not null default 'personal',
  custom_category text,
  description text not null default '',
  target_outcome text not null default '',
  success_definition text not null default '',
  target_date date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed', 'paused')),
  is_top_priority boolean not null default false,
  progress_mode text not null default 'milestones' check (progress_mode in ('milestones', 'manual')),
  manual_start numeric(14, 2) not null default 0,
  manual_current numeric(14, 2) not null default 0,
  manual_target numeric(14, 2),
  manual_unit text not null default '',
  assumptions jsonb not null default '[]'::jsonb,
  obstacles jsonb not null default '[]'::jsonb,
  weekly_routine jsonb not null default '[]'::jsonb,
  source text not null default 'manual' check (source in ('manual', 'ai')),
  archived_at timestamptz,
  completed_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (manual_target is null or manual_target <> manual_start)
);

create index goals_user_edition_idx on public.goals (user_id, edition_year) where deleted_at is null;
create index goals_user_due_idx on public.goals (user_id, target_date) where deleted_at is null;

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  due_date date,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed', 'paused')),
  position integer not null default 0,
  source text not null default 'manual' check (source in ('manual', 'ai', 'template')),
  user_edited boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create index milestones_user_goal_idx on public.milestones (user_id, goal_id, position);
create index milestones_user_due_idx on public.milestones (user_id, due_date) where due_date is not null;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid,
  milestone_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  notes text not null default '',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed', 'paused')),
  due_date date,
  estimate_minutes integer check (estimate_minutes is null or (estimate_minutes > 0 and estimate_minutes <= 1440)),
  recurrence_rule text,
  recurrence_parent_id uuid references public.tasks (id) on delete set null,
  source text not null default 'manual' check (source in ('manual', 'ai', 'template')),
  user_edited boolean not null default false,
  position integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  foreign key (milestone_id, user_id) references public.milestones (id, user_id) on delete set null (milestone_id)
);

create index tasks_user_due_idx on public.tasks (user_id, due_date);
create index tasks_user_goal_idx on public.tasks (user_id, goal_id);
create unique index tasks_one_next_occurrence_idx on public.tasks (recurrence_parent_id) where recurrence_parent_id is not null;

-- ---------------------------------------------------------------------------
-- Progress, reviews, plan drafts
-- ---------------------------------------------------------------------------

create table public.progress_updates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null,
  value numeric(14, 2) not null,
  note text not null default '',
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create index progress_updates_user_goal_idx on public.progress_updates (user_id, goal_id, recorded_at desc);

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('weekly', 'monthly')),
  period_start date not null,
  period_end date not null,
  went_well text not null default '',
  was_difficult text not null default '',
  next_steps text not null default '',
  ai_summary text,
  stats jsonb not null default '{}'::jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, period_start)
);

create index check_ins_user_idx on public.check_ins (user_id, kind, period_start desc);

create table public.plan_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null,
  mode text not null default 'initial' check (mode in ('initial', 'regenerate')),
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'applied', 'discarded', 'superseded')),
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create index plan_drafts_user_goal_idx on public.plan_drafts (user_id, goal_id, created_at desc);

-- ---------------------------------------------------------------------------
-- AI assistant & generation logs
-- ---------------------------------------------------------------------------

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade
);

create index ai_messages_user_conv_idx on public.ai_messages (user_id, conversation_id, created_at);

create table public.ai_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('clarify_goal', 'generate_plan', 'regenerate_plan', 'review_summary', 'assistant_chat')),
  provider text not null default 'gemini',
  model text not null default '',
  status text not null check (status in ('success', 'error')),
  error_code text,
  latency_ms integer,
  created_at timestamptz not null default now()
);

create index ai_generations_user_kind_idx on public.ai_generations (user_id, kind, created_at desc);

-- ---------------------------------------------------------------------------
-- Commercial: payments, entitlements, settings, overrides
-- ---------------------------------------------------------------------------

create table public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_key text not null default 'goal_force_2027',
  provider text not null default 'selar',
  reference text not null unique,
  status text not null default 'created' check (status in ('created', 'completed', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index payment_intents_user_idx on public.payment_intents (user_id, created_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  provider text not null default 'selar',
  provider_reference text not null unique,
  provider_transaction_id text,
  amount_minor bigint check (amount_minor is null or amount_minor >= 0),
  currency text not null default 'NGN',
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  raw jsonb not null default '{}'::jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_user_idx on public.payments (user_id, created_at desc);

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_key text not null default 'goal_force_2027',
  status text not null default 'active' check (status in ('active', 'revoked')),
  source text not null check (source in ('selar', 'admin', 'promo')),
  payment_id uuid references public.payments (id) on delete set null,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  expires_at timestamptz,
  notes text not null default ''
);

create unique index entitlements_one_active_idx on public.entitlements (user_id, product_key) where status = 'active';
create index entitlements_user_idx on public.entitlements (user_id, granted_at desc);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null default '',
  payload_hash text not null default '',
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_id)
);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create table public.user_limit_overrides (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan_generations_daily integer check (plan_generations_daily is null or plan_generations_daily >= 0),
  plan_regenerations_daily integer check (plan_regenerations_daily is null or plan_regenerations_daily >= 0),
  clarify_goal_daily integer check (clarify_goal_daily is null or clarify_goal_daily >= 0),
  assistant_messages_daily integer check (assistant_messages_daily is null or assistant_messages_daily >= 0),
  review_summaries_monthly integer check (review_summaries_monthly is null or review_summaries_monthly >= 0),
  note text not null default '',
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Notifications & reminders
-- ---------------------------------------------------------------------------

create table public.notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default true,
  weekly_checkin_reminder boolean not null default true,
  due_task_reminder boolean not null default true,
  monthly_review_reminder boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('due_task', 'weekly_checkin', 'monthly_review', 'system', 'entitlement')),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '',
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.reminder_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('due_task', 'weekly_checkin', 'monthly_review')),
  period_key text not null,
  channel text not null check (channel in ('in_app', 'email')),
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (user_id, kind, period_key, channel)
);

-- ---------------------------------------------------------------------------
-- Admin audit & analytics
-- ---------------------------------------------------------------------------

create table public.admin_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_user_id uuid references auth.users (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_created_idx on public.admin_audit_events (created_at desc);

create table public.analytics_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  event text not null,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index analytics_events_event_idx on public.analytics_events (event, created_at desc);
create index analytics_events_user_idx on public.analytics_events (user_id, created_at desc);
