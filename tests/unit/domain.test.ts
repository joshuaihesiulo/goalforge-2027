import { describe, expect, it } from "vitest";
import {
  addDays,
  diffDays,
  formatDateShort,
  getMonthRange,
  getWeekKey,
  getWeekRange,
  isDateOnly,
  relativeDayLabel,
  todayInTimeZone,
  zonedDayBoundsUtc,
} from "@/lib/domain/dates";
import {
  buildRecurrenceRule,
  describeRecurrenceRule,
  nextOccurrence,
  parseRecurrenceRule,
  presetForRule,
  ruleFromPreset,
} from "@/lib/domain/recurrence";
import { computeGoalProgress, isManualTargetReached } from "@/lib/domain/progress";
import { canSetTopPriority, countHighPriorityActive, shouldNudgeHighPriority } from "@/lib/domain/priorities";
import {
  DEFAULT_LIMITS_SETTINGS,
  formatMoneyMinor,
  hasReachedLimit,
  isEntitlementActive,
  resolveLimits,
} from "@/lib/domain/access";
import {
  aiPlanSchema,
  buildDraftFromAi,
  normalizeClarify,
  planDraftPayloadSchema,
  toAiJsonSchema,
} from "@/lib/domain/plans";
import { computePeriodStats, type StatsGoal, type StatsMilestone, type StatsTask } from "@/lib/domain/review-stats";

describe("dates", () => {
  it("validates real calendar dates only", () => {
    expect(isDateOnly("2027-02-28")).toBe(true);
    expect(isDateOnly("2027-02-29")).toBe(false);
    expect(isDateOnly("2027-13-01")).toBe(false);
    expect(isDateOnly("2027-1-1")).toBe(false);
  });

  it("computes today in the user's time zone", () => {
    const instant = new Date("2026-12-31T23:30:00Z");
    expect(todayInTimeZone("Africa/Lagos", instant)).toBe("2027-01-01");
    expect(todayInTimeZone("UTC", instant)).toBe("2026-12-31");
    expect(todayInTimeZone("America/New_York", instant)).toBe("2026-12-31");
  });

  it("returns UTC bounds for the local day", () => {
    const { start, end, today } = zonedDayBoundsUtc("Africa/Lagos", new Date("2027-01-05T12:00:00Z"));
    expect(today).toBe("2027-01-05");
    expect(start.toISOString()).toBe("2027-01-04T23:00:00.000Z");
    expect(end.toISOString()).toBe("2027-01-05T23:00:00.000Z");
  });

  it("handles adding, diffing and period ranges", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(diffDays("2027-01-10", "2027-01-01")).toBe(9);
    expect(getWeekRange("2027-01-06")).toEqual({ start: "2027-01-04", end: "2027-01-10" });
    expect(getMonthRange("2027-02-14")).toEqual({ start: "2027-02-01", end: "2027-02-28" });
    expect(getWeekKey("2027-01-01")).toBe("2026-W53");
    expect(getWeekKey("2027-01-04")).toBe("2027-W01");
    expect(relativeDayLabel("2027-01-06", "2027-01-05")).toBe("Tomorrow");
    expect(formatDateShort("2027-01-05")).toBe("5 Jan");
  });
});

