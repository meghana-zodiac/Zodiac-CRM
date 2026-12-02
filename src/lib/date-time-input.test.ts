import { describe, expect, it } from "vitest";
import { localDateTimeInput } from "./date-time-input";
describe("local datetime editing", () => {
  it("shows the local clock time and round-trips minute-precision instants", () => {
    const original = "2026-12-02T04:30:00.000Z";
    const expected: Record<string, string> = {
      "Asia/Kolkata": "2026-12-02T10:00",
      UTC: "2026-12-02T04:30",
      "America/New_York": "2026-12-01T23:30",
    };
    const zone = process.env["TZ"] ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (expected[zone]) expect(localDateTimeInput(original)).toBe(expected[zone]);
    expect(new Date(localDateTimeInput(original)).toISOString()).toBe(original);
  });
  it("returns a stable edit value for existing seconds so unchanged fields can be omitted", () => {
    expect(localDateTimeInput("2026-12-02T04:30:49.127Z")).toBe(
      localDateTimeInput("2026-12-02T04:30:00.000Z"),
    );
  });
  it("handles empty and invalid stored dates", () => {
    expect(localDateTimeInput(null)).toBe("");
    expect(localDateTimeInput("")).toBe("");
    expect(localDateTimeInput("not a date")).toBe("");
  });
});
