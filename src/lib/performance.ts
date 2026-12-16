import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { matchesCrmOwner } from "./crm-owner";
import { DAILY_FIELDS, type PoaEntry, type CagMonthlySummary } from "./poa";

export type PerformanceDaily = PoaEntry;
export type MonthlyPerformance = CagMonthlySummary;
export type HistoricalCompany = {
  name: string;
  owner: string;
  service: string;
  industry: string;
  recruiter: string;
  stage: string;
  source_row: number;
  month: string | null;
};
export type SourceMeta = {
  spreadsheet_id?: string;
  tab?: string;
  source_row?: number;
  imported_at?: string;
  fields?: string[];
  companies?: HistoricalCompany[];
  baseline?: Record<string, number | null>;
};
export const DAILY_TARGETS = [
  ["target_leads", "New leads"],
  ["target_follow_up_calls", "Follow-up calls"],
  ["target_calls_connected", "Calls connected"],
  ["target_proposals_shared", "Proposals shared"],
  ["target_vc_meetings", "Video meetings"],
  ["target_f2f_meetings", "In-person meetings"],
  ["target_clients_onboarded", "Clients onboarded"],
] as const;
export const DAILY_ACTUALS = [
  ["actual_leads", "New leads"],
  ["follow_up_calls_connected", "Follow-up calls connected"],
  ["clients_called", "Clients called"],
  ["calls_made", "Calls started"],
  ["calls_connected", "Calls connected"],
  ["proposals_shared", "Proposals shared"],
  ["vc_meetings", "Video meetings held"],
  ["f2f_meetings", "In-person meetings held"],
  ["clients_onboarded", "Clients onboarded"],
] as const;
export const MONTHLY_FIELDS = [
  ["clients_acquired_target", "Client acquisition target"],
  ["clients_acquired_actual", "Clients acquired"],
  ["bookings_target", "Bookings target (₹)"],
  ["bookings_actual", "Bookings (₹)"],
  ["clients_billed_actual", "Clients billed"],
  ["recruitment_revenue_target", "Revenue target (₹)"],
  ["recruitment_revenue_actual", "Recruitment revenue received (₹)"],
  ["other_services_revenue_actual", "Other services revenue received (₹)"],
  ["total_revenue_actual", "Total revenue received (₹)"],
] as const;
export const MONTHLY_EDITOR_FIELDS = MONTHLY_FIELDS.filter(
  ([field]) => field !== "bookings_target" && field !== "bookings_actual",
);
export type DailyField = (typeof DAILY_TARGETS)[number][0] | (typeof DAILY_ACTUALS)[number][0];
export type MonthlyField = (typeof MONTHLY_FIELDS)[number][0];
export type NumericDraft = Record<string, number | "">;
export function sourceMeta(row: { source_meta?: Json } | undefined): SourceMeta {
  const m = row?.source_meta;
  if (!m || typeof m !== "object" || Array.isArray(m)) return {};
  const result = { ...m } as SourceMeta;
  if (Array.isArray(m["fields"]))
    result.fields = m["fields"].filter((v): v is string => typeof v === "string");
  else delete result.fields;
  result.companies = Array.isArray(m["companies"])
    ? m["companies"].flatMap((c) => {
        if (!c || typeof c !== "object" || Array.isArray(c) || typeof c["name"] !== "string")
          return [];
        const text = (key: string) => (typeof c[key] === "string" ? (c[key] as string) : "");
        return [
          {
            name: text("name"),
            owner: text("owner"),
            service: text("service"),
            industry: text("industry"),
            recruiter: text("recruiter"),
            stage: text("stage"),
            source_row: typeof c["source_row"] === "number" ? c["source_row"] : 0,
            month: typeof c["month"] === "string" ? c["month"] : null,
          },
        ];
      })
    : [];
  return result;
}
export function recordedValue(
  row: { source_meta?: Json; [key: string]: unknown } | undefined,
  field: string,
): number | null {
  if (!row) return null;
  const fields = sourceMeta(row).fields;
  if (fields && !fields.includes(field)) return null;
  const value = row[field];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
export function performanceToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function indiaDayBounds(date: string) {
  const start = new Date(`${date}T00:00:00+05:30`);
  return { start: start.toISOString(), end: new Date(start.getTime() + 86400000).toISOString() };
}
export function periodRange(month: string, ytd: boolean) {
  const [year, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year!, m!, 0)).toISOString().slice(0, 10);
  return { start: ytd ? `${m! >= 4 ? year : year! - 1}-04-01` : `${month}-01`, end: last };
}
export function sumRecorded(rows: MonthlyPerformance[], field: MonthlyField) {
  const values = rows.map((r) => recordedValue(r, field)).filter((v): v is number => v !== null);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}
