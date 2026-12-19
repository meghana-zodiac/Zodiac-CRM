import { CrmName } from "@/components/crm/crm-display-name";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { syncGoogleCalendar } from "@/lib/calendar.functions";
import { calendarOAuthOptions, calendarSetupUrl } from "@/lib/calendar-errors";
import { indiaDayBounds } from "@/lib/performance";
import { useCrmIdentity } from "./use-crm-identity";
import type { Activity } from "@/lib/crm";
function MeetingConfirmation({ meeting }: { meeting: Activity }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState(meeting.meeting_mode ?? "");
  const confirm = useMutation({
    mutationFn: async (outcome: "Held" | "Cancelled" | "Rescheduled") => {
      const { error } = await supabase.rpc("confirm_calendar_meeting", {
        p_id: meeting.id,
        p_outcome: outcome,
        p_mode: mode || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      for (const key of ["calendar-meetings", "activities", "performance-auto"])
        qc.invalidateQueries({ queryKey: [key] });
      toast.success("Meeting outcome saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const details =
    meeting.service_details &&
    typeof meeting.service_details === "object" &&
    !Array.isArray(meeting.service_details)
      ? meeting.service_details
      : {};
  const ended = new Date(String(details["ends_at"] ?? meeting.due_date)).getTime() <= Date.now();
  return (
    <div className="flex flex-col gap-3 border-t border-border p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{meeting.title}</p>
        <p className="text-xs text-muted-foreground">
          {meeting.due_date
            ? new Date(meeting.due_date).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
            : "Unscheduled"}{" "}
          · {meeting.meeting_outcome ?? "Scheduled"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Meeting type for ${meeting.title}`}
          className="rounded-lg border border-input bg-background px-2 py-2 text-sm"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="">Meeting type</option>
          <option value="virtual">Video / online</option>
          <option value="in_person">In person</option>
        </select>
        <Button
          size="sm"
          disabled={
            confirm.isPending || !mode || !ended || details["calendar_status"] === "cancelled"
          }
          onClick={() => confirm.mutate("Held")}
        >
          Held
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={confirm.isPending}
          onClick={() => confirm.mutate("Cancelled")}
        >
          Cancelled
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={confirm.isPending}
          onClick={() => confirm.mutate("Rescheduled")}
        >
          Rescheduled
        </Button>
      </div>
    </div>
  );
}
export function CalendarPerformance({
  date,
  showMeetings = true,
}: {
  date: string;
  showMeetings?: boolean;
}) {
  const identity = useCrmIdentity();
  const qc = useQueryClient();
  const run = useServerFn(syncGoogleCalendar);
  const key = `zodiac-calendar-enabled:${identity.member?.id ?? ""}`;
  const [enabled, setEnabled] = useState(false);
  const [failure, setFailure] = useState("");
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const sync = useMutation({
    mutationFn: async () => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.provider_token;
      if (!token) throw new Error("Reconnect Google Calendar to grant calendar access.");
      return run({ data: { accessToken: token, date } });
    },
    onSuccess: (r) => {
      setFailure("");
      setLastSynced(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
      for (const k of ["calendar-meetings", "activities", "performance-auto"])
        qc.invalidateQueries({ queryKey: [k] });
      if (r.needsReview)
        setFailure(
          `${r.needsReview} ambiguous meetings were left unlinked. Review them in Calendar and link the correct CRM contacts.`,
        );
    },
    onError: (e: Error) => setFailure(e.message),
  });
  useEffect(() => {
    if (identity.member) setEnabled(window.localStorage.getItem(key) === "true");
  }, [identity.member, key]);
  useEffect(() => {
    if (!enabled) return;
    sync.mutate();
    const timer = window.setInterval(() => sync.mutate(), 300000);
    return () => window.clearInterval(timer); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, date]);
  const meetings = useQuery({
    queryKey: ["calendar-meetings", identity.member?.id, date],
    enabled: Boolean(identity.member) && showMeetings,
    queryFn: async () => {
      const { start, end } = indiaDayBounds(date);
      const { data, error } = await supabase
        .from("activities")
        .select("*")
        .eq("calendar_user_id", identity.member!.id)
        .gte("due_date", start)
        .lt("due_date", end)
        .order("due_date");
      if (error) throw error;
      return data;
    },
  });
  async function connect() {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: calendarOAuthOptions(
          window.location.origin,
          window.location.pathname,
          identity.member?.email ?? "",
        ),
      });
      if (error || !data.url)
        throw new Error(error?.message ?? "Google Calendar could not connect.");
      window.localStorage.setItem(key, "true");
      window.location.assign(data.url);
    } catch (e) {
      setFailure((e as Error).message);
    }
  }
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="font-medium">Your Google Calendar</h2>
          <p className="text-xs text-muted-foreground">
            <CrmName name={identity.member?.display_name} /> · client meetings only
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={connect}>
            {enabled ? "Reconnect Calendar" : "Connect Calendar"}
          </Button>
          {enabled && (
            <>
              <Button size="sm" disabled={sync.isPending} onClick={() => sync.mutate()}>
                {sync.isPending ? "Syncing…" : "Sync now"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  window.localStorage.removeItem(key);
                  setEnabled(false);
                  setFailure("");
                }}
              >
                Stop sync
              </Button>
            </>
          )}
        </div>
      </div>
      <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
        Matches primary-calendar meetings to your CRM contacts. Syncs every five minutes while this
        page is open and Google access is valid. Google may require reconnection when access
        expires. Only Held meetings count; update rescheduled meetings in Calendar, then sync.
      </p>
      {lastSynced && !failure && (
        <p className="px-4 pb-3 text-xs text-muted-foreground" role="status">
          Last synced at {lastSynced}
        </p>
      )}
      {failure && (
        <p role="status" className="px-4 pb-3 text-sm text-brand-accent">
          {failure}
        </p>
      )}
      {calendarSetupUrl(failure) && identity.isAdmin && (
        <a
          className="mx-4 mb-3 inline-block text-sm text-primary underline"
          href={calendarSetupUrl(failure)!}
          target="_blank"
          rel="noreferrer"
        >
          Open Google Calendar API settings
        </a>
      )}
      {showMeetings && meetings.error && (
        <p className="px-4 text-sm text-destructive">Meeting records could not load.</p>
      )}
      {showMeetings &&
        (meetings.data ?? []).map((m) => (
          <MeetingConfirmation key={`${m.id}:${m.updated_at}`} meeting={m} />
        ))}
      {showMeetings && !meetings.isPending && !meetings.data?.length && (
        <p className="border-t border-border p-4 text-sm text-muted-foreground">
          No linked calendar meetings for this date.
        </p>
      )}
    </section>
  );
}
