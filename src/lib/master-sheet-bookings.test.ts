import { describe, expect, it } from "vitest";
import { sumMasterSheetBookings } from "./master-sheet-bookings";

describe("Master Sheet bookings", () => {
  it("sums the three qualifying priorities by closing month regardless of status", () => {
    const totals = sumMasterSheetBookings([
      { values: [["Client Bill Rate"], [100], [100], [275.25], [1000], [700], [10]] },
      {
        values: [
          ["Priority", "Status"],
          ["Converted", "Selected"],
          ["Converted", "Selected"],
          ["High", "Hold By Client"],
          ["Escalation", "Delivering"],
          ["Hold (Approved by MD)", "Delivering"],
          [" medium ", "Delivering"],
        ],
      },
      {
        values: [
          ["Closing Month"],
          ["November-2026"],
          ["November-2026"],
          ["November-2026"],
          ["November-2026"],
          ["November-2026"],
          [(Date.UTC(2026, 11, 1) - Date.UTC(1899, 11, 30)) / 86_400_000],
        ],
      },
    ]);

    expect(totals).toEqual({ "2026-11": 475.25, "2026-12": 10 });
  });

  it("skips rows with amounts stored as text or without a valid closing month", () => {
    const totals = sumMasterSheetBookings([
      { values: [["Client Bill Rate"], ["100"], [200], [300], [125]] },
      { values: [["Priority", "Status"], ["High"], ["High"], ["Medium"], ["Medium"]] },
      { values: [["Closing Month"], ["November-2026"], [0], [], ["November-2026"]] },
    ]);

    expect(totals).toEqual({ "2026-11": 125 });
  });

  it("rejects changed source headers instead of returning a misleading zero", () => {
    expect(() => sumMasterSheetBookings([{ values: [["Other"]] }])).toThrow(
      "The Master Sheet booking columns could not be verified.",
    );
  });
});
