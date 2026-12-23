import { describe, expect, it, vi } from "vitest";
import { internalTestTarget, sendAiSensyInternalTest } from "./aisensy-delivery.server";

const contact = {
  id: "test-contact",
  first_name: "Aarav",
  last_name: "Test Contact",
  phone: "+91 90000 10011",
  owner_name: "Meghana M",
};
const settings = {
  enabled: true,
  apiKey: "fake-api-key-for-tests",
  contactId: contact.id,
  destination: "+919000010011",
};

function fakeDispatch() {
  return {
    request: vi.fn<typeof fetch>(async () => new Response(null, { status: 200 })),
    reserve: vi.fn(
      async (_destination: string) => ({ status: "reserved", attemptId: "attempt" }) as const,
    ),
    finish: vi.fn(async (_id: string, _accepted: boolean) => {}),
  };
}

describe("AiSensy pilot delivery", () => {
  it("cannot reserve or contact AiSensy when the test environment is disabled", async () => {
    const mock = fakeDispatch();
    expect(
      await sendAiSensyInternalTest(contact, { ...settings, enabled: false }, mock, mock.request),
    ).toEqual({ status: "disabled" });
    expect(mock.reserve).not.toHaveBeenCalled();
    expect(mock.request).not.toHaveBeenCalled();
  });

  it.each([
    { id: "unexpected-contact" },
    { phone: "+91 90000 10022" },
    { owner_name: "Edward D" },
    { phone: "+91 90000 10011 / +91 90000 10022" },
  ])("rejects a different internal record, destination, or owner: %o", async (change) => {
    const mock = fakeDispatch();
    expect(internalTestTarget({ ...contact, ...change }, settings)).toBeNull();
    expect(
      await sendAiSensyInternalTest({ ...contact, ...change }, settings, mock, mock.request),
    ).toEqual({ status: "not_configured" });
    expect(mock.reserve).not.toHaveBeenCalled();
    expect(mock.request).not.toHaveBeenCalled();
  });

  it.each(["paused", "opted_out", "duplicate"] as const)(
    "makes no HTTP request when the database says %s",
    async (status) => {
      const mock = fakeDispatch();
      const reserve = vi.fn(async () => ({ status }));
      expect(
        await sendAiSensyInternalTest(
          contact,
          settings,
          { reserve, finish: mock.finish },
          mock.request,
        ),
      ).toEqual({ status });
      expect(mock.request).not.toHaveBeenCalled();
      expect(mock.finish).not.toHaveBeenCalled();
    },
  );

  it("uses the approved campaign and sends only the configured test payload to the mocked provider", async () => {
    const mock = fakeDispatch();
    expect(await sendAiSensyInternalTest(contact, settings, mock, mock.request)).toEqual({
      status: "accepted",
    });
    const args = mock.request.mock.calls[0]!;
    expect(args[0]).toBe("https://backend.aisensy.com/campaign/t1/api/v2");
    expect(args[1]).toMatchObject({ method: "POST", redirect: "error" });
    expect(JSON.parse(String(args[1]?.body))).toEqual({
      apiKey: settings.apiKey,
      campaignName: "zodiac_crm_hiring_pilot",
      destination: settings.destination,
      userName: contact.first_name + " " + contact.last_name,
      templateParams: ["Aarav", "Meghana"],
      source: "Zodiac CRM",
    });
    expect(mock.finish).toHaveBeenCalledWith("attempt", true);
  });

  it("keeps a timed-out attempt uncertain and never retries the HTTP request", async () => {
    const mock = fakeDispatch();
    mock.request.mockRejectedValueOnce(new Error("timeout"));
    expect(await sendAiSensyInternalTest(contact, settings, mock, mock.request)).toEqual({
      status: "uncertain",
    });
    expect(mock.request).toHaveBeenCalledTimes(1);
    expect(mock.finish).toHaveBeenCalledWith("attempt", false);
  });
});
