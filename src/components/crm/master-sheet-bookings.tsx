import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { loadMasterSheetBookings } from "@/lib/master-sheet-bookings.functions";
import { periodRange } from "@/lib/performance";

const refreshInterval = 5 * 60 * 1000;
const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const localTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export function MasterSheetBookings({
  userId,
  month,
  ytd = false,
}: {
  userId: string;
  month: string;
  ytd?: boolean;
}) {
  const load = useServerFn(loadMasterSheetBookings);
  const bookings = useQuery({
    queryKey: ["master-sheet-bookings", userId],
    queryFn: () => load(),
    refetchInterval: refreshInterval,
    refetchIntervalInBackground: true,
    refetchOnMount: "always",
    retry: false,
  });

  const { start, end } = periodRange(month, ytd);
  const total = bookings.data
    ? Object.entries(bookings.data.totals).reduce((sum, [period, amount]) => {
        const first = `${period}-01`;
        return first >= start && first <= end ? sum + amount : sum;
      }, 0)
    : null;

  return (
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <p className="text-sm text-muted-foreground">Bookings (₹)</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">
        {total === null ? "—" : rupees.format(total)}
      </p>
      <p aria-live="polite" className="mt-2 text-xs text-muted-foreground">
        {bookings.data
          ? `${bookings.isError ? "Refresh failed · " : ""}Last synced ${localTime.format(new Date(bookings.data.syncedAt))}`
          : bookings.isPending
            ? "Loading from the Master Sheet…"
            : bookings.isError
              ? "Could not load bookings from the Master Sheet."
              : "Master Sheet connection is pending."}
      </p>
    </div>
  );
}
