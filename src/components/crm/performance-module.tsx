import {
  automaticPerformanceQuery,
  resolvedDaily,
  resolvedDays,
  sumResolved,
  monthlyClientTotal,
} from "@/lib/performance-auto";
import { CalendarPerformance } from "./calendar-performance";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Save, Pencil, RefreshCw } from "lucide-react";
import { toast } from "sonner";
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
import { useCrmIdentity } from "./use-crm-identity";
import { useOwnerScope } from "./owner-filter";
import { RecordDialog } from "./record-dialog";
import { ClientDetails } from "./client-details";
import { accountFields, leadFields } from "./field-defs";
import { EodModule } from "./eod-module";
import { EodReviewModule } from "./eod-review-module";
import {
  accountsQuery,
  contactsQuery,
  leadsQuery,
  currency,
  type Lead,
  type Account,
} from "@/lib/crm";
import { clientContractsQuery } from "@/lib/client-contracts";
import { bdTeamMembersQuery } from "@/lib/poa";
import {
  DAILY_TARGETS,
  DAILY_ACTUALS,
  MONTHLY_FIELDS,
  performanceToday,
  periodRange,
  dailyPerformanceQuery,
  latestImportedReportQuery,
  mergeCompanyServices,
  monthlyPerformanceQuery,
  performanceActivityQuery,
  recordedValue,
  sourceMeta,
  monthlyPeople,
  sumRecorded,
  samePerformanceOwner,
  savePerformanceDaily,
  savePerformanceMonthly,
  type PerformanceDaily,
  type MonthlyPerformance,
  type NumericDraft,
  type HistoricalCompany,
} from "@/lib/performance";

const control = "min-h-10 rounded-lg border border-input bg-background px-3 py-2 text-sm";
const panel = "overflow-hidden rounded-xl border border-border bg-surface";
const th =
  "whitespace-nowrap bg-muted/40 px-4 py-3 text-left text-xs font-medium uppercase text-muted-foreground";
const td = "border-t border-border px-4 py-3 text-sm";
const number = (value: number | null, money = false) =>
  value === null ? "—" : money ? currency(value) : value.toLocaleString("en-IN");