export function monthlyPeople(rows: MonthlyPerformance[], names: string[]) {
  return [...new Set([...names, ...rows.map((r) => r.team_member)])]
    .filter((n) => n !== "Total CAG")
    .sort((a, b) => a.localeCompare(b));
}
async function fetchDailyPerformance(start: string, end: string) {
  const rows: PerformanceDaily[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("poa_entries")
      .select("*")
      .gte("date", start)
      .lte("date", end)
      .order("date")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}
export const dailyPerformanceRangeQuery = (start: string, end: string) =>
  queryOptions({
    queryKey: ["performance-daily", "range", start, end],
    queryFn: () => fetchDailyPerformance(start, end),
  });
export const dailyPerformanceQuery = (month: string, ytd = false) => {
  const { start, end } = periodRange(month, ytd);
  return queryOptions({
    queryKey: ["performance-daily", month, ytd],
    queryFn: () => fetchDailyPerformance(start, end),
  });
};
export const latestImportedReportQuery = (owner: string) =>
  queryOptions({
    queryKey: ["performance-imported-history", owner],
    enabled: Boolean(owner),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("poa_entries")
        .select("date")
        .eq("team_member", owner)
        .not("source_meta->>spreadsheet_id", "is", null)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.date ?? null;
    },
  });
export function sumDaily(rows: PerformanceDaily[], field: string) {
  const values = rows.map((r) => recordedValue(r, field)).filter((v): v is number => v !== null);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}
export const monthlyPerformanceQuery = () =>
  queryOptions({
    queryKey: ["performance-monthly"],
    queryFn: async () => {
      const rows: MonthlyPerformance[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("cag_monthly_summary")
          .select("*")
          .order("month")
          .order("id")
          .range(from, from + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) return rows;
      }
    },
  });
export const performanceActivityQuery = (date: string, owner: string) =>
  queryOptions({
    queryKey: ["performance-activity", date, owner],
    enabled: Boolean(owner && owner !== "all"),
    queryFn: async () => {
      const { start, end } = indiaDayBounds(date);
      const [leads, calls, meetings] = await Promise.all([
        supabase
          .from("leads")
          .select("id", { count: "exact", head: true })
          .eq("owner_name", owner)
          .gte("created_at", start)
          .lt("created_at", end),
        supabase
          .from("call_logs")
          .select("id", { count: "exact", head: true })
          .eq("rep_name", owner)
          .gte("created_at", start)
          .lt("created_at", end),
        supabase
          .from("activities")
          .select("*")
          .eq("owner_name", owner)
          .gte("due_date", start)
          .lt("due_date", end)
          .order("due_date")
          .limit(100),
      ]);
      for (const r of [leads, calls, meetings]) if (r.error) throw r.error;
      return {
        leadsAdded: leads.count ?? 0,
        callsStarted: calls.count ?? 0,
        activities: meetings.data ?? [],
      };
    },
  });
