export const CLIENT_ACTIVITY_STATUSES = ["Active", "Non-active", "On hold"] as const;
export type ClientActivityStatusValue = (typeof CLIENT_ACTIVITY_STATUSES)[number];
export const CLIENT_ACTIVITY_STATUS_STYLE: Record<ClientActivityStatusValue, string> = {
  Active: "border-emerald-200 bg-emerald-100 text-emerald-800",
  "Non-active": "border-red-200 bg-red-100 text-red-800",
  "On hold": "border-yellow-300 bg-yellow-100 text-yellow-900",
};
export function isClientActivityStatus(value: string): value is ClientActivityStatusValue {
  return CLIENT_ACTIVITY_STATUSES.some((status) => status === value);
}
