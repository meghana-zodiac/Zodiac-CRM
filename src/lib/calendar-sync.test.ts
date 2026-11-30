import { describe, it, expect } from "vitest";
import { mapCalendarMeetings, type CalendarEvent, type CalendarReference } from "./calendar-sync";
const event: CalendarEvent = {
  id: "g1",
  summary: "Client meeting",
  start: { dateTime: "2026-11-30T10:00:00+05:30" },
  end: { dateTime: "2026-11-30T11:00:00+05:30" },
  attendees: [{ email: "hr@client.com" }],
  hangoutLink: "https://meet.google.com/example",
};
const refs: CalendarReference[] = [
  { id: "client", type: "Client", company: "Client Ltd", emails: ["hr@client.com"] },
];
describe("calendar matching", () => {
  it("links a CRM contact but does not infer a held meeting", () => {
    const mapped = mapCalendarMeetings([event], refs, []);
    expect(mapped.payload[0]).toMatchObject({
      event_id: "g1",
      related_id: "client",
      mode: "virtual",
      status: "confirmed",
    });
    expect(mapped.payload[0]).not.toHaveProperty("meeting_outcome");
  });
  it("leaves private, all-day and unrelated events out of CRM", () => {
    expect(
      mapCalendarMeetings(
        [
          { ...event, visibility: "private" },
          { ...event, start: {} },
          { ...event, attendees: [] },
        ],
        refs,
        [],
      ).payload,
    ).toEqual([]);
  });
  it("does not choose between two different companies", () => {
    const r = mapCalendarMeetings(
      [event],
      [...refs, { id: "second", type: "Client", company: "Other Ltd", emails: ["hr@client.com"] }],
      [],
    );
    expect(r.payload).toEqual([]);
    expect(r.skipped).toBe(1);
  });
  it("reconciles a known cancellation even without attendees", () => {
    const r = mapCalendarMeetings([{ id: "g1", status: "cancelled" }], refs, [
      {
        id: "crm",
        calendar_event_id: "g1",
        due_date: event.start!.dateTime!,
        related_to_id: "client",
        related_to_type: "Client",
      },
    ]);
    expect(r.payload[0]).toMatchObject({ event_id: "g1", status: "cancelled" });
  });
  it("links one existing manual meeting instead of making a duplicate", () => {
    const r = mapCalendarMeetings([event], refs, [
      {
        id: "manual",
        calendar_event_id: null,
        due_date: event.start!.dateTime!,
        related_to_id: "client",
        related_to_type: "Client",
      },
    ]);
    expect(r.payload[0]?.["existing_activity_id"]).toBe("manual");
  });
  it("does not guess between duplicate manual meetings", () => {
    const a = {
      calendar_event_id: null,
      due_date: event.start!.dateTime!,
      related_to_id: "client",
      related_to_type: "Client",
    };
    expect(
      mapCalendarMeetings([event], refs, [
        { ...a, id: "one" },
        { ...a, id: "two" },
      ]).skipped,
    ).toBe(1);
  });
});
