import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, CalendarCheck, CalendarDays, CheckSquare, Clock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTime, TRAINING_STATUSES } from "@/lib/crm";
import { performanceToday, dailyPerformanceRangeQuery } from "@/lib/performance";
import { automaticPerformanceRangeQuery } from "@/lib/performance-auto";
import { scopedPerformanceDays } from "@/lib/performance-period";
import { reportTotals } from "@/lib/reporting";
import {
  homeCountsQuery,
  homeActivitiesQuery,
  homeRecentQuery,
  homeTrainingQuery,
  homeReferencesQuery,
  homeWork,
  homeActivityState,
  homeActivityLink,
} from "@/lib/home";
import { useCrmIdentity } from "@/components/crm/use-crm-identity";
import { MasterSheetBookings } from "@/components/crm/master-sheet-bookings";
import { useOwnerScope, ownerMatches } from "@/components/crm/owner-filter";
import { bdTeamMembersQuery } from "@/lib/poa";
const panel = "rounded-xl border border-border bg-surface shadow-panel";
const number = (value: number | null | undefined) =>
  typeof value === "number" ? value.toLocaleString("en-IN") : "—";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Zodiac CRM" },
      {
        name: "description",
        content: "Today’s tasks, client meetings and follow-ups in Zodiac CRM.",
      },
    ],
  }),
  component: HomePage,
});
export function HomePage() {
  const identity = useCrmIdentity(),
    { owner } = useOwnerScope();
  const today = performanceToday();
  const scope = identity.isAdmin ? owner : (identity.member?.display_name ?? "");
  const enabled = Boolean(identity.member) && Boolean(scope);
  const [filter, setFilter] = useState("attention"),
    [shown, setShown] = useState(8),
    [recentOpen, setRecentOpen] = useState(false),
    [trainingOpen, setTrainingOpen] = useState(false);
  const counts = useQuery({ ...homeCountsQuery(scope), enabled });
  const activities = useQuery({ ...homeActivitiesQuery(scope), enabled });
  const recent = useQuery({ ...homeRecentQuery(scope), enabled: enabled && recentOpen });
  const training = useQuery({ ...homeTrainingQuery(scope), enabled: enabled && trainingOpen });
  const members = useQuery(bdTeamMembersQuery());
  const names = (members.data ?? [])
    .filter(
      (m) =>
        m.active &&
        m.access_status === "approved" &&
        m.access_role === "bd_member" &&
        identity.isAdmin &&
        ownerMatches(scope, m.display_name),
    )
    .map((m) => m.display_name);
  const daily = useQuery({
    ...dailyPerformanceRangeQuery(today, today),
    enabled: enabled && identity.isAdmin && names.length > 0,
  });
  const automatic = useQuery({
    ...automaticPerformanceRangeQuery(today, today),
    enabled: enabled && identity.isAdmin && names.length > 0,
  });
  const days = scopedPerformanceDays(daily.data ?? [], automatic.data ?? [], names);
  const work = homeWork(activities.data ?? [], scope, today);
  const items =
    filter === "tasks_today"
      ? work.tasksToday
      : filter === "overdue"
        ? work.overdueTasks
        : filter === "meetings_today"
          ? work.meetingsToday
          : work.attention;
  const visible = items.slice(0, shown);
  const references = useQuery({
    ...homeReferencesQuery(scope, visible),
    enabled: enabled && visible.length > 0,
  });
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hourCycle: "h23",
    }).format(new Date()),
  );
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const summaryError = daily.error || automatic.error || members.error;
  const summaryLoading = daily.isPending || automatic.isPending || members.isPending;
  const cards = [
    {
      key: "tasks_today",
      label: "Follow-ups due today",
      count: work.tasksToday.length,
      icon: CheckSquare,
    },
    { key: "overdue", label: "Overdue tasks", count: work.overdueTasks.length, icon: Clock },
    {
      key: "meetings_today",
      label: "Today’s meetings",
      count: work.meetingsToday.length,
      icon: CalendarCheck,
    },
  ];
  const resetFilter = (next: string) => {
    setFilter(next);
    setShown(8);
  };
  return (
    <div className="space-y-5 px-3 py-5 sm:px-6">
      <header>
        <h1 className="text-xl font-semibold">
          {greeting}
          {identity.member ? `, ${identity.member.display_name}` : ""}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Today’s work and follow-ups · {today}
          {identity.isAdmin ? ` · ${scope === "all" ? "All members" : scope}` : ""}
        </p>
      </header>
      {identity.isLoading ? (
        <p role="status">Loading your workspace…</p>
      ) : !identity.member ? (
        <p role="alert">Your workspace could not be verified. Refresh to try again.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {cards.map((card) => (
              <button
                key={card.key}
                type="button"
                aria-pressed={filter === card.key}
                onClick={() => resetFilter(filter === card.key ? "attention" : card.key)}
                className={`${panel} p-4 text-left transition-colors hover:bg-muted/40 ${filter === card.key ? "ring-2 ring-primary" : ""}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted-foreground">{card.label}</span>
                  <card.icon className="size-4 text-primary" />
                </div>
                <span className="mt-2 block text-2xl font-semibold tabular-nums">
                  {activities.isPending || activities.isError ? "—" : number(card.count)}
                </span>
              </button>
            ))}
          </div>
          {identity.isAdmin && scope === "all" && (
            <MasterSheetBookings userId={identity.member.id} month={today.slice(0, 7)} />
          )}
          <nav aria-label="Quick access" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Leads", to: "/leads", icon: Sparkles },
              { label: "Clients", to: "/accounts", icon: Building2 },
              { label: "Tasks", to: "/tasks", icon: CheckSquare },
              { label: "Meetings", to: "/meetings", icon: CalendarDays },
            ].map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:bg-muted"
              >
                <link.icon className="size-4 text-primary" />
                {link.label}
              </Link>
            ))}
          </nav>
          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
              <h2 className="font-semibold">
                {filter === "tasks_today"
                  ? "Follow-ups due today"
                  : filter === "overdue"
                    ? "Overdue tasks"
                    : filter === "meetings_today"
                      ? "Today’s meetings"
                      : "Needs attention"}
              </h2>
              {filter !== "attention" && (
                <Button variant="ghost" size="sm" onClick={() => resetFilter("attention")}>
                  All items
                </Button>
              )}
            </div>
            {activities.error ? (
              <div role="alert" className="p-4 text-sm text-destructive">
                Today’s work could not load.{" "}
                <Button variant="outline" size="sm" onClick={() => void activities.refetch()}>
                  Retry
                </Button>
              </div>
            ) : activities.isPending ? (
              <p role="status" className="p-4 text-sm">
                Loading today’s work…
              </p>
            ) : !items.length ? (
              <p className="p-6 text-sm text-muted-foreground">
                No items need attention in this view.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {visible.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-medium">{a.title}</p>
                      {references.data?.[`${a.related_to_type}|${a.related_to_id}`] && (
                        <p className="mt-1 text-sm text-primary">
                          {references.data[`${a.related_to_type}|${a.related_to_id}`]}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {homeActivityState(a, today)} · {formatDateTime(a.due_date)}
                        {identity.isAdmin ? ` · ${a.owner_name ?? "Unassigned"}` : ""}
                      </p>
                    </div>
                    <Link
                      to={homeActivityLink(a)}
                      search={{ activity: a.id }}
                      className="shrink-0 rounded-md border border-border px-3 py-2 text-sm font-medium text-primary hover:bg-muted"
                      aria-label={`Open ${a.title}`}
                    >
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {shown < items.length && (
              <div className="border-t border-border p-3">
                <Button variant="outline" size="sm" onClick={() => setShown((n) => n + 8)}>
                  Show more
                </Button>
              </div>
            )}
          </section>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Corporate leads", to: "/leads", value: counts.data?.leads },
              { label: "Clients", to: "/accounts", value: counts.data?.clients },
            ].map((c) => (
              <Link key={c.to} to={c.to} className={`${panel} p-4 hover:bg-muted/30`}>
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <p className="mt-2 text-xl font-semibold tabular-nums">
                  {counts.isPending || counts.error ? "—" : number(c.value)}
                </p>
              </Link>
            ))}
          </div>
          {counts.error && (
            <p role="alert" className="text-sm text-destructive">
              Record totals could not load.{" "}
              <button className="underline" onClick={() => void counts.refetch()}>
                Retry totals
              </button>
            </p>
          )}
          {identity.isAdmin && names.length > 0 && (
            <section className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
                <h2 className="font-semibold">Team today</h2>
                <Link to="/team-performance" className="text-sm text-primary underline">
                  View performance
                </Link>
              </div>
              {summaryError ? (
                <div role="alert" className="p-4 text-sm text-destructive">
                  Team figures could not load.{" "}
                  <button
                    className="underline"
                    onClick={() => {
                      void daily.refetch();
                      void automatic.refetch();
                      void members.refetch();
                    }}
                  >
                    Retry figures
                  </button>
                </div>
              ) : summaryLoading ? (
                <p role="status" className="p-4 text-sm">
                  Loading team figures…
                </p>
              ) : (
                <div className="grid gap-3 p-3 lg:grid-cols-3">
                  {names.map((name) => {
                    const totals = reportTotals(days, [], [name], today, today);
                    return (
                      <article key={name} className="rounded-lg border border-border p-3">
                        <h3 className="font-medium">{name}</h3>
                        <dl className="mt-3 grid grid-cols-2 gap-3">
                          {(
                            [
                              ["Calls started", totals.calls],
                              ["Proposals shared", totals.proposals],
                              ["Meetings held", totals.meetings],
                              ["Clients onboarded", totals.clients],
                            ] as const
                          ).map(([label, value]) => (
                            <div key={label}>
                              <dt className="text-xs text-muted-foreground">{label}</dt>
                              <dd className="mt-1 font-semibold">{number(value)}</dd>
                            </div>
                          ))}
                        </dl>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          <details className={panel} onToggle={(e) => setRecentOpen(e.currentTarget.open)}>
            <summary className="cursor-pointer p-4 font-semibold">Recently added</summary>
            {recent.error ? (
              <p role="alert" className="p-4 text-sm text-destructive">
                Recent records could not load.{" "}
                <button className="underline" onClick={() => void recent.refetch()}>
                  Retry
                </button>
              </p>
            ) : recent.isPending ? (
              <p role="status" className="p-4 text-sm">
                Loading recent records…
              </p>
            ) : !recent.data?.length ? (
              <p className="p-4 text-sm text-muted-foreground">No recent records in this view.</p>
            ) : (
              <ul className="divide-y divide-border border-t border-border">
                {recent.data.map((r) => (
                  <li key={`${r.type}:${r.id}`}>
                    <Link
                      to={r.to}
                      className="flex items-start justify-between gap-3 p-4 hover:bg-muted/30"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">{r.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{r.detail}</p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">{r.type}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/contacts" className="m-4 inline-block text-sm text-primary underline">
              Client contacts{counts.data ? ` · ${number(counts.data.contacts)}` : ""}
            </Link>
          </details>
          <details className={panel} onToggle={(e) => setTrainingOpen(e.currentTarget.open)}>
            <summary className="cursor-pointer p-4 font-semibold">Training overview</summary>
            {training.error ? (
              <p role="alert" className="p-4 text-sm text-destructive">
                Training could not load.{" "}
                <button className="underline" onClick={() => void training.refetch()}>
                  Retry
                </button>
              </p>
            ) : training.isPending ? (
              <p role="status" className="p-4 text-sm">
                Loading training…
              </p>
            ) : (
              <ul className="space-y-3 border-t border-border p-4">
                {TRAINING_STATUSES.map((status) => {
                  const rows = (training.data ?? []).filter(
                    (r) => ownerMatches(scope, r.owner_name) && r.status === status,
                  );
                  return (
                    <li key={status} className="flex flex-wrap justify-between gap-2 text-sm">
                      <span>{status}</span>
                      <span className="text-muted-foreground">
                        {rows.length} requests ·{" "}
                        {rows.reduce((sum, r) => sum + (r.participants ?? 0), 0)} participants
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-wrap gap-4 p-4 text-sm text-primary underline">
              <Link to="/training-requests">Training requests</Link>
              <Link to="/trainers">
                Trainer profiles{counts.data ? ` · ${number(counts.data.trainers)}` : ""}
              </Link>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