describe("recurrence", () => {
  it("parses and rejects rules", () => {
    expect(parseRecurrenceRule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR;UNTIL=2027-12-31")).toEqual({
      freq: "WEEKLY",
      interval: 2,
      byDay: [0, 4],
      until: "2027-12-31",
    });
    expect(parseRecurrenceRule("FREQ=YEARLY")).toBeNull();
    expect(parseRecurrenceRule("FREQ=DAILY;BYDAY=MO")).toBeNull();
    expect(parseRecurrenceRule("FREQ=DAILY;INTERVAL=0")).toBeNull();
    expect(parseRecurrenceRule("")).toBeNull();
    expect(buildRecurrenceRule({ freq: "WEEKLY", interval: 1, byDay: [4, 0] })).toBe(
      "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,FR",
    );
  });

  it("finds the next occurrence for each frequency", () => {
    expect(nextOccurrence("FREQ=DAILY;INTERVAL=1", "2027-01-05")).toBe("2027-01-06");
    expect(nextOccurrence("FREQ=DAILY;INTERVAL=3", "2027-01-30")).toBe("2027-02-02");
    expect(nextOccurrence("FREQ=WEEKLY;INTERVAL=1", "2027-01-05")).toBe("2027-01-12");
    // Friday -> next weekday is Monday
    expect(nextOccurrence("FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR", "2027-01-08")).toBe("2027-01-11");
    // Saturday with Mon/Wed -> Monday
    expect(nextOccurrence("FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE", "2027-01-09")).toBe("2027-01-11");
    // Monthly clamps to the end of a shorter month
    expect(nextOccurrence("FREQ=MONTHLY;INTERVAL=1", "2027-01-31")).toBe("2027-02-28");
    expect(nextOccurrence("FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=31", "2027-02-28")).toBe("2027-03-31");
    // UNTIL is inclusive
    expect(nextOccurrence("FREQ=DAILY;INTERVAL=1;UNTIL=2027-01-06", "2027-01-05")).toBe("2027-01-06");
    expect(nextOccurrence("FREQ=DAILY;INTERVAL=1;UNTIL=2027-01-06", "2027-01-06")).toBeNull();
    expect(nextOccurrence("not a rule", "2027-01-05")).toBeNull();
  });

  it("converts presets to rules and back", () => {
    const rule = ruleFromPreset("weekdays");
    expect(rule).toBe("FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR");
    expect(presetForRule(rule)).toBe("weekdays");
    expect(presetForRule("FREQ=DAILY;INTERVAL=1;UNTIL=2027-06-30")).toBe("daily");
    expect(ruleFromPreset("daily", "2027-06-30")).toBe("FREQ=DAILY;INTERVAL=1;UNTIL=2027-06-30");
    expect(presetForRule(null)).toBe("none");
    expect(describeRecurrenceRule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR")).toBe("Every 2 weeks on Mon, Fri");
  });
});

describe("progress", () => {
  const base = { manual_start: 0, manual_current: 0, manual_target: null };

  it("computes milestone progress", () => {
    const goal = { ...base, status: "in_progress", progress_mode: "milestones" };
    expect(computeGoalProgress(goal, []).percent).toBe(0);
    expect(computeGoalProgress(goal, [{ status: "completed" }, { status: "not_started" }]).percent).toBe(50);
    expect(computeGoalProgress({ ...goal, status: "completed" }, []).percent).toBe(100);
  });

  it("computes manual progress including decreasing targets", () => {
    const goal = { ...base, status: "in_progress", progress_mode: "manual", manual_start: 0, manual_current: 25000, manual_target: 100000, manual_unit: "NGN" };
    expect(computeGoalProgress(goal, []).percent).toBe(25);
    expect(computeGoalProgress({ ...goal, manual_current: 150000 }, []).percent).toBe(100);
    expect(isManualTargetReached({ ...goal, manual_current: 100000 })).toBe(true);
    expect(isManualTargetReached(goal)).toBe(false);

    const weight = { ...base, status: "in_progress", progress_mode: "manual", manual_start: 90, manual_current: 80, manual_target: 70, manual_unit: "kg" };
    expect(computeGoalProgress(weight, []).percent).toBe(50);
    expect(isManualTargetReached({ ...weight, manual_current: 69 })).toBe(true);
    const broken = { ...goal, manual_target: 0 };
    expect(computeGoalProgress(broken, []).percent).toBe(0);
  });
});

