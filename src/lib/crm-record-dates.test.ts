import { describe, expect, it } from "vitest";
import {
  ALL_RECORD_DATES,
  clientOnboardingLabel,
  matchesRecordDay,
  recordDay,
  recordDayLabel,
} from "./crm-record-dates";

describe("CRM record dates", () => {
  it("uses the India calendar date for lead creation timestamps", () => {
    expect(recordDay("2026-11-30T18:29:59Z")).toBe("2026-11-30");
    expect(recordDay("2026-11-30T18:30:00Z")).toBe("2026-12-01");
  });

  it("preserves a client onboarding date and leaves missing dates unrecorded", () => {
    expect(recordDay("2026-12-01")).toBe("2026-12-01");
    expect(recordDay("2026-02-30")).toBeNull();
    expect(recordDayLabel(recordDay(null))).toBe("Not recorded");
  });

  it("keeps reviewed month-only values separate from exact days", () => {
    expect(clientOnboardingLabel(null, "2026-11")).toBe("Onboarded in: November 2026");
    expect(clientOnboardingLabel("2026-12-03", "2026-11")).toBe("Converted on: 3 Dec 2026");
    expect(clientOnboardingLabel(null)).toBe("Converted on: Not recorded");
    expect(matchesRecordDay("2026-11", { month: "2026-11", day: "all" })).toBe(true);
    expect(matchesRecordDay("2026-11", { month: "2026-11", day: "2026-11-01" })).toBe(false);
  });

  it("matches a distinct month or day and leaves undated records in the unfiltered view", () => {
    expect(matchesRecordDay(null, ALL_RECORD_DATES)).toBe(true);
    expect(matchesRecordDay(null, { month: "2026-12", day: "all" })).toBe(false);
    expect(matchesRecordDay("2025-12-01", { month: "2026-12", day: "all" })).toBe(false);
    expect(matchesRecordDay("2026-12-01", { month: "2026-12", day: "all" })).toBe(true);
    expect(matchesRecordDay("2026-12-02", { month: "all", day: "2026-12-01" })).toBe(false);
    expect(matchesRecordDay("2026-12-01", { month: "2026-12", day: "2026-12-01" })).toBe(true);
  });
});
