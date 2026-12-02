import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Activity } from "./crm";
import {
  performanceToday,
  indiaDayBounds,
  periodRange,
  recordedValue,
  samePerformanceOwner,
  type MonthlyPerformance,
} from "./performance";
import { sumResolved, type ResolvedDay } from "./performance-auto";
import { validPerformanceDate } from "./performance-period";
export type ReportPeriodMode =
  "this_month" | "today" | "30" | "90" | "month" | "year" | "financial_year" | "custom" | "all";
export const REPORT_METRICS = [
  ["leads", "New leads"],
  ["calls", "Calls started"],
  ["connected", "Calls connected"],
  ["proposals", "Proposals shared"],
  ["meetings", "Meetings held"],
  ["clients", "Clients onboarded"],
] as const;
export type ReportMetric = (typeof REPORT_METRICS)[number][0];
export type ReportTotals = Record<ReportMetric, number | null>;
const add = (values: (number | null)[]) => {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};
function shift(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function reportPeriod(
  mode: ReportPeriodMode,
  today: string,
  month: string,
  from: string,
  to: string,
  earliest: string,
) {
  if (mode === "custom")
    return {
      start: from,
      end: to,
      error:
        !validPerformanceDate(from) || !validPerformanceDate(to)
          ? "Choose both From and To dates."
          : from > to
            ? "From date must be on or before To date."
            : "",
    };
  if (mode === "month")
    return validPerformanceDate(`${month}-01`)
      ? { ...periodRange(month, false), error: "" }
      : { start: "", end: "", error: "Choose a valid month." };
  if (mode === "this_month") return { ...periodRange(today.slice(0, 7), false), error: "" };
  if (mode === "today") return { start: today, end: today, error: "" };
  if (mode === "financial_year") return { ...periodRange(today.slice(0, 7), true), error: "" };
  if (mode === "year") return { start: `${today.slice(0, 4)}-01-01`, end: today, error: "" };
  if (mode === "all") return { start: earliest < today ? earliest : today, end: today, error: "" };
  return { start: shift(today, 1 - Number(mode)), end: today, error: "" };
}
export function reportMonths(start: string, end: string) {
  if (!validPerformanceDate(start) || !validPerformanceDate(end) || start > end) return [];
  const periods: { start: string; end: string; month: string; full: boolean }[] = [];
  for (let cursor = start; cursor <= end;) {
    const month = cursor.slice(0, 7),
      bounds = periodRange(month, false),
      last = bounds.end < end ? bounds.end : end;
    periods.push({
      start: cursor,
      end: last,
      month,
      full: cursor === bounds.start && last === bounds.end,
    });
    cursor = shift(last, 1);
  }
  return periods;
}
export function reportTotals(
  days: ResolvedDay[],
  monthly: MonthlyPerformance[],
  names: string[],
  start: string,
  end: string,
): ReportTotals {
  const scoped = days.filter(
    (d) => d.date >= start && d.date <= end && names.some((n) => samePerformanceOwner(n, d.owner)),
  );
  const clients: (number | null)[] = [];
  for (const period of reportMonths(start, end))
    for (const name of names) {
      const saved = [...monthly]
        .filter(
          (r) => r.month.startsWith(period.month) && samePerformanceOwner(name, r.team_member),
        )
        .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""))[0];
      const manual = period.full ? recordedValue(saved, "clients_acquired_actual") : null;
      clients.push(
        manual ??
          sumResolved(
            scoped.filter(
              (d) =>
                samePerformanceOwner(name, d.owner) &&
                d.date >= period.start &&
                d.date <= period.end,
            ),
            "clients_onboarded",
          ),
      );
    }
  return {
    leads: sumResolved(scoped, "actual_leads"),
    calls: sumResolved(scoped, "calls_made"),
    connected: sumResolved(scoped, "calls_connected"),
    proposals: sumResolved(scoped, "proposals_shared"),
    meetings: add([sumResolved(scoped, "vc_meetings"), sumResolved(scoped, "f2f_meetings")]),
    clients: add(clients),
  };
}
export function reportTrend(
  days: ResolvedDay[],
  monthly: MonthlyPerformance[],
  names: string[],
  start: string,
  end: string,
) {
  const periods = reportMonths(start, end);
  return periods.map((p) => ({
    date: p.start,
    start: p.start,
    end: p.end,
    ...reportTotals(days, monthly, names, p.start, p.end),
  }));
}
export function taskReport(
  activities: Pick<Activity, "activity_type" | "owner_name" | "due_date" | "status">[],
  names: string[],
  start: string,
  end: string,
  now = Date.now(),
) {
  const rows = activities.filter(
    (a) =>
      a.activity_type === "Task" &&
      a.due_date &&
      names.some((n) => samePerformanceOwner(n, a.owner_name)) &&
      performanceToday(new Date(a.due_date)) >= start &&
      performanceToday(new Date(a.due_date)) <= end,
  );
  return {
    overdue: rows.filter((a) => a.status !== "Completed" && new Date(a.due_date!).getTime() < now)
      .length,
    upcoming: rows.filter((a) => a.status !== "Completed" && new Date(a.due_date!).getTime() >= now)
      .length,
    completed: rows.filter((a) => a.status === "Completed").length,
  };
}
/** Only fetch the earliest visible dates; don't load whole lead/client directories for reports. */
export const reportHistoryStartQuery = () =>
  queryOptions({
    queryKey: ["reports-history-start"],
    staleTime: 300000,
    queryFn: async () => {
      const sources = [
        ["poa_entries", "date"],
        ["cag_monthly_summary", "month"],
        ["leads", "created_at"],
        ["accounts", "onboarded_on"],
        ["call_logs", "created_at"],
        ["activities", "meeting_held_on"],
        ["activities", "due_date"],
      ] as const;
      const dates = await Promise.all(
        sources.map(async ([table, column]) => {
          const { data, error } = await supabase
            .from(table)
            .select(column)
            .not(column, "is", null)
            .order(column)
            .limit(1);
          if (error) throw error;
          const value = (data?.[0] as unknown as Record<string, unknown> | undefined)?.[column];
          return typeof value === "string"
            ? validPerformanceDate(value)
              ? value
              : performanceToday(new Date(value))
            : performanceToday();
        }),
      );
      return dates.sort()[0] ?? performanceToday();
    },
  });
// Fetch every task due in the chosen range, without the general activity feed's row cap.
export const reportTasksQuery = (start: string, end: string) =>
  queryOptions({
    queryKey: ["activities", "reports", start, end],
    queryFn: async () => {
      const rows: Pick<Activity, "activity_type" | "owner_name" | "due_date" | "status">[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("activities")
          .select("id,activity_type,owner_name,due_date,status")
          .eq("activity_type", "Task")
          .gte("due_date", indiaDayBounds(start).start)
          .lt("due_date", indiaDayBounds(end).end)
          .order("due_date")
          .order("id")
          .range(from, from + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) return rows;
      }
    },
  });
export function reportCsv(rows: Record<string, string | number | null>[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]!);
  // Neutralize formula-like text while leaving actual numeric cells numeric.
  const escape = (value: string | number | null) =>
    `"${String(typeof value === "string" && /^[\s]*[=+\-@\t\r]/.test(value) ? `'${value}` : (value ?? "")).replaceAll('"', '""')}"`;
  return (
    "\uFEFF" +
    [
      headers.map(escape).join(","),
      ...rows.map((row) => headers.map((h) => escape(row[h] ?? null)).join(",")),
    ].join("\r\n")
  );
}
