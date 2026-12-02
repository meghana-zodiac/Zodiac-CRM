import { describe, it, expect } from "vitest";
import { calendarErrorMessage, calendarOAuthOptions, calendarSetupUrl } from "./calendar-errors";
describe("Calendar connection errors", () => {
  it("distinguishes disabled API and links only the reported Google project", () => {
    const message = calendarErrorMessage(403, {
      error: {
        details: [{ reason: "SERVICE_DISABLED", metadata: { consumer: "projects/123456" } }],
      },
    });
    expect(message).toContain("disabled for Google project 123456");
    expect(calendarSetupUrl(message)).toBe(
      "https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=123456",
    );
  });
  it("separates insufficient scope, expired tokens and quotas", () => {
    expect(
      calendarErrorMessage(403, { error: { errors: [{ reason: "insufficientPermissions" }] } }),
    ).toContain("permission was not granted");
    expect(calendarErrorMessage(401, null)).toContain("expired");
    expect(
      calendarErrorMessage(403, { error: { errors: [{ reason: "rateLimitExceeded" }] } }),
    ).toContain("temporarily limiting");
    expect(calendarErrorMessage(429, null)).toContain("temporarily limiting");
  });
  it("does not expose arbitrary Google response text or generate unrelated setup links", () => {
    expect(calendarErrorMessage(403, { error: { message: "secret debug text" } })).not.toContain(
      "secret",
    );
    expect(calendarSetupUrl("random https://evil.example/")).toBeNull();
  });
  it("requests event read access and returns to the page that initiated connection", () => {
    expect(
      calendarOAuthOptions("https://crm.example", "/meetings", "me@example.com").redirectTo,
    ).toBe("https://crm.example/meetings");
    expect(calendarOAuthOptions("https://crm.example", "https://evil.example", "").redirectTo).toBe(
      "https://crm.example/daily-performance",
    );
    expect(calendarOAuthOptions("https://crm.example", "/meetings", "").scopes).toContain(
      "calendar.events.readonly",
    );
  });
});