describe("priorities", () => {
  const goal = (id: string, over: Partial<{ status: string; priority: string; is_top_priority: boolean; archived_at: string | null; deleted_at: string | null }> = {}) => ({
    id,
    status: "in_progress",
    priority: "medium",
    is_top_priority: false,
    archived_at: null,
    deleted_at: null,
    ...over,
  });

  it("limits top priorities to three active goals", () => {
    const goals = [goal("a", { is_top_priority: true }), goal("b", { is_top_priority: true }), goal("c", { is_top_priority: true })];
    expect(canSetTopPriority(goals)).toBe(false);
    expect(canSetTopPriority(goals, "a")).toBe(true);
    expect(canSetTopPriority(goals.slice(0, 2))).toBe(true);
    // Completed, archived or deleted goals do not hold a slot; paused ones still do (matching the DB trigger).
    expect(canSetTopPriority([...goals.slice(0, 2), goal("c", { is_top_priority: true, status: "completed" })])).toBe(true);
    expect(canSetTopPriority([...goals.slice(0, 2), goal("c", { is_top_priority: true, status: "paused" })])).toBe(false);
    expect(canSetTopPriority([...goals.slice(0, 2), goal("c", { is_top_priority: true, archived_at: "2027-01-01T00:00:00Z" })])).toBe(true);
  });

  it("nudges when more than three active goals are high priority", () => {
    const goals = ["a", "b", "c", "d"].map((id) => goal(id, { priority: "high" }));
    expect(countHighPriorityActive(goals)).toBe(4);
    expect(shouldNudgeHighPriority(goals)).toBe(true);
    expect(shouldNudgeHighPriority(goals.slice(0, 3))).toBe(false);
  });
});

describe("access limits and entitlements", () => {
  it("merges per-user overrides over tier limits", () => {
    const resolved = resolveLimits("free", DEFAULT_LIMITS_SETTINGS, { assistantMessagesDaily: 5, planGenerationsDaily: null });
    expect(resolved.assistantMessagesDaily).toBe(5);
    expect(resolved.planGenerationsDaily).toBe(1);
    expect(resolved.maxActiveGoals).toBe(2);
    expect(resolveLimits("paid", DEFAULT_LIMITS_SETTINGS).maxActiveGoals).toBeNull();
  });

  it("checks entitlements and caps", () => {
    const active = { product_key: "goal_force_2027", status: "active" as const, expires_at: null };
    expect(isEntitlementActive(active)).toBe(true);
    expect(isEntitlementActive({ ...active, status: "revoked" })).toBe(false);
    expect(isEntitlementActive({ ...active, product_key: "goalforge_2028" })).toBe(false);
    expect(isEntitlementActive({ ...active, expires_at: "2026-01-01T00:00:00Z" }, "goal_force_2027", new Date("2026-06-01"))).toBe(false);
    expect(hasReachedLimit(3, 2)).toBe(false);
    expect(hasReachedLimit(3, 3)).toBe(true);
    expect(hasReachedLimit(null, 999)).toBe(false);
    expect(formatMoneyMinor(null, "NGN")).toBeNull();
    expect(formatMoneyMinor(1500000, "NGN")).toMatch(/15,000/);
  });
});

