import { describe, expect, it, vi } from "vitest";
import { dailyPeriod, performanceMetric, scopedPerformanceDays } from "./performance-period";
import { automaticPerformanceRangeQuery } from "./performance-auto";
import type { PerformanceDaily } from "./performance";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
const period = (
  mode: Parameters<typeof dailyPeriod>[0],
  date = "2026-12-02",
  month = "2026-11",
  from = "2026-11-29",
  to = "2026-12-02",
) => dailyPeriod(mode, "2026-12-02", date, month, from, to);
const saved = (date: string, values: Record<string, unknown>) =>
  ({ date, team_member: "Edward D", ...values }) as unknown as PerformanceDaily;
describe("Daily Performance periods", () => {
  it("defaults to today, supports a single date and full calendar months", () => {
    expect(period("today")).toEqual({ start: "2026-12-02", end: "2026-12-02", error: "" });
    expect(period("date", "2026-11-09").start).toBe("2026-11-09");
    expect(period("this_month")).toEqual({ start: "2026-12-01", end: "2026-12-31", error: "" });
    expect(period("month", "", "2024-02").end).toBe("2024-02-29");
  });
  it("accepts inclusive cross-month custom ranges and rejects missing, reversed or impossible dates", () => {
    expect(period("custom")).toEqual({ start: "2026-11-29", end: "2026-12-02", error: "" });
    expect(period("custom", "", "", "", "2026-12-02").error).toBeTruthy();
    expect(period("custom", "", "", "2026-12-03", "2026-12-02").error).toBeTruthy();
    expect(period("date", "2026-02-30").error).toBeTruthy();
  });
  it("combines aliases without double counting and excludes other executives", () => {
    const days = scopedPerformanceDays(
      [saved("2026-12-01", { proposals_shared: 0, source_meta: { fields: ["proposals_shared"] } })],
      [
        {
          owner_name: " edward d ",
          event_date: "2026-12-01",
          metrics: { proposals_shared: 4, calls_made: 6 },
        },
        { owner_name: "Nuzhat K", event_date: "2026-12-01", metrics: { proposals_shared: 100 } },
      ],
      ["Edward D"],
    );
    expect(days).toHaveLength(1);
    expect(performanceMetric(days, "proposals_shared", "target_proposals_shared").actual).toBe(0);
    expect(performanceMetric(days, "calls_made", "").actual).toBe(6);
  });
  it("sums only recorded targets; zero differs from blank and sources can be mixed", () => {
    const days = scopedPerformanceDays(
      [
        saved("2026-12-01", {
          actual_leads: 5,
          target_leads: 10,
          source_meta: { fields: ["actual_leads", "target_leads"], spreadsheet_id: "history" },
        }),
        saved("2026-12-02", { actual_leads: 0, target_leads: 0, source_meta: { fields: [] } }),
      ],
      [{ owner_name: "Edward D", event_date: "2026-12-02", metrics: { actual_leads: 2 } }],
      ["Edward D"],
    );
    expect(performanceMetric(days, "actual_leads", "target_leads")).toEqual({
      actual: 7,
      target: 10,
      targetCount: 1,
      source: "Mixed sources",
    });
    expect(performanceMetric(days, "vc_meetings", "target_vc_meetings").actual).toBeNull();
    expect(performanceMetric(days, "vc_meetings", "target_vc_meetings").target).toBeNull();
  });
  it("splits long automatic queries into bounded, non-overlapping inclusive windows", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const query = automaticPerformanceRangeQuery("2026-11-29", "2027-01-02");
    await (query.queryFn as () => Promise<unknown>)();
    expect(rpc.mock.calls.map((c) => c[1])).toEqual([
      { p_start: "2026-11-29", p_end: "2026-12-29" },
      { p_start: "2026-12-30", p_end: "2027-01-02" },
    ]);
  });
  it("surfaces an automatic query failure rather than returning a partial successful total", async () => {
    rpc.mockReset();
    rpc
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: null, error: new Error("timeout") });
    const query = automaticPerformanceRangeQuery("2026-11-29", "2027-01-02");
    await expect((query.queryFn as () => Promise<unknown>)()).rejects.toThrow("timeout");
  });
});
