-- GOAL-FORCE 2027 — apply a reviewed plan draft atomically
-- Runs as the signed-in user (security invoker), so RLS applies to every
-- statement. Regeneration only replaces untouched AI suggestions: anything
-- the user edited, added (manual/template) or already started/completed is
-- kept. Removing a milestone never removes tasks (FK sets milestone_id null).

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

  update public.goals
     set target_outcome = coalesce(nullif(btrim(p_payload->>'outcome'), ''), target_outcome),
         success_definition = coalesce(nullif(btrim(p_payload->>'successDefinition'), ''), success_definition),
         assumptions = coalesce(p_payload->'assumptions', assumptions),
         obstacles = coalesce(p_payload->'obstacles', obstacles),
         weekly_routine = coalesce(p_payload->'weeklyRoutine', weekly_routine),
         source = 'ai',
         status = case when status = 'not_started' then 'in_progress' else status end
   where id = v_goal.id;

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
