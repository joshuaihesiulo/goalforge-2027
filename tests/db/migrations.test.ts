import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS_DIR = fileURLToPath(new URL("../../supabase/migrations", import.meta.url));

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

const BOOTSTRAP = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create or replace function auth.uid() returns uuid
    language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
`;

async function asUser(db: PGlite, userId: string) {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
}

async function asService(db: PGlite) {
  await db.exec("reset role");
}

describe("database migrations and RLS", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(BOOTSTRAP);
    const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const file of files) {
      const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      await db.exec(sql);
    }
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3), ($4, $5, $6)", [
      USER_A,
      "ama@example.com",
      JSON.stringify({ display_name: "Ama" }),
      USER_B,
      "tunde@example.com",
      JSON.stringify({}),
    ]);
  });

  afterAll(async () => {
    await db.close();
  });

  it("seeds default settings", async () => {
    const limits = await db.query<{ value: { free: { maxActiveGoals: number }; paid: { assistantMessagesDaily: number } } }>(
      "select value from public.app_settings where key = 'limits'",
    );
    expect(limits.rows[0]?.value.free.maxActiveGoals).toBe(2);
    expect(limits.rows[0]?.value.paid.assistantMessagesDaily).toBe(30);

    const edition = await db.query<{ value: { productKey: string; year: number } }>(
      "select value from public.app_settings where key = 'edition'",
    );
    expect(edition.rows[0]?.value.productKey).toBe("goal_force_2027");
    expect(edition.rows[0]?.value.year).toBe(2027);
  });

  it("creates a profile and notification settings when a user signs up", async () => {
    const profiles = await db.query<{ id: string; display_name: string; role: string }>(
      "select id, display_name, role from public.profiles where id in ($1, $2) order by email",
      [USER_A, USER_B],
    );
    expect(profiles.rows).toHaveLength(2);
    expect(profiles.rows[0]?.display_name).toBe("Ama");
    expect(profiles.rows[0]?.role).toBe("user");
    // Falls back to the email local part when no display name is supplied.
    expect(profiles.rows[1]?.display_name).toBe("tunde");

    const settings = await db.query("select user_id from public.notification_settings where user_id = $1", [USER_A]);
    expect(settings.rows).toHaveLength(1);
  });

  it("prevents one user from reading, changing or attaching to another user's records", async () => {
    await asUser(db, USER_A);
    const inserted = await db.query<{ id: string }>(
      "insert into public.goals (user_id, title) values ($1, 'Save 500k') returning id",
      [USER_A],
    );
    const goalA = inserted.rows[0]!.id;

    // A can read their own goal.
    const own = await db.query("select id from public.goals where id = $1", [goalA]);
    expect(own.rows).toHaveLength(1);

    // B cannot see it, update it, or delete it.
    await asUser(db, USER_B);
    const seenByB = await db.query("select id from public.goals where id = $1", [goalA]);
    expect(seenByB.rows).toHaveLength(0);

    const updatedByB = await db.query("update public.goals set title = 'hacked' where id = $1 returning id", [goalA]);
    expect(updatedByB.rows).toHaveLength(0);

    const deletedByB = await db.query("delete from public.goals where id = $1 returning id", [goalA]);
    expect(deletedByB.rows).toHaveLength(0);

    // B cannot insert a row pretending to be A.
    await expect(
      db.query("insert into public.goals (user_id, title) values ($1, 'spoofed')", [USER_A]),
    ).rejects.toThrow();

    // B cannot attach a milestone to A's goal.
    await expect(
      db.query("insert into public.milestones (user_id, goal_id, title) values ($1, $2, 'sneaky')", [USER_B, goalA]),
    ).rejects.toThrow();

    // A's goal is untouched.
    await asUser(db, USER_A);
    const intact = await db.query<{ title: string }>("select title from public.goals where id = $1", [goalA]);
    expect(intact.rows[0]?.title).toBe("Save 500k");
  });

  it("caps top-priority goals at three and clears the flag when a goal completes", async () => {
    await asUser(db, USER_A);
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const row = await db.query<{ id: string }>(
        "insert into public.goals (user_id, title, is_top_priority) values ($1, $2, true) returning id",
        [USER_A, `Priority ${i}`],
      );
      ids.push(row.rows[0]!.id);
    }

    await expect(
      db.query("insert into public.goals (user_id, title, is_top_priority) values ($1, 'Fourth', true)", [USER_A]),
    ).rejects.toThrow(/TOP_PRIORITY_LIMIT/);

    // A non-top-priority goal is always allowed.
    const extra = await db.query<{ id: string }>(
      "insert into public.goals (user_id, title) values ($1, 'Extra') returning id",
      [USER_A],
    );
    // Promoting it while three are held is rejected.
    await expect(
      db.query("update public.goals set is_top_priority = true where id = $1", [extra.rows[0]!.id]),
    ).rejects.toThrow(/TOP_PRIORITY_LIMIT/);

    // Completing a top goal frees its slot and clears its flag.
    const completed = await db.query<{ is_top_priority: boolean }>(
      "update public.goals set status = 'completed' where id = $1 returning is_top_priority",
      [ids[0]],
    );
    expect(completed.rows[0]?.is_top_priority).toBe(false);

    const promoted = await db.query<{ is_top_priority: boolean }>(
      "update public.goals set is_top_priority = true where id = $1 returning is_top_priority",
      [extra.rows[0]!.id],
    );
    expect(promoted.rows[0]?.is_top_priority).toBe(true);
  });

  it("completes a recurring task and spawns exactly one next occurrence", async () => {
    await asUser(db, USER_A);
    const task = await db.query<{ id: string }>(
      `insert into public.tasks (user_id, title, due_date, recurrence_rule, priority)
       values ($1, 'Weekly review', '2027-01-03', 'FREQ=WEEKLY;INTERVAL=1;BYDAY=SU', 'high')
       returning id`,
      [USER_A],
    );
    const taskId = task.rows[0]!.id;

    const first = await db.query<{ status: string }>(
      "select status from public.complete_task_with_next($1::uuid, $2::date)",
      [taskId, "2027-01-10"],
    );
    expect(first.rows[0]?.status).toBe("completed");

    const next = await db.query<{ id: string; due_date: string; status: string; recurrence_parent_id: string }>(
      "select id, due_date::text, status, recurrence_parent_id from public.tasks where recurrence_parent_id = $1",
      [taskId],
    );
    expect(next.rows).toHaveLength(1);
    expect(next.rows[0]?.due_date).toBe("2027-01-10");
    expect(next.rows[0]?.status).toBe("not_started");

    // Calling again for the same completed task is a no-op and does not spawn another row.
    await db.query("select status from public.complete_task_with_next($1::uuid, $2::date)", [taskId, "2027-01-17"]);
    const all = await db.query("select id from public.tasks where user_id = $1 and title = 'Weekly review'", [USER_A]);
    expect(all.rows).toHaveLength(2);

    // Another user cannot complete A's task.
    await asUser(db, USER_B);
    await expect(
      db.query("select status from public.complete_task_with_next($1::uuid, $2::date)", [next.rows[0]!.id, "2027-01-17"]),
    ).rejects.toThrow(/TASK_NOT_FOUND/);
  });

  it("applies a plan draft atomically and preserves user-edited items on regenerate", async () => {
    await asUser(db, USER_A);
    const goalRow = await db.query<{ id: string }>(
      "insert into public.goals (user_id, title, target_outcome) values ($1, 'Learn data analysis', 'Old outcome') returning id",
      [USER_A],
    );
    const goalId = goalRow.rows[0]!.id;

    const initialPayload = {
      outcome: "Analyse data confidently with spreadsheets",
      successDefinition: "Complete a dashboard project from raw data",
      assumptions: ["Two hours a week"],
      obstacles: [{ obstacle: "Time", response: "Short sessions" }],
      weeklyRoutine: [{ day: "Sat", activity: "Practice", minutes: 60 }],
      milestones: [
        {
          key: "m1",
          title: "Learn spreadsheet basics",
          description: "",
          dueDate: "2027-01-15",
          tasks: [
            { key: "t1", title: "Finish beginner course", notes: "", priority: "high", dueDate: "2027-01-10", estimateMinutes: 60 },
            { key: "t2", title: "Build a sample sheet", notes: "", priority: "medium", dueDate: "2027-01-14", estimateMinutes: null },
          ],
        },
        {
          key: "m2",
          title: "Build a dashboard",
          description: "",
          dueDate: "2027-02-15",
          tasks: [{ key: "t3", title: "Clean a dataset", notes: "", priority: "medium", dueDate: "2027-02-01", estimateMinutes: 90 }],
        },
      ],
    };

    const draftRow = await db.query<{ id: string }>(
      "insert into public.plan_drafts (user_id, goal_id, mode, payload) values ($1, $2, 'initial', $3::jsonb) returning id",
      [USER_A, goalId, JSON.stringify(initialPayload)],
    );
    const draftId = draftRow.rows[0]!.id;

    const applied = await db.query<{ apply_plan_draft: { milestonesAdded: number; tasksAdded: number; milestonesRemoved: number; tasksRemoved: number } }>(
      "select public.apply_plan_draft($1::uuid, $2::jsonb)",
      [draftId, JSON.stringify(initialPayload)],
    );
    expect(applied.rows[0]?.apply_plan_draft).toEqual({ milestonesAdded: 2, tasksAdded: 3, milestonesRemoved: 0, tasksRemoved: 0 });

    const goal = await db.query<{ status: string; target_outcome: string; source: string }>(
      "select status, target_outcome, source from public.goals where id = $1",
      [goalId],
    );
    expect(goal.rows[0]).toEqual({ status: "in_progress", target_outcome: "Analyse data confidently with spreadsheets", source: "ai" });

    // A second apply of the same draft is rejected (status is no longer pending).
    await expect(db.query("select public.apply_plan_draft($1::uuid, $2::jsonb)", [draftId, JSON.stringify(initialPayload)])).rejects.toThrow(/DRAFT_NOT_PENDING/);

    // User edits the first milestone and completes t2. Those must survive a regenerate.
    const ms = await db.query<{ id: string }>("select id from public.milestones where goal_id = $1 order by position limit 1", [goalId]);
    const editedMilestoneId = ms.rows[0]!.id;
    await db.query("update public.milestones set title = 'My own basics', user_edited = true where id = $1", [editedMilestoneId]);
    await db.query("update public.tasks set status = 'completed', completed_at = now() where goal_id = $1 and title = 'Build a sample sheet'", [goalId]);

    const regeneratePayload = {
      ...initialPayload,
      outcome: "Regenerated outcome",
      milestones: [
        {
          key: "m1",
          title: "Fresh milestone",
          description: "",
          dueDate: "2027-01-20",
          tasks: [{ key: "t1", title: "Fresh task", notes: "", priority: "high", dueDate: "2027-01-18", estimateMinutes: 30 }],
        },
      ],
    };
    const regenDraft = await db.query<{ id: string }>(
      "insert into public.plan_drafts (user_id, goal_id, mode, payload) values ($1, $2, 'regenerate', $3::jsonb) returning id",
      [USER_A, goalId, JSON.stringify(regeneratePayload)],
    );
    // Another user cannot apply A's draft.
    await asUser(db, USER_B);
    await expect(
      db.query("select public.apply_plan_draft($1::uuid, $2::jsonb)", [regenDraft.rows[0]!.id, JSON.stringify(regeneratePayload)]),
    ).rejects.toThrow(/DRAFT_NOT_FOUND/);

    await asUser(db, USER_A);
    const regen = await db.query<{ apply_plan_draft: { milestonesAdded: number; tasksAdded: number; milestonesRemoved: number; tasksRemoved: number } }>(
      "select public.apply_plan_draft($1::uuid, $2::jsonb)",
      [regenDraft.rows[0]!.id, JSON.stringify(regeneratePayload)],
    );
    // Removed: untouched AI milestone m2 + its task t3, plus untouched task t1 under the edited milestone.
    // Kept: edited milestone m1 and the completed task t2.
    expect(regen.rows[0]?.apply_plan_draft).toEqual({ milestonesAdded: 1, tasksAdded: 1, milestonesRemoved: 1, tasksRemoved: 2 });

    const kept = await db.query<{ title: string; user_edited: boolean }>("select title, user_edited from public.milestones where id = $1", [editedMilestoneId]);
    expect(kept.rows[0]).toEqual({ title: "My own basics", user_edited: true });
    const completedKept = await db.query<{ status: string; milestone_id: string | null }>(
      "select status, milestone_id from public.tasks where goal_id = $1 and title = 'Build a sample sheet'",
      [goalId],
    );
    expect(completedKept.rows[0]?.status).toBe("completed");
    // t2 belongs to the kept (user-edited) milestone, so its link stays intact.
    expect(completedKept.rows[0]?.milestone_id).toBe(editedMilestoneId);
    const fresh = await db.query<{ title: string }>(
      "select title from public.milestones where goal_id = $1 and source = 'ai' and id <> $2",
      [goalId, editedMilestoneId],
    );
    expect(fresh.rows.map((r) => r.title)).toEqual(["Fresh milestone"]);
    const oldUntouched = await db.query<{ count: string }>(
      "select count(*)::text as count from public.milestones where goal_id = $1 and title = 'Build a dashboard'",
      [goalId],
    );
    expect(oldUntouched.rows[0]?.count).toBe("0");
    const draftStatus = await db.query<{ status: string }>("select status from public.plan_drafts where id = $1", [regenDraft.rows[0]!.id]);
    expect(draftStatus.rows[0]?.status).toBe("applied");
    const oldDraft = await db.query<{ status: string }>("select status from public.plan_drafts where id = $1", [draftId]);
    expect(oldDraft.rows[0]?.status).toBe("applied");
  });

  it("restricts privileged columns, settings and service-only tables", async () => {
    await asUser(db, USER_A);

    // Profile safe update works, role escalation does not.
    const renamed = await db.query<{ display_name: string }>(
      "update public.profiles set display_name = 'Ama O.' where id = $1 returning display_name",
      [USER_A],
    );
    expect(renamed.rows[0]?.display_name).toBe("Ama O.");
    await expect(db.query("update public.profiles set role = 'admin' where id = $1", [USER_A])).rejects.toThrow();

    // Settings and service-only tables are not accessible to normal users.
    await expect(db.query("select * from public.app_settings")).rejects.toThrow();
    await expect(db.query("select * from public.admin_audit_events")).rejects.toThrow();
    await expect(db.query("select * from public.webhook_events")).rejects.toThrow();
    await expect(db.query("select * from public.reminder_deliveries")).rejects.toThrow();
    await expect(
      db.query("insert into public.entitlements (user_id, source) values ($1, 'admin')", [USER_A]),
    ).rejects.toThrow();
    await expect(
      db.query("insert into public.notifications (user_id, kind, title) values ($1, 'system', 'fake')", [USER_A]),
    ).rejects.toThrow();

    // Analytics events can only be inserted for yourself.
    await db.query("insert into public.analytics_events (user_id, event) values ($1, 'test_event')", [USER_A]);
    await expect(
      db.query("insert into public.analytics_events (user_id, event) values ($1, 'spoof')", [USER_B]),
    ).rejects.toThrow();
    await expect(db.query("select * from public.analytics_events")).rejects.toThrow();

    await asService(db);
    const logged = await db.query("select id from public.analytics_events where event = 'test_event'");
    expect(logged.rows).toHaveLength(1);
  });

  it("protects user-edited goal-level plan fields during regeneration (migration 006)", async () => {
    await asUser(db, USER_A);
    const { rows: goalRows } = await db.query<{ id: string }>(
      `insert into public.goals (user_id, title, target_outcome, success_definition)
       values ($1, 'Regeneration guard test', 'Initial outcome', 'Initial success') returning id`,
      [USER_A],
    );
    const goalId = goalRows[0]!.id;
    const makePayload = (suffix: string) => ({
      outcome: `AI outcome ${suffix}`,
      successDefinition: `AI success ${suffix}`,
      assumptions: ["About 2 hours a week"],
      obstacles: [{ obstacle: "Busy weeks", response: "Do a shorter session" }],
      weeklyRoutine: [{ day: "Mon", activity: "Review the plan", minutes: 15 }],
      milestones: [
        {
          key: `m-${suffix}`,
          title: `Stage ${suffix}`,
          description: "",
          dueDate: "",
          tasks: [{ key: `t-${suffix}`, title: `Task ${suffix}`, notes: "", priority: "high", dueDate: "", estimateMinutes: 30 }],
        },
      ],
    });

    const first = makePayload("one");
    const { rows: draft1 } = await db.query<{ id: string }>(
      "insert into public.plan_drafts (user_id, goal_id, mode, payload) values ($1, $2, 'initial', $3::jsonb) returning id",
      [USER_A, goalId, JSON.stringify(first)],
    );
    await db.query("select public.apply_plan_draft($1::uuid, $2::jsonb)", [draft1[0]!.id, JSON.stringify(first)]);

    // The user edits the definition of success by hand.
    await db.query("update public.goals set success_definition = 'My own success wording' where id = $1", [goalId]);

    const second = makePayload("two");
    const { rows: draft2 } = await db.query<{ id: string }>(
      "insert into public.plan_drafts (user_id, goal_id, mode, payload) values ($1, $2, 'regenerate', $3::jsonb) returning id",
      [USER_A, goalId, JSON.stringify(second)],
    );
    await db.query("select public.apply_plan_draft($1::uuid, $2::jsonb)", [draft2[0]!.id, JSON.stringify(second)]);

    const { rows: finalRows } = await db.query<{
      target_outcome: string;
      success_definition: string;
      goal_fields_user_edited: Record<string, boolean>;
    }>("select target_outcome, success_definition, goal_fields_user_edited from public.goals where id = $1", [goalId]);
    expect(finalRows[0]?.success_definition).toBe("My own success wording");
    expect(finalRows[0]?.goal_fields_user_edited?.success_definition).toBe(true);
    expect(finalRows[0]?.goal_fields_user_edited?.target_outcome).toBeUndefined();
    expect(finalRows[0]?.target_outcome).toBe("AI outcome two");

    await asService(db);
  });
});
