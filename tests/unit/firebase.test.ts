import { describe, expect, it } from "vitest";
import { docKeyFor, matchesFilters, parseOr } from "../../src/lib/firebase/filters";

describe("Firebase adapter filter translation", () => {
  it("matches equality, null checks and ranges", () => {
    const row = { user_id: "u1", status: "active", deleted_at: null, due_date: "2027-02-10", manual_current: 50 };
    expect(matchesFilters(row, [{ kind: "simple", col: "user_id", op: "=", value: "u1" }])).toBe(true);
    expect(matchesFilters(row, [{ kind: "simple", col: "user_id", op: "=", value: "u2" }])).toBe(false);
    expect(matchesFilters(row, [{ kind: "simple", col: "deleted_at", op: "is", value: null }])).toBe(true);
    expect(matchesFilters(row, [{ kind: "notNull", col: "deleted_at" }])).toBe(false);
    expect(matchesFilters(row, [{ kind: "simple", col: "due_date", op: "<=", value: "2027-02-28" }])).toBe(true);
    expect(matchesFilters(row, [{ kind: "simple", col: "due_date", op: "<", value: "2027-01-01" }])).toBe(false);
    expect(matchesFilters(row, [{ kind: "in", col: "status", values: ["paused", "active"] }])).toBe(true);
  });

  it("supports OR clauses for admin user search", () => {
    const row = { display_name: "Ada", email: "ada@example.com", id: "x" };
    const filters = [{ kind: "orClauses" as const, clauses: parseOr("display_name.ilike.%ad%,email.ilike.%nope%") }];
    expect(matchesFilters(row, filters)).toBe(true);
  });

  it("chooses stable Firestore document keys", () => {
    expect(docKeyFor("profiles", { id: "u1" })).toBe("u1");
    expect(docKeyFor("onboarding_responses", { user_id: "u1" })).toBe("u1");
    expect(docKeyFor("app_settings", { key: "limits" })).toBe("limits");
    expect(docKeyFor("check_ins", { user_id: "u1", kind: "weekly", period_start: "2027-01-04" })).toBe(
      "u1_weekly_2027-01-04",
    );
  });
});
