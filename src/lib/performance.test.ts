import { describe, expect, it } from "vitest";
import {
  dailyPayload,
  recordedValue,
  performanceToday,
  indiaDayBounds,
  periodRange,
  monthlyPeople,
  sumRecorded,
  mergeCompanyServices,
  type PerformanceDaily,
  type MonthlyPerformance,
} from "./performance";
const day = {
  id: "report",
  date: "2026-04-01",
  team_member: "Edward D",
  updated_at: "2026-11-30T00:00:00Z",
  target_leads: 5,
  actual_leads: 3,
  clients_called: 25,
  calls_connected: null,
  source_meta: {
    fields: ["target_leads", "actual_leads", "clients_called"],
    spreadsheet_id: "source",
  },
} as unknown as PerformanceDaily;
const monthly = (owner: string, n: number, fields: string[]) =>
  ({
    team_member: owner,
    bookings_actual: n,
    source_meta: { fields },
  }) as unknown as MonthlyPerformance;
describe("performance reporting", () => {
  it("keeps source blanks distinct from explicit zero", () => {
    expect(recordedValue(day, "calls_connected")).toBeNull();
    expect(recordedValue({ ...day, actual_leads: 0 }, "actual_leads")).toBe(0);
    expect(recordedValue(day, "proposals_shared")).toBeNull();
  });
  it("does not treat clients called as connected calls", () => {
    expect(recordedValue(day, "clients_called")).toBe(25);
    expect(recordedValue(day, "calls_connected")).toBeNull();
  });
  it("uses India dates at the UTC day boundary", () => {
    expect(performanceToday(new Date("2026-11-29T19:00:00Z"))).toBe("2026-11-30");
    expect(indiaDayBounds("2026-11-30")).toEqual({
      start: "2026-11-29T18:30:00.000Z",
      end: "2026-11-30T18:30:00.000Z",
    });
  });
  it("uses the April financial year and correct February bounds", () => {
    expect(periodRange("2027-02", true)).toEqual({ start: "2026-04-01", end: "2027-02-28" });
    expect(periodRange("2028-02", false).end).toBe("2028-02-29");
  });
  it("excludes the pre-totalled team row from the people list", () => {
    expect(
      monthlyPeople([monthly("Total CAG", 9, []), monthly("Edward D", 4, [])], ["Edward D"]),
    ).toEqual(["Edward D"]);
  });
  it("does not invent missing monthly figures", () => {
    expect(sumRecorded([monthly("Edward D", 10, [])], "bookings_actual")).toBeNull();
    expect(
      sumRecorded(
        [monthly("Edward D", 10, ["bookings_actual"]), monthly("Nuzhat K", 50, [])],
        "bookings_actual",
      ),
    ).toBe(10);
  });
  it("preserves admin targets when an executive saves achievements", () => {
    const payload = dailyPayload(
      day,
      day.date,
      day.team_member,
      { target_leads: 100, actual_leads: 4 },
      "next action",
      false,
    );
    expect(payload).not.toHaveProperty("target_leads");
    expect(payload["actual_leads"]).toBe(4);
    expect(payload["source_meta"]).toMatchObject({
      spreadsheet_id: "source",
      fields: expect.arrayContaining(["target_leads", "actual_leads"]),
    });
  });
  it("allows admins to set daily targets without changing unknown connections to zero", () => {
    const payload = dailyPayload(
      undefined,
      "2026-11-30",
      "Edward D",
      { target_leads: 5, actual_leads: 0, calls_connected: "" },
      "",
      true,
    );
    expect(payload["target_leads"]).toBe(5);
    expect(payload["calls_connected"]).toBeNull();
  });
  it("rejects negative counts and fractional counts", () => {
    expect(() =>
      dailyPayload(day, day.date, day.team_member, { actual_leads: -1 }, "", false),
    ).toThrow();
    expect(() =>
      dailyPayload(day, day.date, day.team_member, { actual_leads: 1.2 }, "", false),
    ).toThrow();
  });
});

it("retains multiple services without duplicating a company", () => {
  expect(mergeCompanyServices("Recruitment", "Training", "recruitment", "—")).toBe(
    "recruitment · Training",
  );
});
