import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { mapCalendarMeetings, type CalendarEvent, type CalendarReference } from "./calendar-sync";
const input = z.object({
  accessToken: z.string().min(20).max(4096),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export const syncGoogleCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => input.parse(data))
  .handler(async ({ context, data }) => {
    const { data: access, error: accessError } = await context.supabase.rpc("performance_access");
    if (accessError || !access) throw new Error("Approved CRM device access is required.");
    const { data: member, error: memberError } = await context.supabase
      .from("bd_team_members")
      .select("display_name,email")
      .eq("id", context.userId)
      .single();
    if (memberError || !member) throw new Error("Your CRM membership could not be verified.");
    async function google(url: string, deletedId?: string) {
      const reply = await fetch(url, {
        headers: { Authorization: `Bearer ${data.accessToken}` },
        signal: AbortSignal.timeout(20000),
      });
      if (!reply.ok) {
        if (deletedId && (reply.status === 404 || reply.status === 410))
          return { id: deletedId, status: "cancelled" };
        if (reply.status === 401)
          throw new Error("Calendar permission expired. Reconnect Google Calendar.");
        if (reply.status === 403)
          throw new Error(
            "Calendar access was not granted, or Google Calendar API is not enabled for the CRM's Google project. Reconnect, or ask an admin to enable the API.",
          );
        throw new Error("Google Calendar could not be read. Try syncing again.");
      }
      return reply.json();
    }
    const profile = (await google("https://www.googleapis.com/oauth2/v3/userinfo")) as {
      email?: string;
      email_verified?: boolean;
    };
    if (
      profile.email?.toLowerCase() !== member.email.toLowerCase() ||
      profile.email_verified !== true
    )
      throw new Error("Connect the same Google account you use for the CRM.");
    const base = new Date(`${data.date}T00:00:00+05:30`);
    if (!Number.isFinite(base.getTime())) throw new Error("Choose a valid date.");
    const start = new Date(base.getTime() - 30 * 86400000).toISOString(),
      end = new Date(base.getTime() + 61 * 86400000).toISOString();
    const events: CalendarEvent[] = [];
    let token: string | undefined;
    do {
      const params = new URLSearchParams({
        timeMin: start,
        timeMax: end,
        singleEvents: "true",
        showDeleted: "true",
        maxResults: "250",
        ...(token ? { pageToken: token } : {}),
      });
      const page = (await google(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
      )) as { items?: CalendarEvent[]; nextPageToken?: string };
      events.push(...(page.items ?? []));
      token = page.nextPageToken;
      if (events.length > 3000)
        throw new Error(
          "Too many calendar events in this period. Use a smaller business calendar.",
        );
    } while (token);
    const ownerLabels =
      member.display_name.trim().toLowerCase() === "nuzhat k"
        ? [member.display_name, "Nuzhat"]
        : [member.display_name];
    async function owned<T>(table: "accounts" | "contacts" | "leads") {
      const rows: T[] = [];
      for (let from = 0; ; from += 1000) {
        const { data: page, error } = await context.supabase
          .from(table)
          .select("*")
          .in("owner_name", ownerLabels)
          .order("id")
          .range(from, from + 999);
        if (error) throw new Error("CRM records could not be read for calendar matching.");
        rows.push(...(page as T[]));
        if (page.length < 1000) return rows;
      }
    }
    const [accounts, contacts, leads, activityResult] = await Promise.all([
      owned<{ id: string; name: string; email_addresses: string[] }>("accounts"),
      owned<{ account_id: string | null; email: string | null; email_addresses: string[] }>(
        "contacts",
      ),
      owned<{ id: string; company_name: string; email: string | null }>("leads"),
      context.supabase
        .from("activities")
        .select("*")
        .eq("activity_type", "Meeting")
        .in("owner_name", ownerLabels)
        .gte("due_date", start)
        .lt("due_date", end)
        .order("id")
        .limit(1000),
    ]);
    if (activityResult.error) throw new Error("Existing meetings could not be read.");
    // Refresh already imported instances as well, including meetings moved outside the window.
    const missing = (activityResult.data ?? []).filter(
      (a) => a.calendar_event_id && !events.some((e) => e.id === a.calendar_event_id),
    );
    if (missing.length > 100)
      throw new Error(
        "Too many existing instances need reconciliation. Ask an admin to review the period.",
      );
    for (const a of missing) {
      try {
        const e = (await google(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(a.calendar_event_id!)}`,
          a.calendar_event_id!,
        )) as CalendarEvent;
        events.push(e);
      } catch {
        throw new Error(
          "An existing calendar meeting could not be reconciled. No meeting changes were saved.",
        );
      }
    }
    const refs: CalendarReference[] = accounts.map((a) => ({
      id: a.id,
      type: "Client",
      company: a.name,
      emails: [
        ...(a.email_addresses ?? []),
        ...contacts
          .filter((c) => c.account_id === a.id)
          .flatMap((c) => [c.email, ...(c.email_addresses ?? [])])
          .filter((s): s is string => Boolean(s)),
      ],
    }));
    refs.push(
      ...leads.map((l) => ({
        id: l.id,
        type: "Lead" as const,
        company: l.company_name,
        emails: l.email ? [l.email] : [],
      })),
    );
    const mapped = mapCalendarMeetings(events, refs, activityResult.data ?? []);
    if (mapped.payload.length > 1000)
      throw new Error("Too many matching meetings. Ask an admin to narrow the calendar period.");
    const { data: count, error } = await context.supabase.rpc("save_calendar_meetings", {
      p_events: mapped.payload as import("@/integrations/supabase/types").Json,
    });
    if (error) throw new Error(error.message);
    return { synced: count, needsReview: mapped.skipped };
  });
