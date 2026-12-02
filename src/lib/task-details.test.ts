import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Activity } from "./crm";
const mock = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mock.from } }));
import { taskLinkedRecordQuery } from "./task-details";
beforeEach(() => {
  vi.clearAllMocks();
  mock.from.mockReturnValue(mock);
  mock.select.mockReturnValue(mock);
  mock.eq.mockReturnValue(mock);
  mock.maybeSingle.mockResolvedValue({
    data: { company_name: "Older company", contact_name: "HR" },
    error: null,
  });
});
describe("Task company resolution", () => {
  it("reads the exact linked record even if outside the newest records", async () => {
    const q = taskLinkedRecordQuery({
      related_to_type: "Corporate Lead",
      related_to_id: "older-id",
    } as Activity);
    expect(await q.queryFn!({} as never)).toBe("Older company · HR");
    expect(mock.from).toHaveBeenCalledWith("leads");
    expect(mock.eq).toHaveBeenCalledWith("id", "older-id");
  });
  it("keeps lookup failures visible for retry", async () => {
    mock.maybeSingle.mockResolvedValue({ data: null, error: new Error("not available") });
    await expect(
      taskLinkedRecordQuery({ related_to_type: "Client", related_to_id: "id" } as Activity)
        .queryFn!({} as never),
    ).rejects.toThrow("not available");
  });
  it("does not request data for tasks with no linked record", async () => {
    const q = taskLinkedRecordQuery(null);
    expect(q.enabled).toBe(false);
    expect(await q.queryFn!({} as never)).toBeNull();
    expect(mock.from).not.toHaveBeenCalled();
  });
});
