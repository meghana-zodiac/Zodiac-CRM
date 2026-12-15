import { WhatsAppCallButton } from "./whatsapp-call-button";
import { telephoneUrl } from "@/lib/phone-links";
import { TaskDetailsSheet } from "./task-details-sheet";
import { useLinkedActivity } from "./use-linked-activity";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, CheckCircle2, CircleDot, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, FilterPanel, ModuleHeader } from "@/components/crm/module-chrome";
import { RecordDialog } from "@/components/crm/record-dialog";
import { RecordDetailsSheet } from "@/components/crm/record-details-sheet";
import { RowActions } from "@/components/crm/row-actions";
import { StatusPill, activityTone } from "@/components/crm/status-pill";
import { activityFields } from "@/components/crm/field-defs";
import { OwnerFilter, ownerMatches, useOwnerScope } from "@/components/crm/owner-filter";
import { bdTeamMembersQuery, currentUserEmailQuery } from "@/lib/poa";
import {
  ACTIVITY_STATUSES,
  activityRelatedRecordsQuery,
  activitiesQuery,
  taskActivitiesQuery,
  compareActivityDates,
  dueBadge,
  formatDateTime,
  updateRecord,
  type Activity,
  type ActivityType,
} from "@/lib/crm";

type DueFilter = "all" | "open" | "today" | "overdue" | "upcoming" | "completed";
type DateView = "all" | "today" | "week" | "month" | "custom";

const DATE_VIEWS: Array<{ value: DateView; label: string }> = [
  { value: "all", label: "All dates" },
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "custom", label: "Custom" },
];

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function dueGroup(activity: Activity): DueFilter {
  if (activity.status === "Completed") return "completed";
  if (!activity.due_date) return "open";
  const due = new Date(activity.due_date);
  const start = startOfToday();
  const tomorrow = new Date(start);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (due < start) return "overdue";
  if (due < tomorrow) return "today";
  return "upcoming";
}

