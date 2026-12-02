import { describe, expect, it } from "vitest";
import { homeWork, homeActivityState, homeOwnerFilter } from "./home";
import type { Activity } from "./crm";
const row = (id: string, changes: Partial<Activity> = {}) =>
  ({
    id,
    activity_type: "Task",
    status: "Pending",
    owner_name: "Edward D",
    due_date: "2026-12-02T04:30:00Z",
    ...changes,
  }) as Activity;
describe("Home action list", () => {
  it("uses India midnight boundaries with separate today and overdue counts", () => {
    const rows = [
      row("before", { due_date: "2026-12-01T18:29:59Z" }),
      row("start", { due_date: "2026-12-01T18:30:00Z" }),
      row("end", { due_date: "2026-12-02T18:30:00Z" }),
      row("undated", { due_date: null }),
      row("complete", { status: "Completed" }),
      row("other", { owner_name: "Nuzhat K" }),
    ];
    rows.push(row("past-call", { activity_type: "Call" }));
    const work = homeWork(rows, "Edward D", "2026-12-02");
    expect(work.tasksToday.map((r) => r.id)).toEqual(["start"]);
    expect(work.overdueTasks.map((r) => r.id)).toEqual(["before"]);
    expect(work.attention.map((r) => r.id)).toEqual(["start", "before", "undated"]);
    expect(homeActivityState(rows[0]!, "2026-12-02")).toBe("Overdue");
  });
  it("excludes cancelled and finished meetings and waits for Calendar reschedules", () => {
    const meetings = [
      row("scheduled", { activity_type: "Meeting" }),
      row("held", { activity_type: "Meeting", meeting_outcome: "Held" }),
      row("cancelled", { activity_type: "Meeting", meeting_outcome: "Cancelled" }),
      row("google-cancelled", {
        activity_type: "Meeting",
        service_details: { calendar_status: "cancelled" },
      }),
      row("google-rescheduled", {
        activity_type: "Meeting",
        meeting_outcome: "Rescheduled",
        calendar_event_id: "event",
      }),
      row("manual-rescheduled", { activity_type: "Meeting", meeting_outcome: "Rescheduled" }),
    ];
    expect(homeWork(meetings, "all", "2026-12-02").meetingsToday.map((r) => r.id)).toEqual([
      "scheduled",
      "manual-rescheduled",
    ]);
  });
  it("recognises Nuzhat's existing alias and never mixes other owners", () => {
    expect(
      homeWork(
        [
          row("alias", { owner_name: "Nuzhat" }),
          row("canonical", { owner_name: "Nuzhat K" }),
          row("edward"),
        ],
        "Nuzhat K",
        "2026-12-02",
      ).tasksToday.map((r) => r.id),
    ).toEqual(["alias", "canonical"]);
    expect(homeOwnerFilter("Nuzhat")).toBe('owner_name.ilike."Nuzhat K",owner_name.ilike."Nuzhat"');
    expect(homeOwnerFilter('A_%"')).toBe('owner_name.ilike."A\\_\\%\\""');
  });
});