describe("AI plans and drafts", () => {
  const validPlan = {
    outcome: "Save ₦300,000 for a laptop by June",
    successDefinition: "₦300,000 saved in a dedicated account by 30 June",
    assumptions: ["You can save weekly"],
    milestones: [
      { title: "Set up savings", description: "Open a separate account", dueInDays: 7, tasks: [{ title: "Open savings account", notes: "", dueInDays: 3, priority: "high", estimateMinutes: 30 }] },
      { title: "Save first ₦100,000", description: "", dueInDays: 60, tasks: [{ title: "Transfer weekly", notes: "", dueInDays: 14, priority: "medium" }] },
      { title: "Reach ₦300,000", description: "", dueInDays: 150, tasks: [{ title: "Review progress", notes: "", dueInDays: 120, priority: "medium" }] },
    ],
    obstacles: [{ obstacle: "Impulse buying", response: "Wait 48 hours before non-essential purchases" }],
    weeklyRoutine: [{ day: "Sat", activity: "Transfer savings", minutes: 15 }],
  };

  it("validates AI output and builds a clamped draft", () => {
    const parsed = aiPlanSchema.parse(validPlan);
    const draft = buildDraftFromAi(parsed, { today: "2027-01-01", targetDate: "2027-02-01" });
    expect(draft.milestones).toHaveLength(3);
    expect(draft.milestones[0]?.key).toBe("m1");
    expect(draft.milestones[0]?.tasks[0]?.dueDate).toBe("2027-01-04");
    // 150 days is clamped to the 31-day horizon.
    expect(draft.milestones[2]?.dueDate).toBe("2027-02-01");
    expect(draft.milestones[2]?.tasks[0]?.dueDate).toBe("2027-02-01");
    // The task's own due date (14 days) is inside the horizon, so it is unchanged.
    expect(draft.milestones[1]?.tasks[0]?.dueDate).toBe("2027-01-15");
  });

  it("rejects plans with too few milestones", () => {
    expect(() => aiPlanSchema.parse({ ...validPlan, milestones: validPlan.milestones.slice(0, 2) })).toThrow();
  });

  it("normalizes clarification responses", () => {
    expect(
      normalizeClarify({ needsClarification: true, questions: ["What does done look like?"], title: "", targetOutcome: "", successDefinition: "", assumptions: [] }),
    ).toEqual({ type: "questions", questions: ["What does done look like?"] });
    expect(() =>
      normalizeClarify({ needsClarification: true, questions: [], title: "", targetOutcome: "", successDefinition: "", assumptions: [] }),
    ).toThrow();
    const suggestion = normalizeClarify({ needsClarification: false, questions: [], title: "Save ₦300,000", targetOutcome: "₦300,000 saved by June", successDefinition: "Money in a dedicated account", assumptions: [] });
    expect(suggestion.type).toBe("suggestion");
  });

  it("produces clean JSON Schema for Gemini", () => {
    const schema = toAiJsonSchema(aiPlanSchema);
    expect(schema.$schema).toBeUndefined();
    expect(schema.additionalProperties).toBeUndefined();
    expect(schema.type).toBe("object");
    expect(JSON.stringify(schema)).not.toContain("additionalProperties");
  });

  it("validates edited drafts and rejects duplicate keys", () => {
    const draft = buildDraftFromAi(aiPlanSchema.parse(validPlan), { today: "2027-01-01", targetDate: null });
    expect(planDraftPayloadSchema.parse(draft).milestones).toHaveLength(3);
    const duplicate = { ...draft, milestones: [draft.milestones[0], { ...draft.milestones[1], key: draft.milestones[0]!.key }] };
    expect(() => planDraftPayloadSchema.parse(duplicate)).toThrow();
  });
});

describe("review stats", () => {
  const goal = (over: Partial<StatsGoal> & { id: string; title: string }): StatsGoal => ({
    status: "in_progress",
    progress_mode: "milestones",
    manual_start: 0,
    manual_current: 0,
    manual_target: null,
    priority: "medium",
    is_top_priority: false,
    archived_at: null,
    deleted_at: null,
    completed_at: null,
    ...over,
  });

  it("summarises a period from recorded data", () => {
    const goals = [
      goal({ id: "g1", title: "Save 300k", is_top_priority: true }),
      goal({ id: "g2", title: "Learn Excel", status: "completed", completed_at: "2027-01-10T09:00:00Z" }),
      goal({ id: "g3", title: "Old goal", archived_at: "2027-01-02T09:00:00Z" }),
    ];
    const milestones: StatsMilestone[] = [
      { id: "m1", goal_id: "g1", title: "First 100k", status: "completed", due_date: "2027-01-08", completed_at: "2027-01-07T12:00:00Z" },
      { id: "m2", goal_id: "g1", title: "Halfway", status: "not_started", due_date: "2027-01-20", completed_at: null },
    ];
    const tasks: StatsTask[] = [
      { id: "t1", title: "Open account", status: "completed", due_date: "2027-01-06", completed_at: "2027-01-06T10:00:00Z" },
      { id: "t2", title: "Late task", status: "not_started", due_date: "2027-01-04", completed_at: null },
      { id: "t3", title: "Older task", status: "not_started", due_date: "2027-01-02", completed_at: null },
    ];

    const stats = computePeriodStats({ goals, milestones, tasks, start: "2027-01-04", end: "2027-01-10", asOf: "2027-01-10" });
    expect(stats.tasksCompletedInPeriod).toBe(1);
    expect(stats.milestonesCompletedInPeriod).toBe(1);
    expect(stats.goalsCompletedInPeriod).toBe(1);
    expect(stats.completedGoalTitles).toEqual(["Learn Excel"]);
    expect(stats.activeGoals).toBe(1);
    expect(stats.delayedTasks.map((t) => t.title)).toEqual(["Older task", "Late task"]);
    expect(stats.topPriorities).toEqual([{ title: "Save 300k", percent: 50 }]);
  });
});