function callDetails(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function taskContactDetails(value: unknown) {
  const details = callDetails(value);
  if (!details) return null;
  const phones = [details.contact_phone, details.contact_phone_2, details.contact_landline].filter(
    (item): item is string => typeof item === "string" && Boolean(item.trim()),
  );
  const emails = [details.contact_email, details.contact_email_2].filter(
    (item): item is string => typeof item === "string" && Boolean(item.trim()),
  );
  const uniquePhones = [...new Set(phones)];
  const uniqueEmails = [...new Set(emails)];
  if (!uniquePhones.length && !uniqueEmails.length) return null;
  return { phones: uniquePhones, emails: uniqueEmails };
}

function formatElapsed(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes ? `${minutes}m ${remainder}s` : `${remainder}s`;
}

export function ActivityModule({
  type,
  title,
  createLabel,
}: {
  type: ActivityType;
  title: string;
  createLabel: string;
}) {
  const activityQuery = type === "Task" ? taskActivitiesQuery() : activitiesQuery();
  const activities = useQuery(activityQuery);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dueFilter, setDueFilter] = useState<DueFilter>("all");
  const [dateView, setDateView] = useState<DateView>("all");
  const [customDateFrom, setCustomDateFrom] = useState("");
  const [customDateTo, setCustomDateTo] = useState("");
  const { owner: ownerFilter } = useOwnerScope();
  const teamMembers = useQuery({ ...bdTeamMembersQuery(), enabled: type === "Task" });
  const userEmail = useQuery({ ...currentUserEmailQuery(), enabled: type === "Task" });
  const currentMember = teamMembers.data?.find(
    (member) => member.email.toLowerCase() === userEmail.data,
  );
  const [activeRep, setActiveRep] = useState<string>("");
  const [editing, setEditing] = useState<Activity | null>(null);
  const [viewing, setViewing] = useState<Activity | null>(null);
  useLinkedActivity(type, setViewing);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const relatedRecords = useQuery({
    ...activityRelatedRecordsQuery(),
    enabled: dialogOpen || Boolean(viewing),
  });

  const scopedMember = teamMembers.data?.find((member) => member.display_name === ownerFilter);
  const all = (activities.data ?? []).filter(
    (activity) =>
      activity.activity_type === type &&
      (ownerMatches(ownerFilter, activity.owner_name) ||
        (scopedMember && ownerMatches(scopedMember.email, activity.owner_name))) &&
      !["Cancelled", "Rescheduled"].includes(activity.meeting_outcome ?? ""),
  );

  const toggleComplete = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Activity["status"] }) =>
      updateRecord("activities", id, {
        status,
        completed_at: status === "Completed" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: activityQuery.queryKey, exact: true });
      const previous = queryClient.getQueryData<Activity[]>(activityQuery.queryKey);
      queryClient.setQueryData<Activity[]>(activityQuery.queryKey, (current = []) =>
        current.map((activity) =>
          activity.id === id
            ? {
                ...activity,
                status,
                completed_at: status === "Completed" ? new Date().toISOString() : null,
              }
            : activity,
        ),
      );
      return { previous };
    },
    onSuccess: () => toast.success("Activity updated"),
    onError: (error: Error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(activityQuery.queryKey, context.previous);
      }
      toast.error(error.message);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["activities"] }),
  });

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = all.filter((activity) => {
      if (statusFilter !== "all" && activity.status !== statusFilter) return false;
      if (type === "Task") {
        const group = dueGroup(activity);
        if (dueFilter === "open" && group === "completed") return false;
        if (dueFilter !== "all" && dueFilter !== "open" && group !== dueFilter) return false;

        if (dateView !== "all") {
          if (!activity.due_date) return false;
          const due = new Date(activity.due_date);
          const today = startOfToday();

          if (dateView === "today") {
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            if (due < today || due >= tomorrow) return false;
          }

          if (dateView === "week") {
            const weekStart = new Date(today);
            const daysSinceMonday = (weekStart.getDay() + 6) % 7;
            weekStart.setDate(weekStart.getDate() - daysSinceMonday);
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekEnd.getDate() + 7);
            if (due < weekStart || due >= weekEnd) return false;
          }

          if (dateView === "month") {
            const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
            const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1);
            if (due < monthStart || due >= monthEnd) return false;
          }

          if (dateView === "custom") {
            const from = customDateFrom ? new Date(`${customDateFrom}T00:00:00`) : null;
            const to = customDateTo ? new Date(`${customDateTo}T00:00:00`) : null;
            if (to) to.setDate(to.getDate() + 1);
            if (from && due < from) return false;
            if (to && due >= to) return false;
          }
        }
      }
      if (!term) return true;
      return [
        activity.title,
        activity.notes,
        activity.owner_name,
        activity.related_to_type,
        JSON.stringify(activity.service_details),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });

    return type === "Task" ? filtered.sort(compareActivityDates) : filtered;
  }, [
    all,
    search,
    statusFilter,
    ownerFilter,
    type,
    dueFilter,
    dateView,
    customDateFrom,
    customDateTo,
  ]);

  const taskCounts = useMemo(
    () => ({
      today: all.filter((activity) => dueGroup(activity) === "today").length,
      overdue: all.filter((activity) => dueGroup(activity) === "overdue").length,
      upcoming: all.filter((activity) => dueGroup(activity) === "upcoming").length,
      completed: all.filter((activity) => dueGroup(activity) === "completed").length,
    }),
    [all],
  );

  const relatedLabels = useMemo(
    () => new Map((relatedRecords.data ?? []).map((record) => [record.value, record.label])),
    [relatedRecords.data],
  );

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      <ModuleHeader
        title={title}
        count={rows.length}
        search={search}
        onSearchChange={setSearch}
        onToggleFilters={() => setShowFilters((prev) => !prev)}
        action={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {type !== "Task" ? (
              <OwnerFilter
                label="Logging as"
                value={activeRep}
                allowAll={false}
                onChange={setActiveRep}
              />
            ) : null}
            <Button
              size="sm"
              disabled={type === "Task" && !currentMember}
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" /> {createLabel}
            </Button>
          </div>
        }
      />

      {type === "Task" ? (
        <div className="grid grid-cols-2 gap-2 border-b border-border bg-muted/20 px-4 py-3 sm:grid-cols-4 sm:px-5">
          {(
            [
              ["today", "Due today", taskCounts.today, CalendarClock],
              ["overdue", "Overdue", taskCounts.overdue, AlertTriangle],
              ["upcoming", "Upcoming", taskCounts.upcoming, CircleDot],
              ["completed", "Completed", taskCounts.completed, CheckCircle2],
            ] as const
          ).map(([id, label, count, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setDueFilter((current) => (current === id ? "all" : id));
                setStatusFilter("all");
                setDateView("all");
              }}
              className={`flex min-h-16 items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                dueFilter === id
                  ? "border-primary bg-primary/5 text-primary"
                  : "border-border bg-surface hover:bg-muted/60"
              }`}
            >
              <Icon className="size-4 shrink-0" />
              <span className="min-w-0">
                <span className="block text-lg font-semibold tabular-nums">{count}</span>
                <span className="block truncate text-xs text-muted-foreground">{label}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {type === "Task" ? (
        <div className="border-b border-border bg-surface px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Task date
            </span>
            {DATE_VIEWS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setDateView(option.value);
                  setDueFilter("all");
                }}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  dateView === option.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-muted-foreground hover:bg-muted"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {dateView === "custom" ? (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:flex sm:items-end">
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                From
                <input
                  type="date"
                  value={customDateFrom}
                  onChange={(event) => setCustomDateFrom(event.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                To
                <input
                  type="date"
                  value={customDateTo}
                  min={customDateFrom || undefined}
                  onChange={(event) => setCustomDateTo(event.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                />
              </label>
              {customDateFrom || customDateTo ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCustomDateFrom("");
                    setCustomDateTo("");
                  }}
                >
                  Clear dates
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <FilterPanel
          className={showFilters ? "block w-full lg:w-56" : "hidden lg:block"}
          activeFilter={statusFilter}
          onFilterChange={(status) => {
            setStatusFilter(status);
            setDueFilter("all");
            if (status === "all") {
              setDateView("all");
              setCustomDateFrom("");
              setCustomDateTo("");
            }
          }}
          systemFilters={[
            { id: "all", label: `All ${title.toLowerCase()}`, count: all.length },
            ...ACTIVITY_STATUSES.map((status) => ({
              id: status,
              label: status,
              count: all.filter((activity) => activity.status === status).length,
            })),
          ]}
        />

        <div
          className={
            showFilters ? "hidden flex-1 p-4 lg:block sm:p-5" : "min-w-0 flex-1 p-4 sm:p-5"
          }
        >
          {activities.isError ? (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            >
              <p>{title} could not be loaded. Please retry.</p>
              <Button
                className="mt-3"
                size="sm"
                variant="outline"
                onClick={() => void activities.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : activities.isLoading ? (
            <EmptyState message="Loading activities…" />
          ) : rows.length === 0 ? (
            <EmptyState message={`No ${title.toLowerCase()} match this view.`} />
          ) : (
            <ul className="space-y-2">
              {rows.map((activity) => {
                const badge = dueBadge(activity.due_date);
                const details = type === "Call" ? callDetails(activity.service_details) : null;
                const taskContact =
                  type === "Task" ? taskContactDetails(activity.service_details) : null;
                return (
                  <li
                    key={activity.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-panel transition-colors hover:bg-muted/40 sm:gap-3 sm:p-3.5"
                    onClick={() => setViewing(activity)}
                  >
                    <div onClick={(event) => event.stopPropagation()}>
                      <Checkbox
                        className="mt-0.5"
                        checked={activity.status === "Completed"}
                        onCheckedChange={(checked) =>
                          toggleComplete.mutate({
                            id: activity.id,
                            status: checked ? "Completed" : "Pending",
                          })
                        }
                        aria-label="Toggle completed"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={
                            activity.status === "Completed"
                              ? "text-sm font-medium text-muted-foreground line-through"
                              : "text-sm font-medium text-foreground"
                          }
                        >
                          {activity.title}
                        </p>
                        <select
                          value={activity.status}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => {
                            event.stopPropagation();
                            toggleComplete.mutate({
                              id: activity.id,
                              status: event.target.value,
                            });
                          }}
                          disabled={toggleComplete.isPending}
                          className={
                            "cursor-pointer rounded-full border px-2 py-0.5 text-xs font-medium outline-none transition focus:ring-2 focus:ring-primary/30 disabled:cursor-wait disabled:opacity-60 " +
                            (activity.status === "Completed"
                              ? "border-success/30 bg-success/10 text-success"
                              : activity.status === "In Progress"
                                ? "border-warning/40 bg-warning/10 text-warning-foreground"
                                : "border-border bg-muted text-muted-foreground")
                          }
                          aria-label={`Change status for ${activity.title}`}
                          title="Click to change status"
                        >
                          {ACTIVITY_STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                        {activity.status !== "Completed" ? (
                          <StatusPill tone={badge.tone}>{badge.label}</StatusPill>
                        ) : null}
                        {type === "Task" ? (
                          <StatusPill
                            tone={
                              activity.priority === "High"
                                ? "danger"
                                : activity.priority === "Low"
                                  ? "neutral"
                                  : "warning"
                            }
                          >
                            {activity.priority} priority
                          </StatusPill>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDateTime(activity.due_date)} · {activity.owner_name ?? "Unassigned"}
                        {activity.related_to_type ? ` · ${activity.related_to_type}` : ""}
                      </p>
                      {activity.related_to_id && relatedLabels.get(activity.related_to_id) ? (
                        <p className="mt-1 truncate text-xs font-medium text-primary">
                          {relatedLabels.get(activity.related_to_id)}
                        </p>
                      ) : null}
                      {taskContact ? (
                        <div
                          className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {taskContact.phones.map((phone) => (
                            <a
                              key={`phone-${phone}`}
                              href={telephoneUrl(phone)}
                              data-call-record-id={activity.related_to_id ?? undefined}
                              data-call-record-type={activity.related_to_type ?? undefined}
                              className="font-medium text-primary underline-offset-2 hover:underline"
                            >
                              Phone: {phone}
                            </a>
                          ))}
                          <WhatsAppCallButton
                            phone={taskContact.phones[0]}
                            recordId={activity.related_to_id ?? undefined}
                            recordType={activity.related_to_type ?? undefined}
                          />
                          {taskContact.emails.map((email) => (
                            <a
                              key={`email-${email}`}
                              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-primary underline-offset-2 hover:underline"
                            >
                              Email: {email}
                            </a>
                          ))}
                        </div>
                      ) : null}
                      {activity.notes ? (
                        <p className="mt-1.5 text-xs text-muted-foreground">{activity.notes}</p>
                      ) : null}
                      {details ? (
                        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                          {typeof details.outcome === "string" ? (
                            <span className="rounded-full bg-primary/10 px-2 py-1 font-medium text-primary">
                              {details.outcome}
                            </span>
                          ) : null}
                          {typeof details.elapsed_seconds === "number" ? (
                            <span className="rounded-full bg-muted px-2 py-1 text-muted-foreground">
                              Approx. {formatElapsed(details.elapsed_seconds)}
                            </span>
                          ) : null}
                          {typeof details.next_action === "string" ? (
                            <span className="rounded-full bg-muted px-2 py-1 text-muted-foreground">
                              Next: {details.next_action}
                            </span>
                          ) : null}
                          {typeof details.priority === "string" ? (
                            <span className="rounded-full bg-muted px-2 py-1 text-muted-foreground">
                              {details.priority} priority
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div onClick={(event) => event.stopPropagation()}>
                      <RowActions
                        table="activities"
                        id={activity.id}
                        label={type}
                        onEdit={() => {
                          setEditing(activity);
                          setDialogOpen(true);
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        table="activities"
        title={editing ? `Edit ${type}` : createLabel}
        fields={activityFields(type, relatedRecords.data ?? [])}
        record={
          editing ?? {
            activity_type: type,
            status: "Pending",
            priority: "Medium",
            owner_name:
              type === "Task"
                ? ownerFilter === "all"
                  ? (currentMember?.display_name ?? "")
                  : ownerFilter
                : activeRep,
          }
        }
        fixedValues={{ updated_at: new Date().toISOString() }}
      />
      {type === "Task" ? (
        <TaskDetailsSheet
          record={viewing}
          relatedRecords={relatedRecords.data ?? []}
          onClose={() => setViewing(null)}
          onEdit={(activity) => {
            setViewing(null);
            setEditing(activity);
            setDialogOpen(true);
          }}
        />
      ) : (
        <RecordDetailsSheet
          record={viewing}
          fields={activityFields(type, relatedRecords.data ?? [])}
          label={type}
          title={(activity) => activity.title}
          onClose={() => setViewing(null)}
          onEdit={(activity) => {
            setViewing(null);
            setEditing(activity);
            setDialogOpen(true);
          }}
        />
      )}
    </div>
  );
}
