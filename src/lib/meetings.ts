import type { Activity, ActivityRelatedRecord } from "./crm";
import { activityFields } from "@/components/crm/field-defs";

export function meetingFields(
  records: ActivityRelatedRecord[],
  isAdmin: boolean,
  calendar: boolean,
) {
  const primary = ["title", "due_date", "meeting_mode", "related_to_id"];
  return activityFields("Meeting", records)
    .filter(
      (f) =>
        !["activity_type", "status", "related_to_type"].includes(f.name) &&
        (isAdmin || f.name !== "owner_name") &&
        (!calendar || !["due_date", "title", "related_to_id"].includes(f.name)),
    )
    .map((f) => {
      const field = { ...f };
      if (field.name === "meeting_mode") {
        delete field.dependsOn;
        delete field.showWhen;
      }
      return {
        ...field,
        label: f.name === "related_to_id" ? "Company / contact" : f.label,
        required: ["title", "due_date", "meeting_mode"].includes(f.name) || Boolean(f.required),
        moreDetails: !primary.includes(f.name),
      };
    });
}
export function prepareMeetingPayload(
  payload: Record<string, unknown>,
  records: ActivityRelatedRecord[],
  existing?: Activity | null,
) {
  const next = { ...payload };
  if ("related_to_id" in next) {
    const linked = records.find((r) => r.value === next["related_to_id"]);
    const kind = linked?.label.match(/^\[([^\]]+)\]/)?.[1];
    const types: Record<string, string> = {
      Lead: "Corporate Lead",
      Client: "Client",
      Contact: "Client Contact",
    };
    if (!next["related_to_id"]) next["related_to_type"] = null;
    else if (kind && types[kind]) next["related_to_type"] = types[kind];
    else if (next["related_to_id"] !== existing?.related_to_id)
      throw new Error("Choose a linked company or contact.");
  }
  if (existing && next["service_details"])
    next["service_details"] = {
      ...((existing.service_details as object) ?? {}),
      ...(next["service_details"] as object),
    };
  if (
    existing &&
    !existing.calendar_event_id &&
    next["due_date"] &&
    new Date(String(next["due_date"])).getTime() !== new Date(existing.due_date ?? "").getTime()
  ) {
    next["status"] = "Pending";
    next["meeting_outcome"] = "Scheduled";
    next["meeting_held_on"] = null;
    next["completed_at"] = null;
  }
  return next;
}
export function meetingOutcome(a: Activity) {
  return a.meeting_outcome ?? (a.status === "Completed" ? "Held" : "Scheduled");
}
export function meetingCanBeHeld(a: Activity, now = Date.now()) {
  const details =
    a.service_details && typeof a.service_details === "object" && !Array.isArray(a.service_details)
      ? a.service_details
      : {};
  const ends = a.calendar_event_id
    ? String(details["ends_at"] ?? a.due_date ?? "")
    : (a.due_date ?? "");
  return (
    details["calendar_status"] !== "cancelled" && Boolean(ends) && new Date(ends).getTime() <= now
  );
}
