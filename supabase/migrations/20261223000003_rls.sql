-- GOAL-FORCE 2027 — row-level security and table privileges
-- Rule: every private row is readable and writable only by its owner
-- (auth.uid()). Admin and webhook operations use the service role in server code.
-- IMPORTANT: any future table added to public must revoke default privileges and
-- enable RLS explicitly, following the pattern at the end of this file.

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.onboarding_responses enable row level security;
alter table public.goals enable row level security;
alter table public.milestones enable row level security;
alter table public.tasks enable row level security;
alter table public.progress_updates enable row level security;
alter table public.check_ins enable row level security;
alter table public.plan_drafts enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_generations enable row level security;
alter table public.payment_intents enable row level security;
alter table public.payments enable row level security;
alter table public.entitlements enable row level security;
alter table public.webhook_events enable row level security;
alter table public.app_settings enable row level security;
alter table public.user_limit_overrides enable row level security;
alter table public.notification_settings enable row level security;
alter table public.notifications enable row level security;
alter table public.reminder_deliveries enable row level security;
alter table public.admin_audit_events enable row level security;
alter table public.analytics_events enable row level security;

-- ---------------------------------------------------------------------------
-- Profiles: read own, update only safe columns
-- ---------------------------------------------------------------------------

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- Standard owner-only tables
-- ---------------------------------------------------------------------------

create policy onboarding_select_own on public.onboarding_responses
  for select to authenticated using (user_id = auth.uid());
create policy onboarding_insert_own on public.onboarding_responses
  for insert to authenticated with check (user_id = auth.uid());
create policy onboarding_update_own on public.onboarding_responses
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy onboarding_delete_own on public.onboarding_responses
  for delete to authenticated using (user_id = auth.uid());

create policy goals_select_own on public.goals
  for select to authenticated using (user_id = auth.uid());
create policy goals_insert_own on public.goals
  for insert to authenticated with check (user_id = auth.uid());
create policy goals_update_own on public.goals
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy goals_delete_own on public.goals
  for delete to authenticated using (user_id = auth.uid());

create policy milestones_select_own on public.milestones
  for select to authenticated using (user_id = auth.uid());
create policy milestones_insert_own on public.milestones
  for insert to authenticated with check (user_id = auth.uid());
create policy milestones_update_own on public.milestones
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy milestones_delete_own on public.milestones
  for delete to authenticated using (user_id = auth.uid());

create policy tasks_select_own on public.tasks
  for select to authenticated using (user_id = auth.uid());
create policy tasks_insert_own on public.tasks
  for insert to authenticated with check (user_id = auth.uid());
create policy tasks_update_own on public.tasks
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy tasks_delete_own on public.tasks
  for delete to authenticated using (user_id = auth.uid());

create policy progress_updates_select_own on public.progress_updates
  for select to authenticated using (user_id = auth.uid());
create policy progress_updates_insert_own on public.progress_updates
  for insert to authenticated with check (user_id = auth.uid());
create policy progress_updates_update_own on public.progress_updates
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy progress_updates_delete_own on public.progress_updates
  for delete to authenticated using (user_id = auth.uid());

create policy check_ins_select_own on public.check_ins
  for select to authenticated using (user_id = auth.uid());
create policy check_ins_insert_own on public.check_ins
  for insert to authenticated with check (user_id = auth.uid());
create policy check_ins_update_own on public.check_ins
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy check_ins_delete_own on public.check_ins
  for delete to authenticated using (user_id = auth.uid());

create policy plan_drafts_select_own on public.plan_drafts
  for select to authenticated using (user_id = auth.uid());
create policy plan_drafts_insert_own on public.plan_drafts
  for insert to authenticated with check (user_id = auth.uid());
create policy plan_drafts_update_own on public.plan_drafts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy plan_drafts_delete_own on public.plan_drafts
  for delete to authenticated using (user_id = auth.uid());

create policy ai_conversations_select_own on public.ai_conversations
  for select to authenticated using (user_id = auth.uid());
create policy ai_conversations_insert_own on public.ai_conversations
  for insert to authenticated with check (user_id = auth.uid());
create policy ai_conversations_update_own on public.ai_conversations
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ai_conversations_delete_own on public.ai_conversations
  for delete to authenticated using (user_id = auth.uid());

create policy ai_messages_select_own on public.ai_messages
  for select to authenticated using (user_id = auth.uid());
create policy ai_messages_insert_own on public.ai_messages
  for insert to authenticated with check (user_id = auth.uid());
create policy ai_messages_delete_own on public.ai_messages
  for delete to authenticated using (user_id = auth.uid());

create policy ai_generations_select_own on public.ai_generations
  for select to authenticated using (user_id = auth.uid());
create policy ai_generations_insert_own on public.ai_generations
  for insert to authenticated with check (user_id = auth.uid());

create policy notification_settings_select_own on public.notification_settings
  for select to authenticated using (user_id = auth.uid());
create policy notification_settings_insert_own on public.notification_settings
  for insert to authenticated with check (user_id = auth.uid());
create policy notification_settings_update_own on public.notification_settings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy notifications_update_own on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete_own on public.notifications
  for delete to authenticated using (user_id = auth.uid());

create policy analytics_insert_own on public.analytics_events
  for insert to authenticated with check (user_id = auth.uid());

-- Read-only commercial records for their owner (writes are service-role only).
create policy payment_intents_select_own on public.payment_intents
  for select to authenticated using (user_id = auth.uid());
create policy payment_intents_insert_own on public.payment_intents
  for insert to authenticated with check (user_id = auth.uid());

create policy payments_select_own on public.payments
  for select to authenticated using (user_id = auth.uid());

create policy entitlements_select_own on public.entitlements
  for select to authenticated using (user_id = auth.uid());

-- Tables with RLS enabled and no authenticated policies:
--   webhook_events, app_settings, user_limit_overrides, reminder_deliveries,
--   admin_audit_events -> service role only.

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Profiles: read + safe column updates only (role, email, edition_year are server-managed)
grant select on public.profiles to authenticated;
grant update (display_name, timezone, onboarded_at) on public.profiles to authenticated;

-- Owner-managed data
grant select, insert, update, delete on public.onboarding_responses to authenticated;
grant select, insert, update, delete on public.goals to authenticated;
grant select, insert, update, delete on public.milestones to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.progress_updates to authenticated;
grant select, insert, update, delete on public.check_ins to authenticated;
grant select, insert, update, delete on public.plan_drafts to authenticated;
grant select, insert, update, delete on public.ai_conversations to authenticated;
grant select, insert, delete on public.ai_messages to authenticated;
grant select, insert on public.ai_generations to authenticated;
grant select, insert, update, delete on public.notification_settings to authenticated;
grant select, update (read_at), delete on public.notifications to authenticated;

-- Commercial: owner can read their own, and create a checkout intent
grant select on public.payments to authenticated;
grant select on public.entitlements to authenticated;
grant select, insert on public.payment_intents to authenticated;

-- Analytics: owner-scoped inserts (server logs mostly use the service role)
grant insert on public.analytics_events to authenticated;
grant usage, select on all sequences in schema public to authenticated;
