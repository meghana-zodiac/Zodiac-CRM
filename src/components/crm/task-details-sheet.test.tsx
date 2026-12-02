import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskDetailsBody } from "./task-details-sheet";
import type { Activity } from "@/lib/crm";
const task = (changes: Partial<Activity> = {}) =>
  ({
    id: "task-id",
    title: "Follow up",
    activity_type: "Task",
    status: "Pending",
    due_date: null,
    owner_name: "Edward D",
    priority: "High",
    related_to_type: "Corporate Lead",
    related_to_id: "private-record-id",
    notes: "Discuss proposal",
    service_details: { contact_phone: "9876543210", contact_email: "hr@example.com" },
    created_at: "2026-12-01T04:30:00Z",
    updated_at: "2026-12-01T04:30:00Z",
    ...changes,
  }) as Activity;
describe("Focused task details", () => {
  it("shows the everyday task fields and named company without unrelated empty fields", () => {
    const record = task();
    const before = JSON.stringify(record);
    const html = renderToStaticMarkup(
      <TaskDetailsBody task={record} linkedLabel="Example Ltd · HR Person" />,
    );
    for (const value of [
      "Status",
      "Pending",
      "Due date",
      "No date set",
      "Owner",
      "Edward D",
      "High",
      "Example Ltd · HR Person",
      "9876543210",
      "hr@example.com",
      "Discuss proposal",
    ])
      expect(html).toContain(value);
    for (const value of [
      "Meeting type",
      "BGV check types",
      "Intervention scope",
      "Target percentile",
      "Other phone",
      "Other email",
      "private-record-id",
    ])
      expect(html).not.toContain(value);
    expect(html).toContain("<details");
    expect(html).not.toContain("<details open");
    expect(JSON.stringify(record)).toBe(before);
  });
  it("retains populated legacy service details below More details, including zero", () => {
    const html = renderToStaticMarkup(
      <TaskDetailsBody
        task={task({
          service_line: "Background Verification",
          service_details: { bgv_monthly_volume: 0, od_scope: "Existing scope" },
        })}
        linkedLabel="Example"
      />,
    );
    const [main, extra] = html.split("<details");
    expect(main).not.toContain("Existing scope");
    expect(extra).toContain("Existing scope");
    expect(extra).toContain("Monthly candidate volume");
    expect(extra).toContain(">0<");
  });
});
