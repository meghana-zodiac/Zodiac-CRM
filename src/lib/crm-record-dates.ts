export type RecordDateFilter = { month: string; day: string };

export const ALL_RECORD_DATES: RecordDateFilter = { month: "all", day: "all" };

const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const monthLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

export function recordDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return date.toISOString().slice(0, 10) === value ? value : null;
  }
  const parts = indiaDate.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function matchesRecordDay(day: string | null, filter: RecordDateFilter) {
  return (
    (filter.month === "all" || day?.slice(0, 7) === filter.month) &&
    (filter.day === "all" || day === filter.day)
  );
}

export function recordDayLabel(day: string | null) {
  return day ? dateLabel.format(new Date(day)) : "Not recorded";
}

export function recordMonthLabel(month: string) {
  return monthLabel.format(new Date(`${month}-01`));
}

export function clientOnboardingLabel(value: string | null, reviewedMonth?: string) {
  const day = recordDay(value);
  if (day) return `Converted on: ${recordDayLabel(day)}`;
  return reviewedMonth
    ? `Onboarded in: ${recordMonthLabel(reviewedMonth)}`
    : "Converted on: Not recorded";
}
