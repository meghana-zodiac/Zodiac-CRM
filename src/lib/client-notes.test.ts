import { describe, it, expect, vi, beforeEach } from "vitest";
const state = vi.hoisted(() => ({
  predicates: [] as unknown[][],
  payload: undefined as unknown,
  result: {
    data: { id: "client" } as { id: string } | null,
    error: null as { message: string } | null,
  },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      update: (payload: unknown) => {
        state.payload = { table, payload };
        const chain = {
          eq: (...args: unknown[]) => {
            state.predicates.push(["eq", ...args]);
            return chain;
          },
          is: (...args: unknown[]) => {
            state.predicates.push(["is", ...args]);
            return chain;
          },
          select: () => ({ maybeSingle: async () => state.result }),
        };
        return chain;
      },
    }),
  },
}));
import { saveClientNotes } from "./client-notes";
describe("client notes", () => {
  beforeEach(() => {
    state.predicates = [];
    state.result = { data: { id: "client" }, error: null };
  });
  it("updates only notes and checks the previous value", async () => {
    await saveClientNotes("client", "Old notes", "New notes");
    expect(state.payload).toEqual({ table: "accounts", payload: { notes: "New notes" } });
    expect(state.predicates).toEqual([
      ["eq", "id", "client"],
      ["eq", "notes", "Old notes"],
    ]);
  });
  it("handles null notes and explicit clearing", async () => {
    await saveClientNotes("client", null, "");
    expect(state.payload).toEqual({ table: "accounts", payload: { notes: null } });
    expect(state.predicates).toContainEqual(["is", "notes", null]);
  });
  it("rejects stale or inaccessible saves and surfaces database errors", async () => {
    state.result = { data: null, error: null };
    await expect(saveClientNotes("client", "Old", "New")).rejects.toThrow("draft is still here");
    state.result = { data: null, error: { message: "Save failed" } };
    await expect(saveClientNotes("client", null, "New")).rejects.toThrow("Save failed");
  });
});
