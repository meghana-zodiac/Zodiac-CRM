import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { readCallDrafts, writeCallDraft, removeCallDraft } from "./call-drafts";
import { CALL_STATUSES, isCallStatus } from "./call-status";
const storage = new Map<string, string>();
const call = {
  id: "call-one",
  phone: "123",
  startedAt: 1000,
  returnedAt: 5000,
  relatedId: "lead-one",
  relatedType: "Lead",
};
const input = {
  outcome: "Interested",
  notes: "Requirements",
  nextAction: "Call Again",
  followUpAt: "2026-12-04T10:00",
  followUpId: "task-one",
  priority: "Medium",
};
beforeEach(() => {
  storage.clear();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    },
    dispatchEvent: vi.fn(),
  });
});
afterEach(() => vi.unstubAllGlobals());
describe("call drafts and shared statuses", () => {
  it("has exactly the seven agreed statuses", () => {
    expect(CALL_STATUSES).toEqual([
      "Interested",
      "Not Interested",
      "Follow-up Required",
      "Call Back",
      "No Response",
      "Busy",
      "Wrong Number",
    ]);
    expect(isCallStatus("Converted / Closed")).toBe(false);
  });
  it("recovers edited fields, the originating lead and stable follow-up ID", () => {
    writeCallDraft("one", call, input);
    expect(readCallDrafts("one")[0]).toMatchObject({ call, input });
  });
  it("does not expose drafts to another user", () => {
    writeCallDraft("one", call, input);
    expect(readCallDrafts("two")).toEqual([]);
  });
  it("updates a single draft without creating duplicate entries", () => {
    writeCallDraft("one", call, input);
    writeCallDraft("one", call, { ...input, notes: "Revised" });
    expect(readCallDrafts("one")).toHaveLength(1);
    expect(readCallDrafts("one")[0]?.input.notes).toBe("Revised");
  });
  it("discarding one draft preserves all other drafts", () => {
    writeCallDraft("one", call, input);
    writeCallDraft("one", { ...call, id: "call-two" }, input);
    removeCallDraft("one", call.id);
    expect(readCallDrafts("one").map((d) => d.call.id)).toEqual(["call-two"]);
  });
  it("reports storage failure without claiming a draft was saved", () => {
    window.localStorage.setItem = () => {
      throw new Error("quota");
    };
    expect(writeCallDraft("one", call, input)).toBe(false);
  });
  it("ignores malformed local storage", () => {
    storage.set("zodiac-crm.call-drafts.v1.one", "null");
    expect(readCallDrafts("one")).toEqual([]);
  });
});
