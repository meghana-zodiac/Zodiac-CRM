import { describe, expect, it } from "vitest";
import { LEAD_FOLLOW_UP_FIELDS, leadFollowUpValues } from "./lead-follow-up";
import type { Lead } from "./crm";
describe("lead follow-up preparation", () => {
  it("keeps only five useful inputs and requires the follow-up date", () => {
    expect(LEAD_FOLLOW_UP_FIELDS.map((f) => f.name)).toEqual([
      "title",
      "due_date",
      "reminder_at",
      "priority",
      "notes",
    ]);
    expect(LEAD_FOLLOW_UP_FIELDS.find((f) => f.name === "due_date")?.required).toBe(true);
  });
  it("preserves the lead owner and contact details without mutating the lead", () => {
    const lead = {
      id: "lead-one",
      owner_name: "Edward D",
      contact_name: "HR Person",
      phone: "8652825422",
      phone_2: "9876543210",
      landline: "Board: 022-67692500",
      email: "hr@example.com",
      email_2: null,
    } as Lead;
    const before = JSON.stringify(lead);
    expect(leadFollowUpValues(lead)).toEqual({
      activity_type: "Task",
      status: "Pending",
      owner_name: "Edward D",
      related_to_type: "Corporate Lead",
      related_to_id: "lead-one",
      service_details: {
        contact_name: "HR Person",
        contact_phone: "8652825422",
        contact_phone_2: "9876543210",
        contact_landline: "Board: 022-67692500",
        contact_email: "hr@example.com",
        contact_email_2: null,
      },
    });
    expect(JSON.stringify(lead)).toBe(before);
  });
});
