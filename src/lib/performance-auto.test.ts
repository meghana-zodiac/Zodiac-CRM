import { describe, it, expect } from "vitest";
import { resolvedDaily, resolvedDays, sumResolved, monthlyClientTotal } from "./performance-auto";
import type { PerformanceDaily, MonthlyPerformance } from "./performance";
const saved = {
  date: "2026-11-30",
  team_member: "Edward D",
  proposals_shared: 5,
  source_meta: { fields: ["proposals_shared"] },
} as unknown as PerformanceDaily;
const automatic = [
  {
    owner_name: "Edward D",
    event_date: "2026-11-30",
    metrics: { proposals_shared: 3, clients_onboarded: 1 },
  },
];
describe("automatic performance reconciliation", () => {
  it("uses saved history instead of adding automatic counts", () =>
    expect(resolvedDaily(saved, automatic[0]!.metrics, "proposals_shared")).toBe(5));
  it("fills unrecorded fields automatically", () =>
    expect(resolvedDaily(saved, automatic[0]!.metrics, "clients_onboarded")).toBe(1));
  it("never double counts a day", () =>
    expect(sumResolved(resolvedDays([saved], automatic), "proposals_shared")).toBe(5));
  it("preserves a saved monthly baseline instead of adding it twice", () => {
    const monthly = {
      month: "2026-11-01",
      team_member: "Edward D",
      clients_acquired_actual: 4,
      source_meta: { fields: ["clients_acquired_actual"] },
    } as unknown as MonthlyPerformance;
    expect(
      monthlyClientTotal(
        [monthly],
        resolvedDays([], automatic),
        "Edward D",
        "2026-11-01",
        "2026-11-30",
      ),
    ).toBe(4);
  });
  it("uses automatic counts when a month has no recorded acquisition total", () =>
    expect(
      monthlyClientTotal([], resolvedDays([], automatic), "Edward D", "2026-11-01", "2026-11-30"),
    ).toBe(1));
});
