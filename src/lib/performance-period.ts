import {
  periodRange,
  recordedValue,
  samePerformanceOwner,
  type PerformanceDaily,
} from "./performance";
import {
  resolvedDays,
  sumResolved,
  type AutoPerformance,
  type ResolvedDay,
} from "./performance-auto";

export type DailyPeriodMode = "today" | "date" | "this_month" | "month" | "custom";
export function validPerformanceDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
  );
}
export function dailyPeriod(
  mode: DailyPeriodMode,
  today: string,
  date: string,
  month: string,
  from: string,
  to: string,
) {
  if (mode === "today") return { start: today, end: today, error: "" };
  if (mode === "date")
    return {
      start: date,
      end: date,
      error: validPerformanceDate(date) ? "" : "Choose a valid date.",
    };
  if (mode === "month" || mode === "this_month") {
    const selected = mode === "this_month" ? today.slice(0, 7) : month;
    if (!validPerformanceDate(`${selected}-01`))
      return { start: "", end: "", error: "Choose a valid month." };
    return { ...periodRange(selected, false), error: "" };
  }
  const error =
    !validPerformanceDate(from) || !validPerformanceDate(to)
      ? "Choose both From and To dates."
      : from > to
        ? "From date must be on or before To date."
        : "";
  return { start: from, end: to, error };
}

// Normalize historical owner aliases before reconciling saved and automatic values.
// A recorded value replaces the automatic value for the same person/day; it is never added twice.
export function scopedPerformanceDays(
  saved: PerformanceDaily[],
  automatic: AutoPerformance[],
  names: string[],
) {
  const canonical = (name: string) => names.find((n) => samePerformanceOwner(n, name));
  const rows = new Map<string, PerformanceDaily>();
  for (const row of [...saved].sort((a, b) =>
    (a.updated_at ?? "").localeCompare(b.updated_at ?? ""),
  )) {
    const owner = canonical(row.team_member);
    if (owner) rows.set(`${owner}|${row.date}`, { ...row, team_member: owner });
  }
  const auto = automatic.flatMap((row) => {
    const owner = canonical(row.owner_name);
    return owner ? [{ ...row, owner_name: owner }] : [];
  });
  return resolvedDays([...rows.values()], auto);
}
export function performanceMetric(days: ResolvedDay[], field: string, targetField: string) {
  const targets = days
    .map((day) => recordedValue(day.saved, targetField))
    .filter((v): v is number => v !== null);
  const sources = new Set<string>();
  for (const day of days) {
    if (recordedValue(day.saved, field) !== null) {
      sources.add(
        day.saved?.source_meta &&
          typeof day.saved.source_meta === "object" &&
          "spreadsheet_id" in day.saved.source_meta
          ? "Sheet history"
          : "Manually entered",
      );
    } else if (day.metrics[field] !== null && day.metrics[field] !== undefined)
      sources.add("CRM automatic");
  }
  return {
    actual: sumResolved(days, field),
    target: targets.length ? targets.reduce((a, b) => a + b, 0) : null,
    targetCount: targets.length,
    source: sources.size > 1 ? "Mixed sources" : ([...sources][0] ?? "Not recorded"),
  };
}
