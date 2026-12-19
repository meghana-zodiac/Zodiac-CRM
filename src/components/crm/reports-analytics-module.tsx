import { CrmName } from "@/components/crm/crm-display-name";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bdTeamMembersQuery } from "@/lib/poa";
import {
  dailyPerformanceRangeQuery,
  monthlyPerformanceQuery,
  performanceToday,
  samePerformanceOwner,
} from "@/lib/performance";
import { automaticPerformanceRangeQuery } from "@/lib/performance-auto";
import { scopedPerformanceDays } from "@/lib/performance-period";
import {
  REPORT_METRICS,
  reportPeriod,
  reportTotals,
  reportTrend,
  taskReport,
  reportHistoryStartQuery,
  reportTasksQuery,
  reportCsv,
  type ReportPeriodMode,
} from "@/lib/reporting";
import { useOwnerScope } from "./owner-filter";
import { useCrmIdentity } from "./use-crm-identity";
const panel = "overflow-hidden rounded-xl border border-border bg-surface";
const control = "h-10 rounded-md border border-input bg-background px-3 text-sm";
const number = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-IN"));
const periods: [ReportPeriodMode, string][] = [
  ["this_month", "This month"],
  ["today", "Today"],
  ["30", "Last 30 days"],
  ["90", "Last 90 days"],
  ["month", "Choose month"],
  ["year", "This year"],
  ["financial_year", "Financial year to date"],
  ["custom", "Custom range"],
  ["all", "All time"],
];
export function ReportsAnalyticsModule({ view }: { view: "reports" | "analytics" }) {
  const identity = useCrmIdentity(),
    members = useQuery(bdTeamMembersQuery()),
    { owner } = useOwnerScope();
  const today = performanceToday();
  const [mode, setMode] = useState<ReportPeriodMode>("this_month"),
    [month, setMonth] = useState(today.slice(0, 7)),
    [from, setFrom] = useState(today),
    [to, setTo] = useState(today);
  const history = useQuery({
    ...reportHistoryStartQuery(),
    enabled: mode === "all" && Boolean(identity.member),
  });
  const period = reportPeriod(mode, today, month, from, to, history.data ?? today);
  const enabled =
    Boolean(identity.member) && !period.error && (mode !== "all" || Boolean(history.data));
  const daily = useQuery({ ...dailyPerformanceRangeQuery(period.start, period.end), enabled });
  const automatic = useQuery({
    ...automaticPerformanceRangeQuery(period.start, period.end),
    enabled,
  });
  const monthly = useQuery({ ...monthlyPerformanceQuery(), enabled: Boolean(identity.member) });
  const tasks = useQuery({ ...reportTasksQuery(period.start, period.end), enabled });
  const approved = (members.data ?? [])
    .filter((m) => m.active && m.access_status === "approved" && m.access_role === "bd_member")
    .map((m) => m.display_name);
  const names = identity.isAdmin
    ? approved.filter(
        (n) =>
          owner === "all" ||
          !approved.some((a) => samePerformanceOwner(a, owner)) ||
          samePerformanceOwner(n, owner),
      )
    : approved.filter((n) => samePerformanceOwner(n, identity.member?.display_name ?? ""));
  const days = scopedPerformanceDays(daily.data ?? [], automatic.data ?? [], names);
  const totals = period.error
    ? null
    : reportTotals(days, monthly.data ?? [], names, period.start, period.end);
  const team = names.map((name) => ({
    name,
    ...reportTotals(days, monthly.data ?? [], [name], period.start, period.end),
    ...taskReport(tasks.data ?? [], [name], period.start, period.end),
  }));
  const followups = taskReport(tasks.data ?? [], names, period.start, period.end);
  const trend = period.error
    ? []
    : reportTrend(days, monthly.data ?? [], names, period.start, period.end);
  const queries = [members, daily, automatic, monthly, tasks, ...(mode === "all" ? [history] : [])];
  const error = queries.find((q) => q.error)?.error;
  const loading =
    identity.isLoading || queries.some((q) => q.isPending && q.fetchStatus !== "idle");
  const scope = identity.isAdmin
    ? names.length === 1
      ? names[0]
      : "All BD members"
    : (identity.member?.display_name ?? "Your data");
  const ready = !loading && !error && !period.error && names.length > 0;
  function exportView() {
    if (!ready) return;
    const rows = (
      view === "reports"
        ? team.map((r) => ({
            Executive: r.name,
            ...Object.fromEntries(REPORT_METRICS.map(([key, label]) => [label, r[key]])),
            "Overdue follow-ups": r.overdue,
            "Upcoming follow-ups": r.upcoming,
            "Completed follow-ups": r.completed,
          }))
        : trend.map((r) => ({
            Date: r.date,
            ...Object.fromEntries(REPORT_METRICS.map(([key, label]) => [label, r[key]])),
          }))
    ).map((r) => ({
      "Period start": period.start,
      "Period end": period.end,
      ...(view === "analytics" ? { Executive: scope ?? "" } : {}),
      ...r,
    }));
    const url = URL.createObjectURL(
      new Blob([reportCsv(rows)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `zodiac-${view}-${period.start}-to-${period.end}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="space-y-5 p-3 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-accent">
            BD overview
          </p>
          <h1 className="mt-1 text-2xl font-semibold">
            {view === "reports" ? "Reports" : "Analytics"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {view === "reports"
              ? "Activity, client onboarding and follow-ups for the selected period."
              : "Trends and comparisons using the same performance figures."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={loading || Boolean(period.error)}
            onClick={() => {
              for (const q of queries) void q.refetch();
            }}
          >
            <RefreshCw className="size-4" />
            Refresh
          </Button>
          <Button size="sm" disabled={!ready} onClick={exportView}>
            <Download className="size-4" />
            Export CSV
          </Button>
        </div>
      </div>
      <nav
        aria-label="Reports and analytics"
        className="flex w-fit gap-1 rounded-lg border border-border bg-surface p-1"
      >
        {(["reports", "analytics"] as const).map((v) => (
          <Link
            key={v}
            to="/modules/$module"
            params={{ module: v }}
            className={`rounded-md px-3 py-2 text-sm ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            {v === "reports" ? "Reports" : "Analytics"}
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Period
          <select
            aria-label="Report period"
            className={control}
            value={mode}
            onChange={(e) => setMode(e.target.value as ReportPeriodMode)}
          >
            {periods.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        {mode === "month" && (
          <label className="grid gap-1 text-sm">
            Month
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </label>
        )}
        {mode === "custom" && (
          <>
            <label className="grid gap-1 text-sm">
              From
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm">
              To
              <Input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </>
        )}
        <p className="pb-2 text-sm text-muted-foreground">
          <CrmName name={scope} /> · {period.start} to {period.end}
        </p>
      </div>
      {period.error ? (
        <p role="alert" className="text-sm text-destructive">
          {period.error}
        </p>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 p-4 text-sm text-destructive"
        >
          Performance data could not load. Use Refresh to retry.
        </div>
      ) : loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading performance figures…
        </p>
      ) : !names.length ? (
        <p className="text-sm text-muted-foreground">No approved BD member matches this view.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            {REPORT_METRICS.map(([key, label]) => (
              <section key={key} className={`${panel} p-4`}>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {number(totals?.[key] ?? null)}
                </p>
              </section>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Saved daily figures replace automatic counts for the same person and day. Full-month
            client totals follow Team Performance; shorter ranges use daily onboarding figures.
            Meetings held includes online and in-person meetings.
          </p>
          {view === "reports" ? (
            <>
              <section className={panel}>
                <h2 className="border-b border-border p-4 font-medium">
                  {identity.isAdmin ? "Executive summary" : "Your summary"}
                </h2>
                <div className="space-y-3 p-3 md:hidden">
                  {team.map((r) => (
                    <article key={r.name} className="rounded-lg border border-border p-3">
                      <h3 className="font-semibold">
                        <CrmName name={r.name} />
                      </h3>
                      <dl className="mt-3 grid grid-cols-2 gap-3">
                        {REPORT_METRICS.map(([key, label]) => (
                          <div key={key}>
                            <dt className="text-xs text-muted-foreground">{label}</dt>
                            <dd className="mt-1 font-semibold tabular-nums">{number(r[key])}</dd>
                          </div>
                        ))}
                      </dl>
                    </article>
                  ))}
                </div>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[800px] text-sm">
                    <thead className="bg-muted/40">
                      <tr>
                        <th className="px-4 py-3 text-left">Executive</th>
                        {REPORT_METRICS.map(([key, label]) => (
                          <th key={key} className="px-3 py-3 text-right">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {team.map((r) => (
                        <tr key={r.name} className="border-t border-border">
                          <td className="px-4 py-3 font-medium">
                            <CrmName name={r.name} />
                          </td>
                          {REPORT_METRICS.map(([key]) => (
                            <td key={key} className="px-3 py-3 text-right tabular-nums">
                              {number(r[key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className={panel}>
                <h2 className="border-b border-border p-4 font-medium">Follow-up summary</h2>
                <p className="px-4 pt-3 text-xs text-muted-foreground">
                  Tasks due in the selected period.
                </p>
                <div className="grid grid-cols-3 gap-2 p-4">
                  {(
                    [
                      ["Overdue", followups.overdue],
                      ["Upcoming", followups.upcoming],
                      ["Completed", followups.completed],
                    ] as const
                  ).map(([l, v]) => (
                    <div key={l}>
                      <p className="text-xs text-muted-foreground">{l}</p>
                      <p className="mt-2 text-xl font-semibold">{number(v)}</p>
                    </div>
                  ))}
                </div>
                <Link to="/tasks" className="mx-4 mb-4 inline-block text-sm text-primary underline">
                  View tasks
                </Link>
              </section>
            </>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              <section className={panel}>
                <h2 className="border-b border-border p-4 font-medium">Activity over time</h2>
                <p className="px-4 pt-3 text-xs text-muted-foreground">
                  {trend.length > 0 && trend[0]?.start === trend[0]?.end ? "Daily" : "Monthly"}{" "}
                  totals within the selected dates.
                </p>
                <div
                  className="h-80 p-3"
                  role="img"
                  aria-label="New leads, calls started and proposals shared over the selected period"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trend} margin={{ left: 0, right: 12, top: 12, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" minTickGap={32} tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} width={38} />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="leads"
                        name="New leads"
                        stroke="#002b66"
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="calls"
                        name="Calls started"
                        stroke="#d1197e"
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="proposals"
                        name="Proposals shared"
                        stroke="#7c3aed"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
              <section className={panel}>
                <h2 className="border-b border-border p-4 font-medium">
                  {identity.isAdmin ? "Executive comparison" : "Your activity"}
                </h2>
                <p className="px-4 pt-3 text-xs text-muted-foreground">Selected-period totals.</p>
                <div
                  className="h-80 p-3"
                  role="img"
                  aria-label="Meetings held, clients onboarded and proposals shared by executive"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={team} margin={{ left: 0, right: 12, top: 12, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} width={38} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="meetings" name="Meetings held" fill="#002b66" />
                      <Bar dataKey="clients" name="Clients onboarded" fill="#d1197e" />
                      <Bar dataKey="proposals" name="Proposals shared" fill="#7c3aed" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
              <details className={`${panel} xl:col-span-2`}>
                <summary className="cursor-pointer p-4 text-sm font-medium">
                  View trend data
                </summary>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[800px] text-sm">
                    <thead>
                      <tr>
                        <th className="px-4 py-3 text-left">Date</th>
                        {REPORT_METRICS.map(([key, l]) => (
                          <th key={key} className="px-3 py-3 text-right">
                            {l}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {trend.map((r) => (
                        <tr key={r.date} className="border-t border-border">
                          <td className="px-4 py-3">{r.date}</td>
                          {REPORT_METRICS.map(([key]) => (
                            <td key={key} className="px-3 py-3 text-right">
                              {number(r[key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          )}
        </>
      )}
    </div>
  );
}
