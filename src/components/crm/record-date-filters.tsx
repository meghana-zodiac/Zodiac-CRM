import { useMemo } from "react";
import {
  matchesRecordDay,
  recordDayLabel,
  recordMonthLabel,
  type RecordDateFilter,
} from "@/lib/crm-record-dates";

export function RecordDateFilters({
  label,
  dates,
  value,
  onChange,
}: {
  label: string;
  dates: ReadonlyArray<string | null>;
  value: RecordDateFilter;
  onChange: (value: RecordDateFilter) => void;
}) {
  const recordedDates = useMemo(
    () => [...new Set(dates.filter((date): date is string => date !== null))].sort().reverse(),
    [dates],
  );
  const months = useMemo(
    () => [...new Set(recordedDates.map((date) => date.slice(0, 7)))],
    [recordedDates],
  );
  const visibleDays = recordedDates.filter(
    (day) => day.length === 10 && matchesRecordDay(day, { ...value, day: "all" }),
  );
  const monthOptions =
    value.month !== "all" && !months.includes(value.month) ? [value.month, ...months] : months;
  const dayOptions =
    value.day !== "all" && !visibleDays.includes(value.day)
      ? [value.day, ...visibleDays]
      : visibleDays;
  const selectClass = "min-h-10 rounded-md border border-input bg-surface px-3 text-sm";

  return (
    <div
      className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2"
      role="group"
      aria-label={label}
    >
      <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        Month
        <select
          aria-label={`${label} month`}
          className={selectClass}
          value={value.month}
          onChange={(event) => onChange({ month: event.target.value, day: "all" })}
        >
          <option value="all">All months</option>
          {monthOptions.map((month) => (
            <option key={month} value={month}>
              {recordMonthLabel(month)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        Date
        <select
          aria-label={`${label} date`}
          className={selectClass}
          value={value.day}
          onChange={(event) => onChange({ ...value, day: event.target.value })}
        >
          <option value="all">All dates</option>
          {dayOptions.map((day) => (
            <option key={day} value={day}>
              {recordDayLabel(day)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
