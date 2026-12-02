import { describe, it, expect, vi } from "vitest";
const upsert = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: vi.fn(() => ({ upsert })) },
}));
import { clientUpdateRows, saveClientUpdate, type ClientUpdateInput } from "./client-updates";
const input: ClientUpdateInput = {
  id: "update-id",
  followUpId: "task-id",
  createdAt: "2026-12-02T05:00:00Z",
  accountId: "client-id",
  owner: "Edward D",
  outcome: " Discussed vacancies ",
  notes: " Waiting for JD ",
  followUpAt: "",
  nextAction: "",
};
describe("client updates", () => {
  it("records a company update without inventing a call, meeting or onboarding", () => {
    const rows = clientUpdateRows(input);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "Discussed vacancies",
      notes: "Waiting for JD",
      activity_type: "Task",
      status: "Completed",
      related_to_type: "Client",
      related_to_id: "client-id",
      owner_name: "Edward D",
      id: "update-id",
    });
  });
  it("adds one dated follow-up for the same company and owner using stable retry IDs", async () => {
    upsert.mockResolvedValue({ error: null });
    const scheduled = {
      ...input,
      nextAction: " Request JD ",
      followUpAt: "2026-12-04T10:00:00+05:30",
    };
    await saveClientUpdate(scheduled);
    await saveClientUpdate(scheduled);
    const rows = upsert.mock.calls[0]![0];
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({
      id: "task-id",
      title: "Request JD",
      status: "Pending",
      due_date: "2026-12-04T04:30:00.000Z",
      related_to_id: "client-id",
      owner_name: "Edward D",
    });
    expect(upsert.mock.calls[1]![0]).toEqual(rows);
    expect(Object.keys(rows[0]).sort()).toEqual(Object.keys(rows[1]).sort());
  });
  it("validates before writing and propagates save failures", async () => {
    expect(() => clientUpdateRows({ ...input, outcome: " " })).toThrow("outcome");
    expect(() => clientUpdateRows({ ...input, owner: "" })).toThrow("owner");
    expect(() => clientUpdateRows({ ...input, followUpAt: "invalid" })).toThrow("follow-up");
    upsert.mockResolvedValue({ error: { message: "Permission denied" } });
    await expect(saveClientUpdate(input)).rejects.toThrow("Permission denied");
  });
});
