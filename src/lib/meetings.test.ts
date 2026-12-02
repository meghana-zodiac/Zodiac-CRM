import { describe, it, expect } from "vitest";
import { meetingCanBeHeld, meetingFields, prepareMeetingPayload } from "./meetings";
import type { Activity } from "./crm";
const meeting = {
  id: "meeting",
  due_date: "2026-01-01T10:00:00Z",
  status: "Completed",
  related_to_id: "client",
  related_to_type: "Client",
  service_details: { private_history: "keep", ends_at: "2026-01-01T11:00:00Z" },
} as unknown as Activity;
describe("simplified meetings", () => {
  it("keeps one company selection and hides owner assignment for executives", () => {
    const fields = meetingFields([], false, false);
    expect(fields.find((f) => f.name === "meeting_mode")?.dependsOn).toBeUndefined();
    expect(fields.filter((f) => !f.moreDetails).map((f) => f.name)).toEqual([
      "title",
      "meeting_mode",
      "due_date",
      "related_to_id",
    ]);
    expect(
      fields.some(
        (f) => f.name === "owner_name" || f.name === "related_to_type" || f.name === "status",
      ),
    ).toBe(false);
    expect(
      meetingFields([], true, false).some((f) => f.name === "owner_name" && f.moreDetails),
    ).toBe(true);
  });
  it("infers link type without dropping hidden service details", () => {
    const p = prepareMeetingPayload(
      { related_to_id: "lead", service_details: { tat_days: 3 } },
      [{ value: "lead", label: "[Lead] Company" }],
      meeting,
    );
    expect(p["related_to_type"]).toBe("Corporate Lead");
    expect(p["service_details"]).toMatchObject({ private_history: "keep", tat_days: 3 });
  });
  it("resets held credit when a manual meeting time changes", () => {
    expect(prepareMeetingPayload({ due_date: "2027-01-01T10:00:00Z" }, [], meeting)).toMatchObject({
      status: "Pending",
      meeting_outcome: "Scheduled",
      meeting_held_on: null,
    });
  });
  it("preserves Held credit for the same timestamp in a different ISO representation", () => {
    const existing = { ...meeting, due_date: "2026-01-01T10:00:00+00:00" };
    expect(
      prepareMeetingPayload({ due_date: "2026-01-01T10:00:00.000Z" }, [], existing),
    ).not.toHaveProperty("meeting_outcome");
  });
  it("blocks unknown links and future or cancelled calendar confirmations", () => {
    expect(() => prepareMeetingPayload({ related_to_id: "bad" }, [], meeting)).toThrow();
    expect(
      meetingCanBeHeld(
        { ...meeting, calendar_event_id: "event" },
        Date.parse("2026-01-01T10:30:00Z"),
      ),
    ).toBe(false);
    expect(
      meetingCanBeHeld(
        {
          ...meeting,
          calendar_event_id: "event",
          service_details: { calendar_status: "cancelled" },
        },
        Date.now(),
      ),
    ).toBe(false);
    expect(meetingCanBeHeld(meeting, Date.parse("2026-01-02"))).toBe(true);
  });
});
