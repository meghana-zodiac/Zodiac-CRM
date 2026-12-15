import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  error: null as null | { message: string },
  filters: [] as unknown[],
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      db.filters.push(["table", table]);
      const query = {
        select: () => query,
        in: (key: string, value: unknown) => {
          db.filters.push(["in", key, value]);
          return query;
        },
        eq: (key: string, value: unknown) => {
          db.filters.push(["eq", key, value]);
          return query;
        },
        neq: (key: string, value: unknown) => {
          db.filters.push(["neq", key, value]);
          return query;
        },
        order: async () => ({ data: db.rows, error: db.error }),
      };
      return query;
    },
  },
}));
import { findPendingLeadFollowUp } from "./lead-follow-up";
beforeEach(() => {
  db.rows = [];
  db.error = null;
  db.filters = [];
});
describe("opening a lead's follow-up task", () => {
  it("reopens an existing task with its date, notes, reminder and metadata intact", async () => {
    const task = {
      id: "existing",
      title: "Follow up: Aurora",
      due_date: "2026-12-18T06:00:00Z",
      reminder_at: "2026-12-18T05:30:00Z",
      notes: "Keep these notes",
      service_details: { custom: "keep" },
    };
    db.rows = [task];
    expect(await findPendingLeadFollowUp("lead-one")).toBe(task);
    expect(db.filters).toContainEqual(["eq", "related_to_id", "lead-one"]);
    expect(db.filters).toContainEqual(["in", "related_to_type", ["Corporate Lead", "Lead"]]);
    expect(db.filters).toContainEqual(["eq", "activity_type", "Task"]);
    expect(db.filters).toContainEqual(["neq", "status", "Completed"]);
  });
  it("recognises a call-created follow-up with a different subject", async () => {
    const task = {
      id: "call-task",
      title: "Send Proposal: 123",
      service_details: { source: "Call follow-up" },
    };
    db.rows = [task];
    expect(await findPendingLeadFollowUp("lead-one")).toBe(task);
  });
  it("allows a new follow-up when only unrelated tasks exist", async () => {
    db.rows = [{ id: "other", title: "Check address", service_details: {} }];
    expect(await findPendingLeadFollowUp("lead-one")).toBeNull();
  });
  it("does not create another task when checking existing tasks fails", async () => {
    db.error = { message: "Offline" };
    await expect(findPendingLeadFollowUp("lead-one")).rejects.toThrow(
      "Could not check existing follow-up tasks: Offline",
    );
  });
});
