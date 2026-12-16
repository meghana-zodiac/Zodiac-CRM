type SheetCell = string | number | boolean | null;
type SheetRange = { values?: SheetCell[][] };

const priorities = new Set(["converted", "high", "medium"]);
const monthNames = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

function closingMonth(value: SheetCell | undefined) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000);
    const year = date.getUTCFullYear();
    return year >= 2000 && year <= 9999 ? date.toISOString().slice(0, 7) : null;
  }
  if (typeof value !== "string") return null;
  const match = /^([a-z]{3})[a-z]*[-\s]+(\d{4})$/i.exec(value.trim());
  if (!match) return null;
  const month = monthNames.indexOf(match[1]!.toLowerCase()) + 1;
  const year = Number(match[2]);
  return month && year >= 2000 ? `${year}-${String(month).padStart(2, "0")}` : null;
}

export function sumMasterSheetBookings(ranges: SheetRange[]) {
  const [rates, prioritiesAndStatuses, months] = ranges.map((range) => range.values ?? []);
  if (
    rates?.[0]?.[0] !== "Client Bill Rate" ||
    prioritiesAndStatuses?.[0]?.[0] !== "Priority" ||
    prioritiesAndStatuses?.[0]?.[1] !== "Status" ||
    months?.[0]?.[0] !== "Closing Month"
  ) {
    throw new Error("The Master Sheet booking columns could not be verified.");
  }

  const totals: Record<string, number> = {};
  for (let i = 1; i < prioritiesAndStatuses.length; i++) {
    const priority = prioritiesAndStatuses[i]?.[0];
    if (typeof priority !== "string" || !priorities.has(priority.trim().toLowerCase())) continue;

    const amount = rates[i]?.[0];
    const month = closingMonth(months[i]?.[0]);
    // Google Sheets SUM ignores text cells. Keep every qualifying numeric row, including repeated job codes.
    if (month && typeof amount === "number" && Number.isFinite(amount)) {
      totals[month] = (totals[month] ?? 0) + amount;
    }
  }
  return totals;
}