function Stat({
  label,
  actual,
  target,
  money = false,
}: {
  label: string;
  actual: number | null;
  target: number | null;
  money?: boolean;
}) {
  const percent =
    actual !== null && target !== null && target > 0 ? Math.round((actual / target) * 100) : null;
  return (
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">
        {number(actual, money)}{" "}
        <span className="text-sm font-normal text-muted-foreground">/ {number(target, money)}</span>
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${Math.min(100, percent ?? 0)}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {percent === null
          ? target
            ? "Achievement not recorded"
            : "Target not set"
          : `${percent}% of target`}
      </p>
    </div>
  );
}
function Heading({ team }: { team: boolean }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-brand-accent">
        BD performance
      </p>
      <h1 className="mt-1 text-2xl font-semibold">
        {team ? "Team Performance" : "Daily Performance"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {team
          ? "Monthly targets, client acquisition and commercial performance."
          : "Daily targets and achievements, with CRM activity alongside."}
      </p>
      <nav
        aria-label="Performance pages"
        className="mt-4 flex w-fit gap-1 rounded-lg border border-border bg-surface p-1"
      >
        <Link
          to="/daily-performance"
          className={`rounded-md px-3 py-2 text-sm ${!team ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
        >
          Daily Performance
        </Link>
        <Link
          to="/team-performance"
          className={`rounded-md px-3 py-2 text-sm ${team ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
        >
          Team Performance
        </Link>
      </nav>
    </div>
  );
}
function NumericFields({
  fields,
  draft,
  setDraft,
  disabled = false,
}: {
  fields: readonly (readonly [string, string])[];
  draft: NumericDraft;
  setDraft: (value: NumericDraft) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map(([f, label]) => (
        <label key={f} className="space-y-1 text-sm">
          <span>{label}</span>
          <Input
            aria-label={label}
            type="number"
            min="0"
            step={f.includes("revenue") || f.includes("bookings") ? "0.01" : "1"}
            disabled={disabled}
            value={draft[f] ?? ""}
            onChange={(e) =>
              setDraft({ ...draft, [f]: e.target.value === "" ? "" : Number(e.target.value) })
            }
          />
        </label>
      ))}
    </div>
  );
}
function usePeople(extra: string[] = []) {
  const identity = useCrmIdentity();
  const profiles = useQuery(bdTeamMembersQuery());
  const { owner, setOwner } = useOwnerScope();
  const active = (profiles.data ?? [])
    .filter((m) => m.active && m.access_status === "approved" && m.access_role === "bd_member")
    .map((m) => m.display_name);
  const names = identity.isAdmin
    ? monthlyPeople(
        [],
        [
          ...active,
          ...extra,
          ...((profiles.data ?? []).some((m) => m.display_name === owner) ? [owner] : []),
        ],
      )
    : identity.member
      ? [identity.member.display_name]
      : [];
  return { ...identity, globalOwner: owner, setOwner, names, activeNames: active };
}
function DailyEditor({
  existing,
  date,
  owner,
  isAdmin,
  onDone,
}: {
  existing: PerformanceDaily | undefined;
  date: string;
  owner: string;
  isAdmin: boolean;
  onDone: () => void;
}) {
  const client = useQueryClient();
  const [snapshot] = useState(existing);
  const [draft, setDraft] = useState<NumericDraft>(() =>
    Object.fromEntries(
      [...DAILY_TARGETS, ...DAILY_ACTUALS].map(([f]) => [f, recordedValue(existing, f) ?? ""]),
    ),
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const save = useMutation({
    mutationFn: () => savePerformanceDaily(snapshot, date, owner, draft, notes, isAdmin),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["performance-daily"] });
      client.invalidateQueries({ queryKey: ["poa_entries"] });
      toast.success("Daily performance saved");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="space-y-5"
    >
      <div>
        <h3 className="mb-3 font-medium">Targets {isAdmin ? "" : "· set by your admin"}</h3>
        <NumericFields
          fields={DAILY_TARGETS}
          draft={draft}
          setDraft={setDraft}
          disabled={!isAdmin}
        />
      </div>
      <div>
        <h3 className="mb-3 font-medium">Achievements</h3>
        <NumericFields fields={DAILY_ACTUALS} draft={draft} setDraft={setDraft} />
      </div>
      <label className="block space-y-1 text-sm">
        <span>Remarks / next actions</span>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <p className="text-xs text-muted-foreground">
        Leave automated fields blank to use CRM counts. Enter a number only to override it. A call
        started does not confirm a connection.
      </p>
      <Button type="submit" className="w-full sm:w-auto" disabled={save.isPending}>
        <Save className="size-4" />
        {save.isPending ? "Saving…" : "Save updates"}
      </Button>
    </form>
  );
}
export function DailyPerformanceModule() {
  const [date, setDate] = useState(performanceToday);
  const month = date.slice(0, 7);
  const entries = useQuery(dailyPerformanceQuery(month));
  const automatic = useQuery(automaticPerformanceQuery(month));
  const people = usePeople((entries.data ?? []).map((r) => r.team_member));
  const [editing, setEditing] = useState(false);
  const owner =
    people.globalOwner !== "all" && people.names.includes(people.globalOwner)
      ? people.globalOwner
      : (people.names[0] ?? "");
  const imported = useQuery(latestImportedReportQuery(owner));
  const existing = entries.data?.find(
    (r) => r.date === date && samePerformanceOwner(owner, r.team_member),
  );
  const activity = useQuery(performanceActivityQuery(date, owner));
  const autoDay = automatic.data?.find(
    (r) => r.event_date === date && samePerformanceOwner(owner, r.owner_name),
  );
  const history = resolvedDays(entries.data ?? [], automatic.data ?? []).filter((d) =>
    samePerformanceOwner(owner, d.owner),
  );
  const metrics = [
    { label: "Calls started", field: "calls_made", target: "" },
    { label: "New leads", field: "actual_leads", target: "target_leads" },
    {
      label: "Follow-up calls connected",
      field: "follow_up_calls_connected",
      target: "target_follow_up_calls",
    },
    { label: "Calls connected", field: "calls_connected", target: "target_calls_connected" },
    { label: "Proposals shared", field: "proposals_shared", target: "target_proposals_shared" },
    { label: "Video meetings held", field: "vc_meetings", target: "target_vc_meetings" },
    { label: "Clients onboarded", field: "clients_onboarded", target: "target_clients_onboarded" },
  ];
  return (
    <div className="space-y-5 p-3 sm:p-6">
      <Heading team={false} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="space-y-1 text-sm">
          <span className="block text-muted-foreground">Executive</span>
          <select
            aria-label="Executive"
            className={control}
            value={owner}
            onChange={(e) => people.setOwner(e.target.value)}
          >
            {people.names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Performance date"
            type="date"
            className="w-auto"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
          {imported.data && (
            <Button variant="outline" onClick={() => setDate(imported.data!)}>
              View sheet history
            </Button>
          )}
          <Button
            disabled={!owner || entries.isLoading || Boolean(entries.error)}
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-4" />
            Update performance
          </Button>
        </div>
      </div>
      {(entries.error || people.isLoading) && (
        <p role="status" className="text-sm text-muted-foreground">
          {entries.error
            ? `Could not load performance: ${entries.error.message}`
            : "Loading your performance…"}
        </p>
      )}
      {!entries.isLoading && !entries.error && !existing && (
        <p className="text-sm text-muted-foreground">
          No manual report for this date. Available CRM activity is shown automatically; add only
          missing details or corrections.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map((m) => (
          <Stat
            key={m.field}
            label={m.label}
            actual={resolvedDaily(existing, autoDay?.metrics, m.field)}
            target={recordedValue(existing, m.target)}
          />
        ))}
      </div>
      {existing?.notes && (
        <section className={`${panel} p-4`}>
          <h2 className="font-medium">Remarks / next actions</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm">{existing.notes}</p>
        </section>
      )}
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
          <h2 className="font-medium">CRM activity · reference</h2>
          <Button variant="ghost" size="sm" onClick={() => activity.refetch()}>
            <RefreshCw className="size-4" />
            Refresh
          </Button>
        </div>
        {activity.error ? (
          <p className="p-4 text-sm text-destructive">{activity.error.message}</p>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-3">
            <p className="text-sm">
              Lead records added{" "}
              <strong className="ml-2">
                {activity.isPending ? "…" : (activity.data?.leadsAdded ?? 0)}
              </strong>
            </p>
            <p className="text-sm">
              Calls started{" "}
              <strong className="ml-2">
                {activity.isPending ? "…" : (activity.data?.callsStarted ?? 0)}
              </strong>
            </p>
            <p className="text-sm">
              Meetings completed{" "}
              <strong className="ml-2">
                {activity.isPending
                  ? "…"
                  : (activity.data?.activities.filter(
                      (a) => a.activity_type === "Meeting" && a.status === "Completed",
                    ).length ?? 0)}
              </strong>
            </p>
          </div>
        )}
        <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
          CRM activity is a reference, not an additional achievement total. Confirm call outcomes
          and historical activity in your report.
        </p>
      </section>
      <section className={panel}>
        <h2 className="border-b border-border p-4 font-medium">Daily history · {month}</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                {["Date", "New leads", "Clients called", "Proposals", "Onboarded", "Source"].map(
                  (l) => (
                    <th key={l} className={th}>
                      {l}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {history.map((day) => (
                <tr key={`${day.owner}:${day.date}`}>
                  <td className={td}>
                    <button
                      className="text-primary underline underline-offset-2"
                      onClick={() => setDate(day.date)}
                    >
                      {day.date}
                    </button>
                  </td>
                  {["actual_leads", "clients_called", "proposals_shared", "clients_onboarded"].map(
                    (f) => (
                      <td key={f} className={td}>
                        {number(day.metrics[f] ?? null)}
                      </td>
                    ),
                  )}
                  <td className={td}>
                    {sourceMeta(day.saved).spreadsheet_id
                      ? "Sheet history"
                      : day.saved
                        ? "Saved / automatic"
                        : "CRM automatic"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {owner === people.member?.display_name && <CalendarPerformance date={date} />}
      {automatic.error && (
        <p role="alert" className="text-sm text-destructive">
          Automatic counts could not load: {automatic.error.message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Historical Google Sheet figures are retained as a reference. Blank source cells remain
        unrecorded.
      </p>
      <details className={panel}>
        <summary className="cursor-pointer p-4 text-sm font-medium">
          Previous EOD submissions
        </summary>
        <EodModule />
      </details>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {owner} · {date}
            </DialogTitle>
            <DialogDescription>
              Update achievements and remarks. Targets are managed by admins.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <DailyEditor
              existing={existing}
              date={date}
              owner={owner}
              isAdmin={people.isAdmin}
              onDone={() => setEditing(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
function MonthlyEditor({
  existing,
  month,
  owner,
  isAdmin,
  onDone,
}: {
  existing: MonthlyPerformance | undefined;
  month: string;
  owner: string;
  isAdmin: boolean;
  onDone: () => void;
}) {
  const client = useQueryClient();
  const [snapshot] = useState(existing);
  const [draft, setDraft] = useState<NumericDraft>(() =>
    Object.fromEntries(MONTHLY_FIELDS.map(([f]) => [f, recordedValue(existing, f) ?? ""])),
  );
  const save = useMutation({
    mutationFn: () => savePerformanceMonthly(snapshot, month, owner, draft, isAdmin),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["performance-monthly"] });
      client.invalidateQueries({ queryKey: ["cag_monthly_summary"] });
      toast.success("Monthly performance saved");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <h3 className="font-medium">Targets {isAdmin ? "" : "· set by your admin"}</h3>
      <NumericFields
        fields={MONTHLY_FIELDS.filter(([f]) => f.endsWith("_target"))}
        draft={draft}
        setDraft={setDraft}
        disabled={!isAdmin}
      />
      <h3 className="font-medium">Monthly achievements</h3>
      <NumericFields
        fields={MONTHLY_FIELDS.filter(([f]) => !f.endsWith("_target"))}
        draft={draft}
        setDraft={setDraft}
      />
      <p className="text-xs text-muted-foreground">
        Enter the complete monthly totals, including earlier sheet figures. These replace the
        month's totals; daily figures are not added again. Confirm financial figures with Accounts.
      </p>
      <Button type="submit" disabled={save.isPending}>
        <Save className="size-4" />
        {save.isPending ? "Saving…" : "Save month"}
      </Button>
    </form>
  );
}
function companyKey(name: string, owner: string) {
  return `${owner.trim().toLowerCase() === "nuzhat" ? "nuzhat k" : owner.trim().toLowerCase()}|${name.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
}
type CompanyRow = {
  key: string;
  name: string;
  owner: string;
  service: string;
  industry: string;
  recruiter: string;
  stage: string;
  source: string;
  account?: Account;
  lead?: Lead;
};
export function TeamPerformanceModule() {
  const [month, setMonth] = useState(() => performanceToday().slice(0, 7));
  const [ytd, setYtd] = useState(false);
  const monthly = useQuery(monthlyPerformanceQuery());
  const people = usePeople((monthly.data ?? []).map((r) => r.team_member));
  const [archivedOwner, setArchivedOwner] = useState<{ name: string; scope: string } | null>(null);
  const owner = people.isAdmin
    ? archivedOwner?.scope === people.globalOwner
      ? archivedOwner.name
      : people.globalOwner
    : (people.member?.display_name ?? "");
  const [editOwner, setEditOwner] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(40);
  const leads = useQuery(leadsQuery());
  const accounts = useQuery(accountsQuery());
  const contracts = useQuery(clientContractsQuery());
  const [viewing, setViewing] = useState<Account | null>(null);
  const [editLead, setEditLead] = useState<Lead | null>(null);
  const [editAccount, setEditAccount] = useState<Account | null>(null);
  const contacts = useQuery({ ...contactsQuery(), enabled: Boolean(viewing) });
  const daily = useQuery(dailyPerformanceQuery(month, ytd));
  const automatic = useQuery(automaticPerformanceQuery(month, ytd));
  const bounds = periodRange(month, ytd);
  const rows = (monthly.data ?? []).filter(
    (r) =>
      r.team_member !== "Total CAG" &&
      r.month >= bounds.start &&
      r.month <= bounds.end &&
      samePerformanceOwner(owner, r.team_member),
  );
  const scopedNames = people.names.filter((n) => samePerformanceOwner(owner, n));
  const dailyRows = resolvedDays(daily.data ?? [], automatic.data ?? []).filter((r) =>
    samePerformanceOwner(owner, r.owner),
  );
  const companies = new Map<string, CompanyRow>();
  // Historical rows are context. Matching current records take precedence rather than duplicating companies.
  for (const r of rows)
    for (const c of sourceMeta(r).companies ?? []) {
      const key = companyKey(c.name, r.team_member);
      companies.set(key, {
        key,
        name: c.name,
        owner: r.team_member,
        service: mergeCompanyServices(companies.get(key)?.service, c.service),
        industry: c.industry,
        recruiter: c.recruiter,
        stage: c.stage,
        source: "Sheet history",
      });
    }
  const onboarded = new Map<string, HistoricalCompany>();
  for (const r of rows)
    for (const c of sourceMeta(r).companies ?? [])
      if (c.stage === "Onboarded") onboarded.set(companyKey(c.name, r.team_member), c);
  for (const l of leads.data ?? [])
    if (samePerformanceOwner(owner, l.owner_name)) {
      const key = companyKey(l.company_name, l.owner_name ?? "");
      if (!companies.has(key) || !companies.get(key)?.lead)
        companies.set(key, {
          key,
          name: l.company_name,
          owner: l.owner_name ?? "Unassigned",
          service: mergeCompanyServices(companies.get(key)?.service, l.service_interest),
          industry: l.industry ?? "—",
          recruiter: "—",
          stage: l.status,
          source: "Current lead",
          lead: l,
        });
    }
  for (const a of accounts.data ?? [])
    if (samePerformanceOwner(owner, a.owner_name)) {
      const c = contracts.data?.find((c) => c.account_id === a.id);
      const key = companyKey(a.name, a.owner_name ?? "");
      companies.set(key, {
        key,
        name: a.name,
        owner: a.owner_name ?? "Unassigned",
        service: mergeCompanyServices(companies.get(key)?.service, a.client_type),
        industry: a.industry ?? "—",
        recruiter: c?.recruiter ?? "—",
        stage: c?.activity_status ?? "Client",
        source: onboarded.has(key) ? "Client · sheet history linked" : "Current client",
        account: a,
      });
    }
  const companyRows = [...companies.values()].filter(
    (c) =>
      !search.trim() ||
      [c.name, c.owner, c.service, c.industry, c.recruiter, c.stage].some((s) =>
        s.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  );
  const existing = (monthly.data ?? []).find(
    (r) => r.month === `${month}-01` && r.team_member === editOwner,
  );
  return (
    <div className="space-y-5 p-3 sm:p-6">
      <Heading team />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="space-y-1 text-sm">
          <span className="block text-muted-foreground">Executive</span>
          <select
            aria-label="Executive"
            className={control}
            value={owner}
            onChange={(e) => {
              const value = e.target.value;
              if (value === "all" || people.activeNames.includes(value)) {
                setArchivedOwner(null);
                people.setOwner(value);
              } else {
                people.setOwner("all");
                setArchivedOwner({ name: value, scope: "all" });
              }
              setShown(40);
            }}
          >
            {people.isAdmin && <option value="all">All members</option>}
            {people.names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Performance month"
            type="month"
            value={month}
            className="w-auto"
            onChange={(e) => {
              if (e.target.value) setMonth(e.target.value);
            }}
          />
          <Button variant={ytd ? "outline" : "default"} onClick={() => setYtd(false)}>
            Month
          </Button>
          <Button variant={ytd ? "default" : "outline"} onClick={() => setYtd(true)}>
            Financial year to date
          </Button>
        </div>
      </div>
      {(monthly.error || leads.error || accounts.error || contracts.error || automatic.error) && (
        <p role="alert" className="text-sm text-destructive">
          Some performance data could not load.{" "}
          {monthly.error?.message ??
            leads.error?.message ??
            accounts.error?.message ??
            contracts.error?.message ??
            automatic.error?.message}
        </p>
      )}
      {monthly.isPending ? (
        <p className="text-sm text-muted-foreground">Loading monthly figures…</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat
            label="Clients acquired"
            actual={monthlyClientTotal(rows, dailyRows, owner, bounds.start, bounds.end)}
            target={sumRecorded(rows, "clients_acquired_target")}
          />
          <Stat
            label="Bookings"
            actual={sumRecorded(rows, "bookings_actual")}
            target={sumRecorded(rows, "bookings_target")}
            money
          />
          <Stat
            label="Revenue received"
            actual={sumRecorded(rows, "total_revenue_actual")}
            target={sumRecorded(rows, "recruitment_revenue_target")}
            money
          />
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Saved monthly client figures override automatic counts. Unrecorded months use confirmed CRM
        onboardings. Bookings and revenue remain manual; the same work is never added twice.
      </p>
      <section className={panel}>
        <h2 className="border-b border-border p-4 font-medium">
          Recorded activity · selected period
        </h2>
        {daily.error ? (
          <p className="p-4 text-sm text-destructive">Activity totals could not load.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            {[
              ["New leads", "actual_leads"],
              ["Calls started", "calls_made"],
              ["Calls connected", "calls_connected"],
              ["Proposals shared", "proposals_shared"],
            ].map(([label, field]) => (
              <div key={field}>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-semibold">
                  {daily.isPending ? "…" : number(sumResolved(dailyRows, field!))}
                </p>
              </div>
            ))}
          </div>
        )}
        <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
          CRM counts fill unrecorded achievements. Saved daily figures take priority. Calendar
          meetings count only after Held confirmation.
        </p>
      </section>
      <section className={panel}>
        <h2 className="border-b border-border p-4 font-medium">
          {ytd ? "Financial-year-to-date" : "Monthly"} team overview
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                {["Executive", "Clients acquired", "Bookings", "Revenue received", ""].map(
                  (s, i) => (
                    <th className={th} key={i}>
                      {s}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {scopedNames.map((n) => {
                const mine = rows.filter((r) => r.team_member === n);
                return (
                  <tr key={n}>
                    <td className={td}>{n}</td>
                    <td className={td}>
                      {number(monthlyClientTotal(mine, dailyRows, n, bounds.start, bounds.end))} /{" "}
                      {number(sumRecorded(mine, "clients_acquired_target"))}
                    </td>
                    <td className={td}>{number(sumRecorded(mine, "bookings_actual"), true)}</td>
                    <td className={td}>
                      {number(sumRecorded(mine, "total_revenue_actual"), true)}
                    </td>
                    <td className={td}>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={monthly.isPending || Boolean(monthly.error)}
                        onClick={() => setEditOwner(n)}
                      >
                        Update {month}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <div>
            <h2 className="font-medium">Current pipeline &amp; clients</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Live leads and clients, with historical company references for the selected period.
            </p>
          </div>
          <Input
            className="w-full sm:w-64"
            placeholder="Search companies"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setShown(40);
            }}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                {["Company / owner", "Service / industry", "Stage", "Recruiter", "Source"].map(
                  (s) => (
                    <th className={th} key={s}>
                      {s}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {companyRows.slice(0, shown).map((c) => (
                <tr key={c.key}>
                  <td className={td}>
                    {c.account || c.lead ? (
                      <button
                        className="text-left font-medium text-primary underline underline-offset-2"
                        onClick={() => (c.account ? setViewing(c.account) : setEditLead(c.lead!))}
                      >
                        {c.name}
                      </button>
                    ) : (
                      <span className="font-medium">{c.name}</span>
                    )}
                    <p className="text-xs text-muted-foreground">{c.owner}</p>
                  </td>
                  <td className={td}>
                    {c.service}
                    <p className="text-xs text-muted-foreground">{c.industry}</p>
                  </td>
                  <td className={td}>{c.stage}</td>
                  <td className={td}>{c.recruiter}</td>
                  <td className={td}>
                    {c.source}
                    {!c.account && !c.lead && (
                      <p className="text-xs text-muted-foreground">No exact CRM match</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border p-3 text-xs text-muted-foreground">
          <span>
            {Math.min(shown, companyRows.length)} of {companyRows.length} companies
          </span>
          {shown < companyRows.length && (
            <Button size="sm" variant="outline" onClick={() => setShown((n) => n + 40)}>
              Show more
            </Button>
          )}
        </div>
      </section>
      {people.isAdmin && (
        <details className={panel}>
          <summary className="cursor-pointer p-4 text-sm font-medium">
            Previous team EOD reviews
          </summary>
          <EodReviewModule />
        </details>
      )}
      <Dialog
        open={Boolean(editOwner)}
        onOpenChange={(open) => {
          if (!open) setEditOwner(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editOwner} · {month}
            </DialogTitle>
            <DialogDescription>
              Update the selected month's totals. Earlier history remains available.
            </DialogDescription>
          </DialogHeader>
          {editOwner && (
            <MonthlyEditor
              existing={existing}
              month={month}
              owner={editOwner}
              isAdmin={people.isAdmin}
              onDone={() => setEditOwner(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) setViewing(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Client record</DialogTitle>
            <DialogDescription>Existing client and contract details.</DialogDescription>
          </DialogHeader>
          {viewing && (
            <ClientDetails
              account={accounts.data?.find((a) => a.id === viewing.id) ?? viewing}
              contract={contracts.data?.find((c) => c.account_id === viewing.id)}
              contacts={contacts.data ?? []}
              onEditAccount={() => setEditAccount(viewing)}
            />
          )}
        </DialogContent>
      </Dialog>
      <RecordDialog
        open={Boolean(editLead)}
        onOpenChange={(open) => {
          if (!open) setEditLead(null);
        }}
        table="leads"
        title="Update lead"
        fields={leadFields}
        record={editLead}
        invalidateKeys={["leads", "accounts", "client-contracts"]}
      />
      <RecordDialog
        open={Boolean(editAccount)}
        onOpenChange={(open) => {
          if (!open) setEditAccount(null);
        }}
        table="accounts"
        title="Update client"
        fields={accountFields}
        record={editAccount}
        invalidateKeys={["leads", "accounts", "client-contracts"]}
      />
    </div>
  );
}
