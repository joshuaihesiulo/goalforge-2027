import "server-only";
import { scryptSync } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";

export const DEMO_USER_ID = "10000000-0000-4000-8000-000000000001";
export const DEMO_SECOND_USER_ID = "10000000-0000-4000-8000-000000000002";
export const DEMO_EMAIL = "demo@goal-force.local";
export const DEMO_PASSWORD = "demo1234";

export function hashDemoPassword(password: string): string {
  return scryptSync(password, "goal-force-demo", 32).toString("hex");
}

export function verifyDemoPassword(password: string, hash: string): boolean {
  if (!hash) return false;
  const candidate = Buffer.from(hashDemoPassword(password), "hex");
  const stored = Buffer.from(hash, "hex");
  return candidate.length === stored.length && candidate.equals(stored);
}

export async function seedDemoData(db: PGlite): Promise<void> {
  const { rows } = await db.query<{ count: number }>("select count(*)::int as count from auth.users");
  if ((rows[0]?.count ?? 0) > 0) return;

  const hash = hashDemoPassword(DEMO_PASSWORD);
  await db.query(
    `insert into auth.users (id, email, encrypted_password, raw_user_meta_data)
     values ($1, $2, $3, $4::jsonb), ($5, $6, $3, $7::jsonb)`,
    [
      DEMO_USER_ID,
      DEMO_EMAIL,
      hash,
      JSON.stringify({ display_name: "Ada" }),
      DEMO_SECOND_USER_ID,
      "tunde@goal-force.local",
      JSON.stringify({ display_name: "Tunde" }),
    ],
  );

  await db.exec(`
    update public.profiles
       set display_name = 'Ada', role = 'admin', onboarded_at = now() - interval '14 days'
     where id = '${DEMO_USER_ID}';
    update public.profiles
       set display_name = 'Tunde', onboarded_at = now() - interval '3 days'
     where id = '${DEMO_SECOND_USER_ID}';

    insert into public.onboarding_responses
      (user_id, areas, ambitions, motivation, experience_level, weekly_minutes, resources, obstacles, obstacle_other, completed_at)
    values
      ('${DEMO_USER_ID}',
       array['career','financial','health','personal'],
       'Build a steady savings buffer, launch my portfolio site and get fit for a 5k by mid-year.',
       'I want more options and to feel in control of my time and money.',
       'intermediate', 420,
       'About 7 hours a week, a laptop, a small savings account and a friend who runs with me on Saturdays.',
       array['time','consistency'],
       '', now() - interval '14 days'),
      ('${DEMO_SECOND_USER_ID}',
       array['education','career'],
       'Finish my certification and apply for a new role.',
       'Career growth.',
       'beginner', 240, '', array['clarity'], '', now() - interval '3 days');

    insert into public.goals
      (id, user_id, title, category, description, target_outcome, success_definition, target_date,
       priority, status, is_top_priority, progress_mode, manual_start, manual_current, manual_target, manual_unit,
       assumptions, obstacles, weekly_routine, source)
    values
      ('20000000-0000-4000-8000-000000000001', '${DEMO_USER_ID}',
       'Save ₦500,000 for a home office', 'financial',
       'Build a dedicated workspace fund without touching emergency savings.',
       '₦500,000 saved in a separate account by 30 June',
       'Balance reaches ₦500,000 and I did not borrow to get there',
       current_date + 180, 'high', 'in_progress', true, 'manual', 0, 185000, 500000, 'NGN',
       '["I can set aside ₦25,000 most weeks"]'::jsonb,
       '[{"obstacle":"Unexpected expenses","response":"Move the transfer to the next payday rather than stopping"}]'::jsonb,
       '[{"day":"Mon","activity":"Automate savings transfer","minutes":15}]'::jsonb,
       'manual'),
      ('20000000-0000-4000-8000-000000000002', '${DEMO_USER_ID}',
       'Publish my portfolio website', 'career',
       'A clean portfolio with three case studies and a contact page.',
       'Live site with 3 case studies shared with 10 people',
       'Site loads on mobile, all links work and I have sent it to potential clients',
       current_date + 60, 'high', 'in_progress', true, 'milestones', 0, 0, null, '',
       '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'ai'),
      ('20000000-0000-4000-8000-000000000003', '${DEMO_USER_ID}',
       'Run a 5k without stopping', 'health',
       'Build up from short runs to a continuous 5k.',
       'Complete 5 kilometres without walking',
       'Run 5k continuously at an easy pace',
       current_date + 90, 'medium', 'not_started', true, 'milestones', 0, 0, null, '',
       '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'manual'),
      ('20000000-0000-4000-8000-000000000004', '${DEMO_USER_ID}',
       'Read 12 books this year', 'personal',
       'One book a month, mostly non-fiction and fiction I enjoy.',
       '12 finished books by December',
       '12 books logged with a short note each',
       current_date + 300, 'low', 'not_started', false, 'manual', 0, 3, 12, 'books',
       '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'manual'),
      ('20000000-0000-4000-8000-000000000005', '${DEMO_SECOND_USER_ID}',
       'Complete professional certification', 'education',
       'Finish the course and pass the exam.',
       'Certificate earned', 'Passed exam with a score above 70%',
       current_date + 120, 'high', 'in_progress', true, 'milestones', 0, 0, null, '',
       '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'manual');

    insert into public.milestones
      (id, user_id, goal_id, title, description, due_date, status, position, source)
    values
      ('30000000-0000-4000-8000-000000000001', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000002',
       'Choose pages and write copy', 'Home, about, three case studies and contact', current_date - 10, 'completed', 0, 'ai'),
      ('30000000-0000-4000-8000-000000000002', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000002',
       'Build the first version', 'Responsive layout and working navigation', current_date + 3, 'in_progress', 1, 'ai'),
      ('30000000-0000-4000-8000-000000000003', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000002',
       'Polish and test on mobile', 'Check contrast, speed and small screens', current_date + 18, 'not_started', 2, 'ai'),
      ('30000000-0000-4000-8000-000000000004', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000002',
       'Publish and share', 'Deploy and send to 10 people for feedback', current_date + 45, 'not_started', 3, 'ai'),
      ('30000000-0000-4000-8000-000000000005', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000003',
       'Run twice a week for 3 weeks', 'Easy 20-minute sessions', current_date + 21, 'not_started', 0, 'manual'),
      ('30000000-0000-4000-8000-000000000006', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000003',
       'Build up to 4 kilometres', 'One longer run each weekend', current_date + 60, 'not_started', 1, 'manual'),
      ('30000000-0000-4000-8000-000000000007', '${DEMO_SECOND_USER_ID}', '20000000-0000-4000-8000-000000000005',
       'Finish course modules', 'Complete all video lessons and exercises', current_date + 30, 'in_progress', 0, 'manual');

    insert into public.tasks
      (id, user_id, goal_id, milestone_id, title, notes, priority, status, due_date, estimate_minutes, recurrence_rule, source, position)
    values
      ('40000000-0000-4000-8000-000000000001', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000001', null,
       'Transfer this week’s ₦25,000 to savings', 'Standing order on payday', 'high', 'not_started', current_date, 15, null, 'manual', 0),
      ('40000000-0000-4000-8000-000000000002', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002',
       'Finish the About page section', 'Include a short bio and 3 strengths', 'high', 'in_progress', current_date, 45, null, 'ai', 1),
      ('40000000-0000-4000-8000-000000000003', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002',
       'Add case study screenshots', 'Compress images before uploading', 'medium', 'not_started', current_date + 1, 30, null, 'ai', 2),
      ('40000000-0000-4000-8000-000000000004', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000005',
       'Easy 20-minute run', 'Keep pace conversational', 'medium', 'not_started', current_date + 2, 25, null, 'manual', 3),
      ('40000000-0000-4000-8000-000000000005', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000001', null,
       'Review last month’s spending', 'Look for one category to trim', 'low', 'not_started', current_date - 2, 20, null, 'manual', 4),
      ('40000000-0000-4000-8000-000000000006', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000004', null,
       'Read 30 pages', 'Current book: Atomic Habits', 'low', 'not_started', null, 30, 'FREQ=WEEKLY;BYDAY=SA', 'manual', 5),
      ('40000000-0000-4000-8000-000000000007', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003',
       'Check site on a phone', 'Test on small screen and slow connection', 'medium', 'not_started', current_date + 12, 20, null, 'ai', 6),
      ('40000000-0000-4000-8000-000000000008', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000001', null,
       'Set up separate savings account', 'Done at the bank', 'high', 'completed', current_date - 12, 40, null, 'manual', 7),
      ('40000000-0000-4000-8000-000000000009', '${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001',
       'Draft page copy', 'Home + case studies outline', 'medium', 'completed', current_date - 14, 60, null, 'ai', 8),
      ('40000000-0000-4000-8000-000000000010', '${DEMO_SECOND_USER_ID}', '20000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000007',
       'Watch module 4 lectures', 'Take notes on key terms', 'high', 'in_progress', current_date + 1, 60, null, 'manual', 0);

    insert into public.progress_updates (user_id, goal_id, value, note, recorded_at)
    values
      ('${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000001', 185000, 'Initial transfer plus a bonus', now() - interval '2 days'),
      ('${DEMO_USER_ID}', '20000000-0000-4000-8000-000000000004', 3, 'Finished three books', now() - interval '10 days');

    insert into public.check_ins
      (user_id, kind, period_start, period_end, went_well, was_difficult, next_steps, stats, completed_at)
    values
      ('${DEMO_USER_ID}', 'weekly', current_date - 11, current_date - 5,
       'Kept the savings transfer going and finished the site copy.',
       'Evenings got busy on Wednesday and I skipped a run.',
       'Move Wednesday’s run to Thursday evening and keep the weekend review.',
       '{"tasks_completed":4,"milestones_reached":1}'::jsonb, now() - interval '6 days'),
      ('${DEMO_USER_ID}', 'monthly', date_trunc('month', current_date - interval '1 month')::date,
       (date_trunc('month', current_date)::date - 1),
       'Saved consistently and set up the dedicated account.',
       'Too many high-priority goals at once.',
       'Focus on the portfolio launch before adding another goal.',
       '{"tasks_completed":12,"milestones_reached":2,"goals_completed":0,"overdue_tasks":1}'::jsonb,
       now() - interval '5 days');

    insert into public.notifications (user_id, kind, title, body, link)
    values
      ('${DEMO_USER_ID}', 'due_task', 'Two tasks need attention today',
       'Your savings transfer and About page section are due today.', '/today'),
      ('${DEMO_USER_ID}', 'weekly_checkin', 'Weekly check-in is open',
       'Take 3 minutes to review what went well and what to adjust.', '/reviews'),
      ('${DEMO_USER_ID}', 'system', 'Welcome to GOAL-FORCE 2027',
       'This is a local demo workspace. Explore the plans, tasks and reviews.', '/home');

    insert into public.payments
      (id, user_id, provider, provider_reference, amount_minor, currency, status, paid_at)
    values
      ('50000000-0000-4000-8000-000000000001', '${DEMO_USER_ID}', 'selar',
       'demo_payment_2027', 1500000, 'NGN', 'paid', now() - interval '13 days');

    insert into public.payment_intents (user_id, reference, status, completed_at)
    values ('${DEMO_USER_ID}', 'gf_11111111-1111-4111-8111-111111111111', 'completed', now() - interval '13 days');

    insert into public.entitlements (user_id, product_key, status, source, payment_id, notes)
    values ('${DEMO_USER_ID}', 'goal_force_2027', 'active', 'promo', '50000000-0000-4000-8000-000000000001',
            'Demo entitlement so all AI and paid features can be tested');

    insert into public.webhook_events (provider, event_id, event_type, status, received_at, processed_at)
    values ('selar', 'demo_event_2027', 'payment.success', 'processed', now() - interval '13 days', now() - interval '13 days');

    insert into public.admin_audit_events (actor_id, action, target_user_id, metadata)
    values ('${DEMO_USER_ID}', 'entitlement_granted', '${DEMO_USER_ID}', '{"source":"demo_seed"}'::jsonb);

    insert into public.app_settings (key, value)
    values ('edition', '{"year":2027,"productKey":"goal_force_2027","title":"GOAL-FORCE 2027","priceMinor":1500000,"currency":"NGN"}'::jsonb)
    on conflict (key) do update set value = excluded.value;

    insert into public.plan_drafts (id, user_id, goal_id, mode, payload, status)
    values (
      '60000000-0000-4000-8000-000000000001', '${DEMO_USER_ID}',
      '20000000-0000-4000-8000-000000000003', 'initial',
      '{"outcome":"Run 5 kilometres without walking","successDefinition":"Complete a continuous 5k at an easy pace","assumptions":["I can run twice a week without pain"],"obstacles":[{"obstacle":"Busy evenings","response":"Do a 15-minute easy run instead of skipping"}],"weeklyRoutine":[{"day":"Tue","activity":"Easy 20-minute run","minutes":20},{"day":"Sat","activity":"Longer gentle run","minutes":35}],"milestones":[{"key":"m-1","title":"Build the habit","description":"Two short runs a week","dueDate":"","tasks":[{"key":"t-1","title":"Put two run slots on your calendar","notes":"","priority":"high","dueDate":"","estimateMinutes":15},{"key":"t-2","title":"Do your first 15-minute easy run","notes":"Walk whenever you need to","priority":"medium","dueDate":"","estimateMinutes":20}]},{"key":"m-2","title":"Reach 3 kilometres","description":"Extend one run each week","dueDate":"","tasks":[{"key":"t-3","title":"Run 3 kilometres at an easy pace","notes":"","priority":"medium","dueDate":"","estimateMinutes":30}]},{"key":"m-3","title":"Finish the 5k","description":"Complete the full distance continuously","dueDate":"","tasks":[{"key":"t-4","title":"Run your first continuous 5k","notes":"Celebrate afterwards","priority":"high","dueDate":"","estimateMinutes":40}]}]}'::jsonb,
      'pending'
    );

    insert into public.ai_conversations (user_id) values ('${DEMO_USER_ID}');
    insert into public.ai_messages (user_id, conversation_id, role, content)
    values ('${DEMO_USER_ID}', (select id from public.ai_conversations where user_id = '${DEMO_USER_ID}'),
            'assistant', 'Demo AI is active. Ask me how to break a goal into practical next steps.');

    insert into public.ai_generations (user_id, kind, provider, model, status, latency_ms, created_at)
    values
      ('${DEMO_USER_ID}', 'generate_plan', 'demo', 'local-demo', 'success', 120, now() - interval '12 days'),
      ('${DEMO_USER_ID}', 'clarify_goal', 'demo', 'local-demo', 'success', 90, now() - interval '12 days'),
      ('${DEMO_USER_ID}', 'review_summary', 'demo', 'local-demo', 'success', 140, now() - interval '6 days'),
      ('${DEMO_SECOND_USER_ID}', 'generate_plan', 'demo', 'local-demo', 'error', 310, now() - interval '2 days');

    insert into public.analytics_events (user_id, event, properties, created_at)
    values
      ('${DEMO_USER_ID}', 'signup_completed', '{}'::jsonb, now() - interval '14 days'),
      ('${DEMO_USER_ID}', 'onboarding_completed', '{}'::jsonb, now() - interval '14 days'),
      ('${DEMO_USER_ID}', 'goal_created', '{}'::jsonb, now() - interval '13 days'),
      ('${DEMO_USER_ID}', 'plan_generated', '{}'::jsonb, now() - interval '12 days'),
      ('${DEMO_USER_ID}', 'plan_saved', '{}'::jsonb, now() - interval '12 days'),
      ('${DEMO_USER_ID}', 'task_completed', '{}'::jsonb, now() - interval '10 days'),
      ('${DEMO_USER_ID}', 'milestone_completed', '{}'::jsonb, now() - interval '10 days'),
      ('${DEMO_USER_ID}', 'weekly_checkin_completed', '{}'::jsonb, now() - interval '6 days'),
      ('${DEMO_USER_ID}', 'monthly_review_completed', '{}'::jsonb, now() - interval '5 days'),
      ('${DEMO_USER_ID}', 'payment_succeeded', '{"provider":"selar"}'::jsonb, now() - interval '13 days'),
      ('${DEMO_USER_ID}', 'app_opened', '{}'::jsonb, now() - interval '6 days'),
      ('${DEMO_USER_ID}', 'app_opened', '{}'::jsonb, now() - interval '3 days'),
      ('${DEMO_USER_ID}', 'app_opened', '{}'::jsonb, now() - interval '1 day'),
      ('${DEMO_USER_ID}', 'app_opened', '{}'::jsonb, now()),
      ('${DEMO_SECOND_USER_ID}', 'signup_completed', '{}'::jsonb, now() - interval '3 days'),
      ('${DEMO_SECOND_USER_ID}', 'onboarding_completed', '{}'::jsonb, now() - interval '3 days'),
      ('${DEMO_SECOND_USER_ID}', 'goal_created', '{}'::jsonb, now() - interval '2 days'),
      ('${DEMO_SECOND_USER_ID}', 'app_opened', '{}'::jsonb, now() - interval '2 days'),
      ('${DEMO_SECOND_USER_ID}', 'app_opened', '{}'::jsonb, now());
  `);
}
