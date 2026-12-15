import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  activities: new Map<string, Record<string, unknown>>(),
  writes: vi.fn(),
  logWrites: vi.fn(),
  failSave: false,
  signedIn: true,
  log: {
    id: "call-1",
    rep_name: "Actual Caller",
    phone_number: "123",
    created_at: "2026-11-13T06:00:00Z",
    duration_seconds: null,
  },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: async () => ({
        data: { user: database.signedIn ? { id: "editor-user" } : null },
        error: null,
      }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: (_field: string, id: string) => ({
          single: async () => ({ data: database.log, error: null }),
          maybeSingle: async () => ({ data: database.activities.get(id) ?? null, error: null }),
        }),
      }),
      upsert: async (row: Record<string, unknown>) => {
        if (table === "call_logs") {
          database.logWrites(row);
          return { error: null };
        }
        database.writes(row);
        if (database.failSave) return { error: { message: "Follow-up could not be saved" } };
        database.activities.set(String(row["id"]), row);
        return { error: null };
      },
    }),
  },
}));

import {
  callMatchesUser,
  callUserKey,
  saveCallUpdates,
  type ReviewCall,
  type CallUpdateInput,
} from "./call-updates";
const call: ReviewCall = {
  id: "call-1",
  phone: "123",
  startedAt: Date.parse("2026-11-13T06:00:00Z"),
  returnedAt: Date.parse("2026-11-13T06:02:00Z"),
};
const input: CallUpdateInput = {
  outcome: "Connected",
  notes: "Discussed requirements",
  nextAction: "Call Again",
  followUpAt: "",
  followUpId: "followup-1",
  priority: "Medium",
};

beforeEach(() => {
  vi.clearAllMocks();
  database.activities.clear();
  database.failSave = false;
  database.signedIn = true;
});

describe("call updates", () => {
  it("does not lengthen a saved elapsed estimate while call notes are edited later", async () => {
    database.activities.set("call-1", {
      id: "call-1",
      service_details: {
        elapsed_seconds: 45,
        duration_type: "estimated_elapsed",
        call_log_id: "call-1",
      },
    });
    await saveCallUpdates(call, input);
    expect(database.activities.get("call-1")?.["service_details"]).toMatchObject({
      elapsed_seconds: 45,
    });
  });

  it("requires a task date for Follow-up Required before writing anything", async () => {
    await expect(
      saveCallUpdates(call, { ...input, outcome: "Follow-up Required" }),
    ).rejects.toThrow("Choose a follow-up date");
    expect(database.writes).not.toHaveBeenCalled();
  });
  it("rejects an invalid follow-up date before writing anything", async () => {
    await expect(saveCallUpdates(call, { ...input, followUpAt: "invalid" })).rejects.toThrow(
      "Choose a valid follow-up date",
    );
    expect(database.writes).not.toHaveBeenCalled();
  });

  it("updates the same entry without duplicating logs or inventing call duration", async () => {
    await saveCallUpdates(call, input);
    await saveCallUpdates(call, { ...input, notes: "Revised notes" });
    expect(database.activities.size).toBe(1);
    expect(database.activities.get("call-1")?.["notes"]).toBe("Revised notes");
    expect(database.activities.get("call-1")?.["owner_name"]).toBe("Actual Caller");
    expect(database.logWrites).not.toHaveBeenCalled();
    expect(database.log.duration_seconds).toBeNull();
    expect(database.activities.get("call-1")?.["service_details"]).toMatchObject({
      call_log_id: "call-1",
      elapsed_seconds: 120,
      duration_type: "estimated_elapsed",
      updated_by_user_id: "editor-user",
    });
  });

  it("waits for the automatic entry before saving updates", async () => {
    const save = vi.fn(async () => {
      expect(database.writes).not.toHaveBeenCalled();
    });
    await saveCallUpdates(
      {
        ...call,
        attempt: {
          id: call.id,
          phone: call.phone,
          startedAt: call.startedAt,
          device: "Mobile",
          save,
          relatedId: "contact-1",
          relatedType: "Client Contact",
        },
      },
      input,
    );
    expect(save).toHaveBeenCalledTimes(1);
    expect(database.activities.get("call-1")).toMatchObject({
      related_to_id: "contact-1",
      related_to_type: "Client Contact",
    });
  });

  it("retains the lead link when a draft is resumed after reload", async () => {
    await saveCallUpdates(
      { ...call, relatedId: "lead-one", relatedType: "Lead" },
      { ...input, outcome: "Interested" },
    );
    expect(database.activities.get("call-1")).toMatchObject({
      related_to_id: "lead-one",
      related_to_type: "Lead",
      service_details: { outcome: "Interested" },
    });
    expect(database.logWrites).not.toHaveBeenCalled();
    expect(database.log.duration_seconds).toBeNull();
  });

  it("submits the date and stable task link on the call write", async () => {
    const scheduled = { ...input, followUpAt: "2026-11-14T11:30:00+05:30" };
    await saveCallUpdates(call, scheduled);
    await saveCallUpdates(call, { ...scheduled, followUpId: "new-dialog-id" });
    expect(database.writes).toHaveBeenCalledTimes(2);
    expect(database.writes).toHaveBeenLastCalledWith(
      expect.objectContaining({
        activity_type: "Call",
        service_details: expect.objectContaining({
          follow_up_at: "2026-11-14T06:00:00.000Z",
          follow_up_activity_id: "followup-1",
        }),
      }),
    );
  });

  it("keeps the draft retryable when the atomic save fails", async () => {
    const scheduled = { ...input, followUpAt: "2026-11-14T06:00:00Z" };
    database.failSave = true;
    await expect(saveCallUpdates(call, scheduled)).rejects.toThrow("Follow-up could not be saved");
    expect(database.activities.size).toBe(0);
    database.failSave = false;
    await saveCallUpdates(call, scheduled);
    expect(database.activities.size).toBe(1);
  });

  it("does not save updates without an authenticated user", async () => {
    database.signedIn = false;
    await expect(saveCallUpdates(call, input)).rejects.toThrow("Sign in");
    expect(database.writes).not.toHaveBeenCalled();
  });
});

describe("CRM user filters", () => {
  it("shows all users without selecting a caller identity", () => {
    expect(callMatchesUser("Actual Caller", null)).toBe(true);
    expect(callMatchesUser(null, null)).toBe(true);
  });
  it("filters a user while handling legacy name casing and spacing", () => {
    expect(callMatchesUser(" Meghana M ", callUserKey("meghana m"))).toBe(true);
    expect(callMatchesUser("Edward D", callUserKey("Meghana M"))).toBe(false);
    expect(callMatchesUser(null, callUserKey("Meghana M"))).toBe(false);
    expect(callMatchesUser(null, "")).toBe(true);
  });
});
