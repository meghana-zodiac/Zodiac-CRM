import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ rpc: vi.fn(), abortSignal: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mock.rpc } }));
import { crmRecordId, globalSearchQuery, searchTerm } from "./global-search";
beforeEach(() => {
  vi.clearAllMocks();
  mock.rpc.mockReturnValue(mock);
  mock.abortSignal.mockResolvedValue({ data: [], error: null });
});
describe("Global CRM search", () => {
  it("normalizes input, bounds length and validates record IDs", () => {
    expect(searchTerm("  Example   Company  ")).toBe("Example Company");
    expect(searchTerm("x".repeat(500))).toHaveLength(120);
    expect(crmRecordId("ab6b7abf-b920-43df-9325-1433caca682a")).toBe(
      "ab6b7abf-b920-43df-9325-1433caca682a",
    );
    expect(crmRecordId("bad")).toBe("");
    expect(crmRecordId(["ab6b7abf-b920-43df-9325-1433caca682a"])).toBe("");
  });
  it("does not request broad data until a verified member enters a search", () => {
    expect(globalSearchQuery("", "all", "member").enabled).toBe(false);
    expect(globalSearchQuery("a", "all", "member").enabled).toBe(false);
    expect(globalSearchQuery("company", "all", "").enabled).toBe(false);
  });
  it("separates cached results by identity, scope and query and forwards cancellation", async () => {
    const q = globalSearchQuery("  Example ", "Edward D", "user", 20);
    const signal = new AbortController().signal;
    await q.queryFn!({ signal } as never);
    expect(q.queryKey).toEqual(["crm-search", "user", "Edward D", "Example", 20]);
    expect(mock.rpc).toHaveBeenCalledWith("search_crm_records", {
      p_query: "Example",
      p_owner: "Edward D",
      p_limit: 20,
    });
    expect(mock.abortSignal).toHaveBeenCalledWith(signal);
  });
  it("keeps only matching owners as a second display check, including Nuzhat's alias", async () => {
    mock.abortSignal.mockResolvedValue({
      data: [
        { id: "own", owner_name: "Nuzhat" },
        { id: "other", owner_name: "Edward D" },
      ],
      error: null,
    });
    expect(
      await globalSearchQuery("company", "Nuzhat K", "user").queryFn!({
        signal: new AbortController().signal,
      } as never),
    ).toEqual([{ id: "own", owner_name: "Nuzhat" }]);
  });
  it("surfaces failed reads instead of reporting no results", async () => {
    mock.abortSignal.mockResolvedValue({ data: null, error: new Error("query failed") });
    await expect(
      globalSearchQuery("company", "all", "user").queryFn!({
        signal: new AbortController().signal,
      } as never),
    ).rejects.toThrow("query failed");
  });
});
