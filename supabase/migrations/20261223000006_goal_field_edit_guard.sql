-- GOAL-FORCE 2027 — protect user-edited goal-level plan fields on regeneration
-- Milestones and tasks already carry user_edited; goal-level text fields
-- (outcome, success definition, assumptions, obstacles, weekly routine) had no
-- equivalent guard. Track edits per field so regeneration only refreshes
-- AI-owned fields and never overwrites anything the user changed.

alter table public.goals
  add column if not exists goal_fields_user_edited jsonb not null default '{}'::jsonb;

create or replace function public.mark_goal_fields_user_edited()
returns trigger
language plpgsql
as $$
declare
  v_edited jsonb := coalesce(old.goal_fields_user_edited, '{}'::jsonb);
begin
  -- Plan application is a system update, not a user edit.
  if coalesce(current_setting('goalforge.applying_plan', true), '') = 'true' then
    return new;
  end if;

  if new.target_outcome is distinct from old.target_outcome then
    v_edited := v_edited || '{"target_outcome": true}'::jsonb;
  end if;
  if new.success_definition is distinct from old.success_definition then
    v_edited := v_edited || '{"success_definition": true}'::jsonb;
  end if;
  if new.assumptions is distinct from old.assumptions then
    v_edited := v_edited || '{"assumptions": true}'::jsonb;
  end if;
  if new.obstacles is distinct from old.obstacles then
    v_edited := v_edited || '{"obstacles": true}'::jsonb;
  end if;
  if new.weekly_routine is distinct from old.weekly_routine then
    v_edited := v_edited || '{"weekly_routine": true}'::jsonb;
  end if;

  new.goal_fields_user_edited := v_edited;
  return new;
end;
$$;

drop trigger if exists goals_mark_fields_user_edited on public.goals;
create trigger goals_mark_fields_user_edited
  before update of target_outcome, success_definition, assumptions, obstacles, weekly_routine
  on public.goals
  for each row execute function public.mark_goal_fields_user_edited();

create or replace function public.apply_plan_draft(p_draft_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_draft public.plan_drafts;
  v_goal public.goals;
  v_milestone jsonb;
  v_task jsonb;
  v_milestone_id uuid;
  v_milestone_count integer := 0;
  v_task_count integer := 0;
  v_removed_milestones integer := 0;
  v_removed_tasks integer := 0;
  v_m_pos integer;
  v_t_pos integer;
begin
  select * into v_draft
    from public.plan_drafts
   where id = p_draft_id
   for update;

  if not found then
    raise exception 'DRAFT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_draft.status <> 'pending' then
    raise exception 'DRAFT_NOT_PENDING' using errcode = 'P0001';
  end if;

  select * into v_goal
    from public.goals
   where id = v_draft.goal_id
   for update;

  if not found then
    raise exception 'GOAL_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_payload is null
     or jsonb_typeof(p_payload) <> 'object'
     or jsonb_typeof(p_payload->'milestones') <> 'array'
     or jsonb_array_length(p_payload->'milestones') = 0 then
    raise exception 'INVALID_PAYLOAD' using errcode = '22023';
  end if;

  if v_draft.mode = 'regenerate' then
    delete from public.tasks t
     where t.user_id = v_goal.user_id
       and t.goal_id = v_goal.id
       and t.source = 'ai'
       and t.user_edited = false
       and t.status = 'not_started';
    get diagnostics v_removed_tasks = row_count;

    delete from public.milestones m
     where m.user_id = v_goal.user_id
       and m.goal_id = v_goal.id
       and m.source = 'ai'
       and m.user_edited = false
       and m.status = 'not_started';
    get diagnostics v_removed_milestones = row_count;
  end if;

  select coalesce(max(position), -1) + 1 into v_m_pos
    from public.milestones
   where user_id = v_goal.user_id and goal_id = v_goal.id;

  select coalesce(max(position), -1) + 1 into v_t_pos
    from public.tasks
   where user_id = v_goal.user_id and goal_id = v_goal.id;

  for v_milestone in select value from jsonb_array_elements(p_payload->'milestones') loop
    insert into public.milestones (
      user_id, goal_id, title, description, due_date, position, source, status
    )
    values (
      v_goal.user_id,
      v_goal.id,
      left(btrim(v_milestone->>'title'), 200),
      left(coalesce(v_milestone->>'description', ''), 400),
      nullif(v_milestone->>'dueDate', '')::date,
      v_m_pos,
      'ai',
      'not_started'
    )
    returning id into v_milestone_id;

    v_m_pos := v_m_pos + 1;
    v_milestone_count := v_milestone_count + 1;

    if jsonb_typeof(v_milestone->'tasks') = 'array' then
      for v_task in select value from jsonb_array_elements(v_milestone->'tasks') loop
        insert into public.tasks (
          user_id, goal_id, milestone_id, title, notes, priority, due_date,
          estimate_minutes, position, source, status
        )
        values (
          v_goal.user_id,
          v_goal.id,
          v_milestone_id,
          left(btrim(v_task->>'title'), 200),
          left(coalesce(v_task->>'notes', ''), 300),
          coalesce(nullif(v_task->>'priority', ''), 'medium'),
          nullif(v_task->>'dueDate', '')::date,
          nullif(v_task->>'estimateMinutes', '')::integer,
          v_t_pos,
          'ai',
          'not_started'
        );
        v_t_pos := v_t_pos + 1;
        v_task_count := v_task_count + 1;
      end loop;
    end if;
  end loop;

  -- Only overwrite goal-level text fields the user has not edited themselves.
  perform set_config('goalforge.applying_plan', 'true', true);

  update public.goals
     set target_outcome = case when coalesce((v_goal.goal_fields_user_edited->>'target_outcome')::boolean, false)
                              then target_outcome
                              else coalesce(nullif(btrim(p_payload->>'outcome'), ''), target_outcome) end,
         success_definition = case when coalesce((v_goal.goal_fields_user_edited->>'success_definition')::boolean, false)
                                   then success_definition
                                   else coalesce(nullif(btrim(p_payload->>'successDefinition'), ''), success_definition) end,
         assumptions = case when coalesce((v_goal.goal_fields_user_edited->>'assumptions')::boolean, false)
                            then assumptions
                            else coalesce(p_payload->'assumptions', assumptions) end,
         obstacles = case when coalesce((v_goal.goal_fields_user_edited->>'obstacles')::boolean, false)
                          then obstacles
                          else coalesce(p_payload->'obstacles', obstacles) end,
         weekly_routine = case when coalesce((v_goal.goal_fields_user_edited->>'weekly_routine')::boolean, false)
                               then weekly_routine
                               else coalesce(p_payload->'weeklyRoutine', weekly_routine) end,
         source = 'ai',
         status = case when status = 'not_started' then 'in_progress' else status end
   where id = v_goal.id;

  perform set_config('goalforge.applying_plan', '', true);

  update public.plan_drafts
     set status = 'applied', applied_at = now(), payload = p_payload
   where id = v_draft.id;

  update public.plan_drafts
     set status = 'superseded'
   where user_id = v_goal.user_id
     and goal_id = v_goal.id
     and status = 'pending'
     and id <> v_draft.id;

  return jsonb_build_object(
    'milestonesAdded', v_milestone_count,
    'tasksAdded', v_task_count,
    'milestonesRemoved', v_removed_milestones,
    'tasksRemoved', v_removed_tasks
  );
end;
$$;

revoke all on function public.apply_plan_draft(uuid, jsonb) from public;
grant execute on function public.apply_plan_draft(uuid, jsonb) to authenticated, service_role;
