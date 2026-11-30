export type CalendarEvent = {
  id: string;
  status?: string;
  summary?: string;
  updated?: string;
  visibility?: string;
  eventType?: string;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  attendees?: { email?: string; self?: boolean; responseStatus?: string }[];
  organizer?: { email?: string };
  hangoutLink?: string;
  location?: string;
};
export type CalendarReference = {
  id: string;
  type: "Client" | "Lead";
  company: string;
  emails: string[];
};
export type ExistingCalendarMeeting = {
  id: string;
  calendar_event_id: string | null;
  due_date: string | null;
  related_to_id: string | null;
  related_to_type: string | null;
};
export function mapCalendarMeetings(
  events: CalendarEvent[],
  refs: CalendarReference[],
  existing: ExistingCalendarMeeting[],
) {
  const payload: Record<string, unknown>[] = [];
  let skipped = 0;
  const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const event of events) {
    const known = existing.find((a) => a.calendar_event_id === event.id);
    const declined = event.attendees?.some((a) => a.self && a.responseStatus === "declined");
    if (event.status === "cancelled" || declined) {
      if (known)
        payload.push({ event_id: event.id, status: "cancelled", updated: event.updated ?? null });
      continue;
    }
    if (
      event.visibility === "private" ||
      (event.eventType && event.eventType !== "default") ||
      !event.start?.dateTime
    )
      continue;
    const emails = new Set(
      [
        ...(event.attendees ?? []).filter((a) => !a.self).map((a) => a.email?.toLowerCase()),
        event.organizer?.email?.toLowerCase(),
      ].filter(Boolean),
    );
    const matches = refs.filter((r) => r.emails.some((e) => emails.has(e.toLowerCase())));
    const companies = new Set(matches.map((r) => normal(r.company)));
    if (!known && companies.size !== 1) {
      if (companies.size > 1) skipped++;
      continue;
    }
    const ref = known
      ? { id: known.related_to_id!, type: known.related_to_type as "Client" | "Lead" }
      : (matches.find((r) => r.type === "Client") ?? matches[0]);
    if (!ref) continue;
    const manual = existing.filter(
      (a) =>
        !a.calendar_event_id &&
        (a.related_to_id === ref.id ||
          refs.some(
            (r) =>
              r.id === a.related_to_id &&
              normal(r.company) ===
                normal((ref as CalendarReference).company ?? matches[0]?.company ?? ""),
          )) &&
        (a.related_to_type === ref.type ||
          ["Corporate Lead", "Lead", "Client"].includes(a.related_to_type ?? "")) &&
        Math.abs(
          new Date(a.due_date ?? 0).getTime() - new Date(event.start!.dateTime!).getTime(),
        ) <= 300000,
    );
    if (manual.length > 1) {
      skipped++;
      continue;
    }
    payload.push({
      event_id: event.id,
      status: event.status ?? "confirmed",
      title: event.summary ?? "Client meeting",
      starts_at: event.start.dateTime,
      ends_at: event.end?.dateTime ?? event.start.dateTime,
      related_type:
        manual[0]?.related_to_type ?? (ref.type === "Lead" ? "Corporate Lead" : ref.type),
      related_id: manual[0]?.related_to_id ?? ref.id,
      mode: event.hangoutLink ? "virtual" : event.location ? "in_person" : null,
      meeting_url: event.hangoutLink ?? null,
      location: event.location ?? null,
      updated: event.updated ?? null,
      existing_activity_id: known ? null : (manual[0]?.id ?? null),
    });
  }
  return { payload, skipped };
}