function checkedDraft(draft: NumericDraft) {
  for (const [field, value] of Object.entries(draft)) {
    if (value !== "" && (!Number.isFinite(value) || value < 0))
      throw new Error("Enter valid non-negative figures.");
    if (
      !field.includes("revenue") &&
      !field.includes("bookings") &&
      value !== "" &&
      !Number.isInteger(value)
    )
      throw new Error("Activity and client counts must be whole numbers.");
  }
}
export function dailyPayload(
  existing: PerformanceDaily | undefined,
  date: string,
  owner: string,
  draft: NumericDraft,
  notes: string,
  isAdmin: boolean,
) {
  checkedDraft(draft);
  const payload: Record<string, unknown> = {
    date,
    team_member: owner,
    notes: notes.trim() || null,
  };
  const fields = new Set(
    sourceMeta(existing).fields ??
      (existing ? DAILY_FIELDS.filter((f) => existing[f] != null) : []),
  );
  for (const [field] of [...DAILY_TARGETS, ...DAILY_ACTUALS]) {
    if (field.startsWith("target_") && !isAdmin) continue;
    payload[field] =
      draft[field] === "" || draft[field] === undefined
        ? field === "calls_connected"
          ? null
          : 0
        : draft[field];
    if (draft[field] !== "" && draft[field] !== undefined) fields.add(field);
    else fields.delete(field);
  }
  if (!isAdmin && !existing) for (const [field] of DAILY_TARGETS) payload[field] = 0;
  payload["calls_made"] =
    draft["calls_made"] === "" || draft["calls_made"] === undefined
      ? (existing?.calls_made ?? 0)
      : draft["calls_made"];
  payload["proposals_sent"] = payload["proposals_shared"] ?? existing?.proposals_shared ?? 0;
  payload["source_meta"] = { ...sourceMeta(existing), fields: [...fields] };
  return payload;
}
export async function savePerformanceDaily(
  existing: PerformanceDaily | undefined,
  date: string,
  owner: string,
  draft: NumericDraft,
  notes: string,
  isAdmin: boolean,
) {
  const values = dailyPayload(
    existing,
    date,
    owner,
    draft,
    notes,
    isAdmin,
  ) as Tables<"poa_entries">;
  const request = existing
    ? supabase
        .from("poa_entries")
        .update(values)
        .eq("id", existing.id)
        .eq("updated_at", existing.updated_at)
    : supabase.from("poa_entries").insert(values);
  const { data, error } = await request.select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This report changed. Reload it before saving your update.");
}
export async function savePerformanceMonthly(
  existing: MonthlyPerformance | undefined,
  month: string,
  owner: string,
  draft: NumericDraft,
  isAdmin: boolean,
) {
  checkedDraft(draft);
  const fields = new Set(
    sourceMeta(existing).fields ?? (existing ? MONTHLY_FIELDS.map(([f]) => f) : []),
  );
  const values: Record<string, unknown> = {
    month: `${month}-01`,
    team_member: owner,
    updated_at: new Date().toISOString(),
  };
  for (const [field] of MONTHLY_EDITOR_FIELDS) {
    if (field.endsWith("_target") && !isAdmin) continue;
    values[field] = draft[field] === "" || draft[field] === undefined ? 0 : draft[field];
    if (draft[field] !== "" && draft[field] !== undefined) fields.add(field);
    else fields.delete(field);
  }
  values["source_meta"] = { ...sourceMeta(existing), fields: [...fields] };
  const row = values as Tables<"cag_monthly_summary">;
  const request = existing
    ? supabase
        .from("cag_monthly_summary")
        .update(row)
        .eq("id", existing.id)
        .eq("updated_at", existing.updated_at)
    : supabase.from("cag_monthly_summary").insert(row);
  const { data, error } = await request.select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This month changed. Reload it before saving your update.");
}
export function samePerformanceOwner(owner: string, label: string | null) {
  return matchesCrmOwner(owner, label);
}

export function mergeCompanyServices(...values: (string | null | undefined)[]) {
  const seen = new Map<string, string>();
  for (const value of values)
    for (const service of (value ?? "").split(" · ")) {
      const name = service.trim();
      if (name && name !== "—") seen.set(name.toLowerCase(), name);
    }
  return [...seen.values()].join(" · ") || "—";
}
