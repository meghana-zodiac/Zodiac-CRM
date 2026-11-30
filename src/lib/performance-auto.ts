import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  recordedValue,
  periodRange,
  samePerformanceOwner,
  type PerformanceDaily,
  type MonthlyPerformance,
} from "./performance";
export type AutoPerformance = {
  owner_name: string;
  event_date: string;
  metrics: Record<string, number>;
};
export const automaticPerformanceQuery = (month: string, ytd = false) =>
  queryOptions({
    queryKey: ["performance-auto", month, ytd],
    refetchInterval: 30000,
    queryFn: async () => {
      const { start, end } = periodRange(month, ytd);
      const { data, error } = await supabase.rpc("performance_auto_counts", {
        p_start: start,
        p_end: end,
      });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        ...r,
        metrics: r.metrics as Record<string, number>,
      })) as AutoPerformance[];
    },
  });
export function resolvedDaily(
  row: PerformanceDaily | undefined,
  automatic: Record<string, number> | undefined,
  field: string,
) {
  return recordedValue(row, field) ?? automatic?.[field] ?? null;
}
export type ResolvedDay = {
  date: string;
  owner: string;
  metrics: Record<string, number | null>;
  saved?: PerformanceDaily;
};
export function resolvedDays(
  saved: PerformanceDaily[],
  automatic: AutoPerformance[],
): ResolvedDay[] {
  const map = new Map<string, ResolvedDay>();
  for (const a of automatic)
    map.set(`${a.owner_name}|${a.event_date}`, {
      owner: a.owner_name,
      date: a.event_date,
      metrics: { ...a.metrics },
    });
  for (const row of saved) {
    const key = `${row.team_member}|${row.date}`;
    const base = map.get(key) ?? { owner: row.team_member, date: row.date, metrics: {} };
    const metrics = { ...base.metrics };
    for (const field of [
      "actual_leads",
      "clients_called",
      "calls_made",
      "calls_connected",
      "follow_up_calls_connected",
      "proposals_shared",
      "vc_meetings",
      "f2f_meetings",
      "clients_onboarded",
    ]) {
      const v = recordedValue(row, field);
      if (v !== null) metrics[field] = v;
    }
    map.set(key, { ...base, metrics, saved: row });
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
export function sumResolved(rows: ResolvedDay[], field: string) {
  const values = rows
    .map((r) => r.metrics[field])
    .filter((v): v is number => typeof v === "number");
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}
export function monthlyClientTotal(
  rows: MonthlyPerformance[],
  days: ResolvedDay[],
  owner: string,
  start: string,
  end: string,
) {
  const months = new Set<string>([
    ...rows.map((r) => r.month.slice(0, 7)),
    ...days.map((d) => d.date.slice(0, 7)),
  ]);
  const totals: number[] = [];
  for (const month of months) {
    if (`${month}-01` > end || `${month}-31` < start) continue;
    const mine = rows.filter(
      (r) => r.month.startsWith(month) && samePerformanceOwner(owner, r.team_member),
    );
    const names = new Set([
      ...mine.map((r) => r.team_member),
      ...days
        .filter((d) => d.date.startsWith(month) && samePerformanceOwner(owner, d.owner))
        .map((d) => d.owner),
    ]);
    for (const name of names) {
      const saved = mine.find((r) => r.team_member === name);
      const manual = recordedValue(saved, "clients_acquired_actual");
      if (manual !== null) {
        totals.push(manual);
        continue;
      }
      const value = sumResolved(
        days.filter((d) => d.owner === name && d.date.startsWith(month)),
        "clients_onboarded",
      );
      if (value !== null) totals.push(value);
    }
  }
  return totals.length ? totals.reduce((a, b) => a + b, 0) : null;
}
