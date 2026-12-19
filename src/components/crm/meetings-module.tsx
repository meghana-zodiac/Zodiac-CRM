import { CrmName } from "@/components/crm/crm-display-name";
import { useLinkedActivity } from "./use-linked-activity";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  activitiesQuery,
  activityRelatedRecordsQuery,
  formatDateTime,
  type Activity,
} from "@/lib/crm";
import { performanceToday } from "@/lib/performance";
import {
  meetingCanBeHeld,
  meetingFields,
  meetingOutcome,
  prepareMeetingPayload,
} from "@/lib/meetings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { RecordDialog } from "./record-dialog";
import { CalendarPerformance } from "./calendar-performance";
import { useCrmIdentity } from "./use-crm-identity";
import { ownerMatches, useOwnerScope } from "./owner-filter";
const control = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const keys = ["activities", "calendar-meetings", "performance-auto", "performance-activity"];

function MeetingReview({ meeting, onDone }: { meeting: Activity; onDone: () => void }) {
  const qc = useQueryClient();
  const [outcome, setOutcome] = useState(
    meetingOutcome(meeting) === "Scheduled" ? "Held" : meetingOutcome(meeting),
  );
  const [mode, setMode] = useState(meeting.meeting_mode ?? "");
  const [notes, setNotes] = useState(meeting.notes ?? "");
  const [rescheduled, setRescheduled] = useState("");
  const [followup, setFollowup] = useState(false);
  const [action, setAction] = useState("");
  const [when, setWhen] = useState("");
  const [reviewId] = useState(() => crypto.randomUUID());
  const [taskId] = useState(() => crypto.randomUUID());
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("save_meeting_review", {
        p_id: meeting.id,
        p_review_id: reviewId,
        p_expected_updated_at: meeting.updated_at,
        p_outcome: outcome,
        p_mode: mode || null,
        p_notes: notes,
        p_rescheduled_at: rescheduled ? new Date(rescheduled).toISOString() : null,
        p_followup_id: followup ? taskId : null,
        p_followup_at: followup ? new Date(when).toISOString() : null,
        p_followup_title: followup ? action : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      for (const key of keys) void qc.invalidateQueries({ queryKey: [key] });
      toast.success("Meeting update saved");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <label className="grid gap-1 text-sm">
        Outcome
        <select className={control} value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          {["Held", "Cancelled", "Rescheduled"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Meeting type
        <select
          className={control}
          required={outcome === "Held"}
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="">Select type</option>
          <option value="virtual">Video / online</option>
          <option value="in_person">In person</option>
        </select>
      </label>
      {outcome === "Held" && !meetingCanBeHeld(meeting) && (
        <p role="status" className="text-sm text-muted-foreground">
          Confirm Held after the meeting has ended.
        </p>
      )}
      {outcome === "Rescheduled" &&
        (meeting.calendar_event_id ? (
          <p className="text-sm text-muted-foreground">
            Change the date in Google Calendar, then select Sync now here.
          </p>
        ) : (
          <label className="grid gap-1 text-sm">
            New date &amp; time
            <Input
              type="datetime-local"
              required
              value={rescheduled}
              onChange={(e) => setRescheduled(e.target.value)}
            />
          </label>
        ))}
      <label className="grid gap-1 text-sm">
        Notes
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={followup} onChange={(e) => setFollowup(e.target.checked)} />
        Schedule a follow-up
      </label>
      {followup && (
        <div className="space-y-3 rounded-lg border border-border p-3">
          <label className="grid gap-1 text-sm">
            Next action
            <Input required value={action} onChange={(e) => setAction(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm">
            Follow-up date &amp; time
            <Input
              type="datetime-local"
              required
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </label>
        </div>
      )}
      <Button
        type="submit"
        disabled={save.isPending || (outcome === "Held" && (!mode || !meetingCanBeHeld(meeting)))}
      >
        {save.isPending ? "Saving…" : "Save update"}
      </Button>
    </form>
  );
}
export function MeetingsModule() {
  const identity = useCrmIdentity();
  const { owner } = useOwnerScope();
  const qc = useQueryClient();
  const activities = useQuery(activitiesQuery());
  const records = useQuery(activityRelatedRecordsQuery());
  const [search, setSearch] = useState("");
  const [view, setView] = useState("Upcoming");
  const [editing, setEditing] = useState<Activity | null>(null);
  const [schedule, setSchedule] = useState(false);
  const [review, setReview] = useState<Activity | null>(null);
  useLinkedActivity("Meeting", setReview);
  const [calendarDate, setCalendarDate] = useState(performanceToday);
  const linkedRecords = [...(records.data ?? [])];
  if (editing?.related_to_id && !linkedRecords.some((r) => r.value === editing.related_to_id)) {
    linkedRecords.push({
      value: editing.related_to_id,
      label: `Current linked ${editing.related_to_type ?? "record"}`,
    });
  }
  const scope = identity.isAdmin ? owner : identity.member?.display_name;
  const rows = (activities.data ?? [])
    .filter(
      (a) => a.activity_type === "Meeting" && Boolean(scope) && ownerMatches(scope!, a.owner_name),
    )
    .filter((a) => {
      const status = meetingOutcome(a);
      const terminal = status === "Held" || status === "Cancelled";
      if (view === "Upcoming" && terminal) return false;
      if (view === "Held" && status !== "Held") return false;
      if (view === "Cancelled" && status !== "Cancelled") return false;
      const label = records.data?.find((r) => r.value === a.related_to_id)?.label ?? "";
      return `${a.title} ${a.notes ?? ""} ${a.owner_name ?? ""} ${label}`
        .toLowerCase()
        .includes(search.toLowerCase().trim());
    })
    .sort((a, b) =>
      view === "Upcoming"
        ? new Date(a.due_date ?? "9999").getTime() - new Date(b.due_date ?? "9999").getTime()
        : new Date(b.due_date ?? 0).getTime() - new Date(a.due_date ?? 0).getTime(),
    );
  return (
    <div className="space-y-5 p-3 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Client Meetings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Schedule, record the outcome and set the next follow-up.
          </p>
        </div>
        <Button
          disabled={!identity.member}
          onClick={() => {
            setEditing(null);
            setSchedule(true);
          }}
        >
          <Plus className="size-4" />
          Schedule meeting
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Meeting view" className="flex flex-wrap gap-1">
          {["Upcoming", "Held", "Cancelled", "All meetings"].map((v) => (
            <Button
              key={v}
              size="sm"
              variant={view === v ? "default" : "outline"}
              onClick={() => setView(v)}
            >
              {v}
            </Button>
          ))}
        </div>
        <Input
          className="w-full sm:w-64"
          aria-label="Search meetings"
          placeholder="Search meetings"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {activities.isError ? (
        <div role="alert">
          Meetings could not load.{" "}
          <Button variant="outline" onClick={() => void activities.refetch()}>
            Retry
          </Button>
        </div>
      ) : activities.isPending ? (
        <p role="status">Loading meetings…</p>
      ) : !rows.length ? (
        <p className="rounded-xl border border-border p-6 text-sm text-muted-foreground">
          No meetings in this view.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((a) => {
            const company = records.data?.find((r) => r.value === a.related_to_id)?.label;
            const details =
              a.service_details &&
              typeof a.service_details === "object" &&
              !Array.isArray(a.service_details)
                ? a.service_details
                : {};
            const url =
              typeof details["meeting_url"] === "string" &&
              /^https:\/\//.test(details["meeting_url"])
                ? details["meeting_url"]
                : null;
            return (
              <li key={a.id} className="rounded-xl border border-border bg-surface p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold">{a.title}</p>
                    {company && (
                      <p className="mt-1 text-sm text-primary">
                        {company.replace(/^\[[^\]]+\]\s*/, "")}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-muted-foreground">
                      {formatDateTime(a.due_date)} ·{" "}
                      {a.meeting_mode === "virtual"
                        ? "Video / online"
                        : a.meeting_mode === "in_person"
                          ? "In person"
                          : "Type not set"}
                    </p>
                    {identity.isAdmin && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        <CrmName name={a.owner_name} />
                      </p>
                    )}
                  </div>
                  <span className="text-sm font-medium">{meetingOutcome(a)}</span>
                </div>
                {a.notes && <p className="mt-3 whitespace-pre-wrap text-sm">{a.notes}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setReview(a)}>
                    Update outcome
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditing(a);
                      setSchedule(true);
                    }}
                  >
                    Edit
                  </Button>
                  {url && (
                    <a
                      className="inline-flex items-center px-2 text-sm text-primary underline"
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Join meeting
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <section className="space-y-3">
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <CalendarDays className="size-4" />
          Calendar date
          <Input
            className="w-auto"
            type="date"
            value={calendarDate}
            onChange={(e) => {
              if (e.target.value) setCalendarDate(e.target.value);
            }}
          />
        </label>
        <CalendarPerformance date={calendarDate} showMeetings={false} />
      </section>
      <RecordDialog
        open={schedule}
        onOpenChange={setSchedule}
        table="activities"
        title={editing ? "Edit meeting" : "Schedule meeting"}
        description={
          editing?.calendar_event_id
            ? "Change the time or attendees in Google Calendar, then sync here."
            : "Choose the company or contact and meeting time. Other fields are under More details."
        }
        fields={meetingFields(linkedRecords, identity.isAdmin, Boolean(editing?.calendar_event_id))}
        record={
          editing ?? {
            activity_type: "Meeting",
            status: "Pending",
            priority: "Medium",
            owner_name: identity.member?.display_name ?? "",
          }
        }
        fixedValues={{
          activity_type: "Meeting",
          ...(!editing ? { status: "Pending", meeting_outcome: "Scheduled" } : {}),
          ...(!identity.isAdmin ? { owner_name: identity.member?.display_name ?? "" } : {}),
          updated_at: new Date().toISOString(),
        }}
        preparePayload={(p) => prepareMeetingPayload(p, linkedRecords, editing)}
        invalidateKeys={keys}
      />
      <Dialog
        open={Boolean(review)}
        onOpenChange={(v) => {
          if (!v) setReview(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Update meeting</DialogTitle>
            <DialogDescription>{review?.title}</DialogDescription>
          </DialogHeader>
          {review && (
            <MeetingReview
              key={review.id}
              meeting={review}
              onDone={() => {
                setReview(null);
                void qc.invalidateQueries({ queryKey: ["activities"] });
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
