export const CALL_STATUSES = [
  "Interested",
  "Not Interested",
  "Follow-up Required",
  "Call Back",
  "No Response",
  "Busy",
  "Wrong Number",
] as const;
export type CallStatus = (typeof CALL_STATUSES)[number];
export const CALL_STATUS_STYLE: Record<CallStatus, { pill: string; dot: string; row: string }> = {
  Interested: {
    pill: "border-emerald-300 bg-emerald-100 text-emerald-800",
    dot: "bg-emerald-500",
    row: "bg-emerald-50/80 hover:bg-emerald-100/70",
  },
  "Not Interested": {
    pill: "border-rose-300 bg-rose-100 text-rose-800",
    dot: "bg-rose-500",
    row: "bg-rose-50/80 hover:bg-rose-100/70",
  },
  "Follow-up Required": {
    pill: "border-amber-300 bg-amber-100 text-amber-800",
    dot: "bg-amber-500",
    row: "bg-amber-50/80 hover:bg-amber-100/70",
  },
  "Call Back": {
    pill: "border-orange-300 bg-orange-100 text-orange-800",
    dot: "bg-orange-500",
    row: "bg-orange-50/80 hover:bg-orange-100/70",
  },
  "No Response": {
    pill: "border-slate-300 bg-slate-100 text-slate-700",
    dot: "bg-slate-500",
    row: "bg-slate-50/90 hover:bg-slate-100/80",
  },
  Busy: {
    pill: "border-violet-300 bg-violet-100 text-violet-800",
    dot: "bg-violet-500",
    row: "bg-violet-50/80 hover:bg-violet-100/70",
  },
  "Wrong Number": {
    pill: "border-red-300 bg-red-100 text-red-800",
    dot: "bg-red-600",
    row: "bg-red-50/80 hover:bg-red-100/70",
  },
};
export function isCallStatus(value: string | null | undefined): value is CallStatus {
  return CALL_STATUSES.includes(value as CallStatus);
}
