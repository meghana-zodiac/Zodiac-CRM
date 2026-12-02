import { describe, it, expect } from "vitest";
import { reportPeriod, reportTotals, reportTrend, taskReport, reportCsv } from "./reporting";
import { scopedPerformanceDays } from "./performance-period";
import type { MonthlyPerformance, PerformanceDaily } from "./performance";
import type { Activity } from "./crm";
const month = (actual: number) =>
  ({
    team_member: "Edward D",
    month: "2026-12-01",
    clients_acquired_actual: actual,
    source_meta: { fields: ["clients_acquired_actual"] },
  }) as unknown as MonthlyPerformance;
const automatic = [
  {
    owner_name: "Edward D",
    event_date: "2026-12-01",
    metrics: {
      actual_leads: 2,
      calls_made: 10,
      calls_connected: 6,
      proposals_shared: 4,
      vc_meetings: 1,
      f2f_meetings: 2,
      clients_onboarded: 3,
    },
  },
  {
    owner_name: "Nuzhat",
    event_date: "2026-12-01",
    metrics: { actual_leads: 99, calls_made: 100 },
  },
];
describe("Reports share performance definitions", () => {
  it("uses recorded corrections, including zero, without adding automatic counts twice", () => {
    const saved = {
      team_member: " edward d ",
      date: "2026-12-01",
      calls_made: 0,
      proposals_shared: 5,
      source_meta: { fields: ["calls_made", "proposals_shared"] },
    } as unknown as PerformanceDaily;
    const days = scopedPerformanceDays([saved], automatic, ["Edward D"]);
    const totals = reportTotals(days, [], ["Edward D"], "2026-12-01", "2026-12-31");
    expect(totals).toEqual({
      leads: 2,
      calls: 0,
      connected: 6,
      proposals: 5,
      meetings: 3,
      clients: 3,
    });
  });
  it("applies monthly client totals once for full months but never to a partial date range", () => {
    const days = scopedPerformanceDays([], automatic, ["Edward D"]);
    expect(reportTotals(days, [month(7)], ["Edward D"], "2026-12-01", "2026-12-31").clients).toBe(
      7,
    );
    expect(reportTotals(days, [month(0)], ["Edward D"], "2026-12-01", "2026-12-31").clients).toBe(
      0,
    );
    expect(reportTotals(days, [month(7)], ["Edward D"], "2026-12-01", "2026-12-02").clients).toBe(
      3,
    );
    expect(
      reportTrend(days, [month(7)], ["Edward D"], "2026-12-01", "2026-12-31")[0]?.clients,
    ).toBe(7);
  });
  it("retains unknown values and rejects impossible, missing or reversed ranges safely", () => {
    expect(reportTotals([], [], ["Edward D"], "2026-12-01", "2026-12-31").calls).toBeNull();
    expect(
      reportPeriod("custom", "2026-12-02", "", "2026-12-03", "2026-12-01", "").error,
    ).toBeTruthy();
    expect(reportPeriod("month", "2026-12-02", "", "", "", "").error).toBeTruthy();
    expect(reportTrend([], [], ["Edward D"], "", "")).toEqual([]);
  });
  it("uses inclusive dates, leap years and the same financial year boundaries as Team Performance", () => {
    expect(reportPeriod("30", "2026-12-02", "", "", "", "")).toMatchObject({
      start: "2026-11-03",
      end: "2026-12-02",
    });
    expect(reportPeriod("month", "2026-12-02", "2024-02", "", "", "").end).toBe("2024-02-29");
    expect(reportPeriod("financial_year", "2026-02-02", "", "", "", "")).toMatchObject({
      start: "2025-04-01",
      end: "2026-02-28",
    });
    expect(reportPeriod("all", "2026-12-02", "", "", "", "2025-11-01").start).toBe("2025-11-01");
    expect(
      reportPeriod("custom", "2026-12-02", "", "2026-02-30", "2026-03-01", "").error,
    ).toBeTruthy();
  });
  it("scopes follow-ups to tasks due in India dates and excludes other executives and meetings", () => {
    const task = (
      activity_type: string,
      owner_name: string,
      due_date: string,
      status = "Pending",
    ) => ({ activity_type, owner_name, due_date, status }) as Activity;
    const rows = [
      task("Task", "Edward D", "2026-11-30T19:00:00Z"),
      task("Meeting", "Edward D", "2026-12-01T10:00:00Z"),
      task("Task", "Nuzhat K", "2026-12-01T10:00:00Z"),
      task("Task", "Edward D", "2026-12-02T19:00:00Z"),
      task("Task", "Edward D", "2026-12-01T12:00:00Z", "Completed"),
    ];
    expect(
      taskReport(
        rows,
        ["Edward D"],
        "2026-12-01",
        "2026-12-02",
        Date.parse("2026-12-02T10:00:00Z"),
      ),
    ).toEqual({ overdue: 1, upcoming: 0, completed: 1 });
  });
  it("exports quotes/newlines and blank values while neutralizing formula-like text", () => {
    const csv = reportCsv([
      { Executive: '=HYPERLINK("x")', Calls: 0, Notes: 'a,"b"\nnext', Missing: null },
    ]);
    expect(csv).toContain('"\'=HYPERLINK(""x"")"');
    expect(csv).toContain('"0"');
    expect(csv).toContain('"a,""b""\nnext"');
    expect(csv).toMatch(/,""$/);
  });
});
