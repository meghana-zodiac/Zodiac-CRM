import { useCrmDisplayName } from "@/components/crm/crm-display-name";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateTime, type Activity } from "@/lib/crm";
import { hasTaskValue, taskStoredValue, taskLinkedRecordQuery } from "@/lib/task-details";
import { activityFields } from "./field-defs";

const primary = new Set([
  "title",
  "activity_type",
  "status",
  "due_date",
  "priority",
  "reminder_at",
  "owner_name",
  "related_to_type",
  "related_to_id",
  "notes",
  "service_details.contact_phone",
  "service_details.contact_phone_2",
  "service_details.contact_landline",
  "service_details.contact_email",
  "service_details.contact_email_2",
]);
function text(value: unknown) {
  if (!hasTaskValue(value)) return "—";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
export function TaskDetailsBody({ task, linkedLabel }: { task: Activity; linkedLabel: string }) {
  const displayName = useCrmDisplayName();
  const fields = [
    ["Status", task.status],
    ["Due date", task.due_date ? formatDateTime(task.due_date) : "No date set"],
    ["Owner", displayName(task.owner_name ?? "—")],
    ["Priority", task.priority],
    ...(task.reminder_at ? [["Reminder", formatDateTime(task.reminder_at)]] : []),
    ...(task.related_to_id ? [["Company / contact", linkedLabel]] : []),
    ...[
      ["Phone", "contact_phone"],
      ["Other phone", "contact_phone_2"],
      ["Telephone", "contact_landline"],
      ["Email", "contact_email"],
      ["Other email", "contact_email_2"],
    ].flatMap(([label, name]) => {
      const value = taskStoredValue(task, `service_details.${name}`);
      return hasTaskValue(value) ? [[label!, value]] : [];
    }),
    ["Notes", task.notes],
  ];
  const extra = activityFields("Task").filter(
    (f) =>
      !primary.has(f.name) && f.type !== "hidden" && hasTaskValue(taskStoredValue(task, f.name)),
  );
  return (
    <>
      <dl className="mt-5 grid gap-3 sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div
            key={String(label)}
            className={`rounded-lg bg-muted/50 p-3 ${label === "Notes" || label === "Company / contact" ? "sm:col-span-2" : ""}`}
          >
            <dt className="text-xs font-medium text-muted-foreground">{String(label)}</dt>
            <dd className="mt-1 whitespace-pre-wrap break-words text-sm">{text(value)}</dd>
          </div>
        ))}
      </dl>
      <details className="mt-4 rounded-lg border border-border">
        <summary className="cursor-pointer p-3 text-sm font-medium">More details</summary>
        <dl className="grid gap-3 px-3 pb-3 sm:grid-cols-2">
          {extra.map((f) => {
            const value = taskStoredValue(task, f.name);
            return (
              <div key={f.name} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-sm">
                  {f.options?.find((o) => o.value === String(value))?.label ?? text(value)}
                </dd>
              </div>
            );
          })}
          {[
            ["Created", task.created_at],
            ["Last updated", task.updated_at],
          ]
            .filter(([, value]) => hasTaskValue(value))
            .map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-sm">{formatDateTime(value)}</dd>
              </div>
            ))}
        </dl>
      </details>
    </>
  );
}
export function TaskDetailsSheet({
  record,
  relatedRecords,
  onClose,
  onEdit,
}: {
  record: Activity | null;
  relatedRecords: { value: string; label: string }[];
  onClose: () => void;
  onEdit: (task: Activity) => void;
}) {
  const linked = useQuery(taskLinkedRecordQuery(record));
  const fallback = relatedRecords.find((r) => r.value === record?.related_to_id)?.label;
  const label =
    linked.data ??
    fallback ??
    (linked.isPending
      ? "Loading linked record…"
      : linked.error
        ? "Linked record could not load"
        : "Linked record unavailable");
  return (
    <Sheet
      open={Boolean(record)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        {record && (
          <>
            <SheetHeader className="pr-8">
              <SheetTitle>{record.title}</SheetTitle>
              <SheetDescription>Task details and follow-up information.</SheetDescription>
            </SheetHeader>
            <TaskDetailsBody task={record} linkedLabel={label} />
            {linked.error && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                The linked company/contact could not load.{" "}
                <button className="underline" onClick={() => void linked.refetch()}>
                  Retry
                </button>
              </p>
            )}
            <Button className="mt-5 w-full" onClick={() => onEdit(record)}>
              <Pencil className="size-4" /> Edit Task
            </Button>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
