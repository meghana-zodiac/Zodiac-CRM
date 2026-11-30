import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarCheck,
  Building2,
  CheckSquare,
  Contact,
  FileSignature,
  Plus,
  Sparkles,
  UserCog,
} from "lucide-react";

import {
  BD_STAGES,
  TRAINING_STATUSES,
  activitiesQuery,
  compareActivityDates,
  currency,
  dashboardOverviewQuery,
  dealsQuery,
  dueBadge,
  formatDateTime,
  isToday,
  leadDashboardCountsQuery,
  trainingRequestsQuery,
} from "@/lib/crm";
import { StatusPill, activityTone, bdTone } from "@/components/crm/status-pill";
import { useCrmIdentity } from "@/components/crm/use-crm-identity";
import { bdTeamMembersQuery } from "@/lib/poa";
import { buildBdTeamPerformance } from "@/lib/bd-team-performance";
import { ownerMatches, useOwnerScope } from "@/components/crm/owner-filter";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Zodiac CRM" },
      {
        name: "description",
        content:
          "A modern Sales CRM application for managing leads, contacts, accounts, deals, and activities.",
      },
      { property: "og:title", content: "Zodiac CRM" },
      {
        property: "og:description",
        content:
          "A modern Sales CRM application for managing leads, contacts, accounts, deals, and activities.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

const openBdStages = BD_STAGES.filter((stage) => stage !== "SLA Signed");
const openTrainingStages = TRAINING_STATUSES.filter((status) => status !== "Completed & Invoiced");

function HomePage() {
  const { owner } = useOwnerScope();
  const identity = useCrmIdentity();
  const teamMembers = useQuery(bdTeamMembersQuery());
  const leadCounts = useQuery(leadDashboardCountsQuery());
  const overview = useQuery(dashboardOverviewQuery());
  const deals = useQuery(dealsQuery());
  const activities = useQuery(activitiesQuery());
  const trainingRequests = useQuery(trainingRequestsQuery());

  const dealList = (deals.data ?? []).filter((row) => ownerMatches(owner, row.owner_name));
  const activityList = (activities.data ?? []).filter((row) => ownerMatches(owner, row.owner_name));
  const requestList = (trainingRequests.data ?? []).filter((row) =>
    ownerMatches(owner, row.owner_name),
  );

  const pendingSlas = dealList.filter((deal) => deal.stage !== "SLA Signed");
  const pendingSlaValue = pendingSlas.reduce((sum, deal) => sum + (deal.amount ?? 0), 0);
  const pendingTraining = requestList.filter(
    (request) => request.status !== "Completed & Invoiced",
  );
  const meetingsToday = activityList.filter(
    (activity) =>
      activity.activity_type === "Meeting" &&
      isToday(activity.due_date) &&
      !["Cancelled", "Rescheduled"].includes(activity.meeting_outcome ?? ""),
  );
  const ownerSummary = buildBdTeamPerformance({
    members: teamMembers.data ?? [],
    viewer: identity.member,
    ownerFilter: owner,
    deals: deals.data ?? [],
    activities: activities.data ?? [],
    trainingRequests: trainingRequests.data ?? [],
    isToday,
  });
  const performanceLoading =
    identity.isLoading ||
    teamMembers.isPending ||
    deals.isPending ||
    activities.isPending ||
    trainingRequests.isPending;
  const performanceError =
    teamMembers.isError ||
    deals.isError ||
    activities.isError ||
    trainingRequests.isError ||
    (!identity.isLoading && !identity.member);
  const maxBdCount = Math.max(
    1,
    ...openBdStages.map((stage) => dealList.filter((deal) => deal.stage === stage).length),
  );
  const maxTrainingCount = Math.max(
    1,
    ...openTrainingStages.map(
      (status) => requestList.filter((request) => request.status === status).length,
    ),
  );

  const upcoming = activityList
    .filter((activity) => activity.status !== "Completed")
    .sort(compareActivityDates)
    .slice(0, 6);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const stats = [
    {
      label: "Corporate leads",
      value: String(overview.data?.counts.leads ?? leadCounts.data?.total ?? 0),
      sub: `${leadCounts.data?.active ?? 0} new or contacted`,
      icon: Sparkles,
      to: "/leads",
    },
    {
      label: "Clients",
      value: String(overview.data?.counts.accounts ?? 0),
      sub: "Client companies",
      icon: Building2,
      to: "/accounts",
    },
    {
      label: "Client contacts",
      value: String(overview.data?.counts.contacts ?? 0),
      sub: "Contact directory",
      icon: Contact,
      to: "/contacts",
    },
    {
      label: "Proposals & SLAs",
      value: String(overview.data?.counts.deals ?? 0),
      sub: `${pendingSlas.length} active · ${currency(pendingSlaValue)}`,
      icon: FileSignature,
      to: "/deals",
    },
    {
      label: "Trainer profiles",
      value: String(overview.data?.counts.trainers ?? 0),
      sub: `${pendingTraining.length} training requests pending`,
      icon: UserCog,
      to: "/trainers",
    },
  ] as const;

  return (
    <div className="space-y-5 px-4 py-5 sm:px-6">
      <div>
        <h1 className="text-lg font-semibold text-foreground">{greeting}, team</h1>
        <p className="text-sm text-muted-foreground">
          Your live overview of business development, client activity and L&amp;D delivery.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            to={stat.to}
            className="group rounded-lg border border-border bg-surface p-4 shadow-panel transition-shadow hover:shadow-raised"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {stat.label}
              </p>
              <stat.icon className="size-4 shrink-0 text-primary" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-foreground">{stat.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{stat.sub}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-lg border border-border bg-surface shadow-panel lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Recently added</h2>
              <p className="text-xs text-muted-foreground">Newest CRM records appear first</p>
            </div>
            <Sparkles className="size-4 text-primary" />
          </div>
          <ul className="divide-y divide-border">
            {(overview.data?.records ?? []).map((record) => (
              <li key={`${record.type}-${record.id}`}>
                <Link
                  to={record.to}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{record.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{record.detail}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusPill tone="neutral">{record.type}</StatusPill>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {formatDateTime(record.created_at)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
            {!overview.isLoading && (overview.data?.records.length ?? 0) === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                No records have been added yet
              </li>
            ) : null}
          </ul>
        </section>

        <section className="rounded-lg border border-border bg-surface p-4 shadow-panel">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Today at a glance</h2>
              <p className="text-xs text-muted-foreground">Items needing attention</p>
            </div>
            <CalendarCheck className="size-4 text-primary" />
          </div>
          <div className="space-y-2">
            <Link
              to="/meetings"
              className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-3 text-sm hover:bg-muted"
            >
              <span>Client meetings</span>
              <strong className="tabular-nums">{meetingsToday.length}</strong>
            </Link>
            <Link
              to="/deals"
              className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-3 text-sm hover:bg-muted"
            >
              <span>Active proposals</span>
              <strong className="tabular-nums">{pendingSlas.length}</strong>
            </Link>
            <Link
              to="/training-requests"
              className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-3 text-sm hover:bg-muted"
            >
              <span>Training requests</span>
              <strong className="tabular-nums">{pendingTraining.length}</strong>
            </Link>
          </div>
          <div className="mt-4 border-t border-border pt-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Quick access
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/leads"
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
              >
                <Plus className="size-3.5" /> Lead
              </Link>
              <Link
                to="/contacts"
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
              >
                <Plus className="size-3.5" /> Contact
              </Link>
              <Link
                to="/accounts"
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
              >
                <Plus className="size-3.5" /> Client
              </Link>
              <Link
                to="/tasks"
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
              >
                <Plus className="size-3.5" /> Task
              </Link>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-lg border border-border bg-surface p-4 shadow-panel">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">BD Team Performance</h2>
          <Link to="/deals" className="text-xs font-medium text-primary hover:underline">
            Open pipeline
          </Link>
        </div>
        {performanceLoading ? (
          <p role="status" className="py-5 text-sm text-muted-foreground">
            Loading team performance…
          </p>
        ) : performanceError ? (
          <div role="alert" className="py-5 text-sm text-muted-foreground">
            <p>Team performance could not be loaded.</p>
            <button
              type="button"
              className="mt-2 text-primary underline"
              onClick={() => window.location.reload()}
            >
              Reload dashboard
            </button>
          </div>
        ) : ownerSummary.length === 0 ? (
          <p className="py-5 text-sm text-muted-foreground">
            No approved team members match this view.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {ownerSummary.map((entry) => (
              <div key={entry.id} className="rounded-lg border border-border bg-background p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-foreground">{entry.owner}</p>
                  <StatusPill tone="info">{entry.openDeals} active deals</StatusPill>
                </div>
                <p className="mt-2 text-xl font-semibold tabular-nums text-foreground">
                  {currency(entry.pipelineValue)}
                </p>
                <p className="text-xs text-muted-foreground">Open pipeline value</p>
                <dl className="mt-3 grid grid-cols-1 gap-2 text-center sm:grid-cols-3">
                  <div className="rounded-md bg-muted/60 py-2">
                    <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Meetings
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums text-foreground">
                      {entry.meetings}
                    </dd>
                  </div>
                  <div className="rounded-md bg-muted/60 py-2">
                    <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Today
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums text-foreground">
                      {entry.meetingsToday}
                    </dd>
                  </div>
                  <div className="rounded-md bg-muted/60 py-2">
                    <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Training
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums text-foreground">
                      {entry.trainingRequests}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-surface p-4 shadow-panel">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              Staffing & consulting SLA pipeline
            </h2>
            <Link to="/deals" className="text-xs font-medium text-primary hover:underline">
              Open board
            </Link>
          </div>
          <ul className="space-y-3">
            {openBdStages.map((stage) => {
              const stageDeals = dealList.filter((deal) => deal.stage === stage);
              const value = stageDeals.reduce((sum, deal) => sum + (deal.amount ?? 0), 0);
              return (
                <li key={stage}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-foreground">{stage}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {stageDeals.length} proposals · {currency(value)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-muted">
                    <div
                      className="h-2 rounded-full bg-primary/80"
                      style={{ width: `${Math.max(4, (stageDeals.length / maxBdCount) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-lg border border-border bg-surface p-4 shadow-panel">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">L&D training pipeline</h2>
            <Link
              to="/training-requests"
              className="text-xs font-medium text-primary hover:underline"
            >
              Open board
            </Link>
          </div>
          <ul className="space-y-3">
            {openTrainingStages.map((status) => {
              const stageRequests = requestList.filter((request) => request.status === status);
              const participants = stageRequests.reduce(
                (sum, request) => sum + (request.participants ?? 0),
                0,
              );
              return (
                <li key={status}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-foreground">{status}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {stageRequests.length} requests · {participants} participants
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-muted">
                    <div
                      className="h-2 rounded-full bg-accent-foreground/70"
                      style={{
                        width: `${Math.max(4, (stageRequests.length / maxTrainingCount) * 100)}%`,
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-lg border border-border bg-surface p-4 shadow-panel">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Upcoming activities</h2>
            <CheckSquare className="size-4 text-muted-foreground" />
          </div>
          <ul className="divide-y divide-border">
            {upcoming.map((activity) => {
              const badge = dueBadge(activity.due_date);
              return (
                <li key={activity.id} className="py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {activity.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {activity.activity_type} · {formatDateTime(activity.due_date)}
                      </p>
                    </div>
                    <StatusPill
                      tone={badge.tone === "neutral" ? activityTone(activity.status) : badge.tone}
                    >
                      {badge.label}
                    </StatusPill>
                  </div>
                </li>
              );
            })}
            {upcoming.length === 0 ? (
              <li className="py-6 text-center text-sm text-muted-foreground">Nothing scheduled</li>
            ) : null}
          </ul>
        </section>

        <section className="rounded-lg border border-border bg-surface shadow-panel lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">Latest BD proposals</h2>
            <Link to="/deals" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <ul className="divide-y divide-border">
            {dealList.slice(0, 5).map((deal) => (
              <li key={deal.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{deal.deal_name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {deal.accounts?.name ?? "—"} · {deal.service_line ?? "—"} ·{" "}
                    {currency(deal.amount)}
                  </p>
                </div>
                <StatusPill tone={bdTone(deal.stage)}>{deal.stage}</StatusPill>
              </li>
            ))}
            {dealList.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-muted-foreground">
                No proposals yet
              </li>
            ) : null}
          </ul>
        </section>
      </div>
    </div>
  );
}
