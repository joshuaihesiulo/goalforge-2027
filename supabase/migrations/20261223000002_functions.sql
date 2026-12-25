-- GOAL-FORCE 2027 — functions and triggers

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger onboarding_responses_set_updated_at before update on public.onboarding_responses
  for each row execute function public.set_updated_at();
create trigger goals_set_updated_at before update on public.goals
  for each row execute function public.set_updated_at();
create trigger milestones_set_updated_at before update on public.milestones
  for each row execute function public.set_updated_at();
create trigger tasks_set_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();
create trigger check_ins_set_updated_at before update on public.check_ins
  for each row execute function public.set_updated_at();
create trigger ai_conversations_set_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();
create trigger payments_set_updated_at before update on public.payments
  for each row execute function public.set_updated_at();
create trigger notification_settings_set_updated_at before update on public.notification_settings
  for each row execute function public.set_updated_at();
create trigger user_limit_overrides_set_updated_at before update on public.user_limit_overrides
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- New auth user -> profile + default notification settings
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    )
  )
  on conflict (id) do nothing;

  insert into public.notification_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Top-3 priority guard
--   - At most three active (not completed, not archived, not deleted) goals per
--     user may be marked as top priority.
--   - Inactive goals can never hold a top-priority flag.
-- ---------------------------------------------------------------------------

create or replace function public.enforce_top_priority_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  active_count integer;
begin
  if new.status = 'completed' or new.archived_at is not null or new.deleted_at is not null then
    new.is_top_priority := false;
    return new;
  end if;

  if not new.is_top_priority then
    return new;
  end if;

  -- Already occupying a slot on this row: allow other field edits.
  if tg_op = 'UPDATE' and old.is_top_priority and old.user_id = new.user_id then
    return new;
  end if;

  select count(*)
    into active_count
    from public.goals g
   where g.user_id = new.user_id
     and g.id <> new.id
     and g.is_top_priority
     and g.status <> 'completed'
     and g.archived_at is null
     and g.deleted_at is null;

  if active_count >= 3 then
    raise exception 'TOP_PRIORITY_LIMIT' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger goals_top_priority_limit
  before insert or update of is_top_priority, status, archived_at, deleted_at, user_id
  on public.goals
  for each row execute function public.enforce_top_priority_limit();

-- ---------------------------------------------------------------------------
-- Complete a task and spawn its next recurring occurrence atomically.
--   - Idempotent: completing an already-completed task does not spawn twice.
--   - p_next_due is computed by the app from the recurrence rule; pass null
--     when the rule has ended (no next occurrence).
-- ---------------------------------------------------------------------------

create or replace function public.complete_task_with_next(p_task_id uuid, p_next_due date default null)
returns public.tasks
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_task public.tasks;
begin
  update public.tasks
     set status = 'completed',
         completed_at = now()
   where id = p_task_id
     and status <> 'completed'
  returning * into v_task;

  if not found then
    select * into v_task from public.tasks where id = p_task_id;
    if not found then
      raise exception 'TASK_NOT_FOUND' using errcode = 'P0002';
    end if;
    return v_task;
  end if;

  if v_task.recurrence_rule is not null and p_next_due is not null then
    insert into public.tasks (
      user_id, goal_id, milestone_id, title, notes, priority, status,
      due_date, estimate_minutes, recurrence_rule, recurrence_parent_id,
      source, user_edited, position
    )
    values (
      v_task.user_id, v_task.goal_id, v_task.milestone_id, v_task.title, v_task.notes,
      v_task.priority, 'not_started', p_next_due, v_task.estimate_minutes,
      v_task.recurrence_rule, v_task.id, v_task.source, false, v_task.position
    )
    on conflict (recurrence_parent_id) where recurrence_parent_id is not null do nothing;
  end if;

  return v_task;
end;
$$;

revoke all on function public.complete_task_with_next(uuid, date) from public;
grant execute on function public.complete_task_with_next(uuid, date) to authenticated, service_role;
