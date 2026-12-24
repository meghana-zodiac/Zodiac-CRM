import { describe, expect, it } from "vitest";
import { checkAiSensyPilot } from "./aisensy-pilot.server";

const lead = {
  contact_name: "Jyoti Example",
  owner_name: "Edward D",
  country: "India",
  phone: "9000010011",
  phone_2: null,
};
const roster = [
  {
    display_name: "Edward D",
    access_role: "bd_member",
    access_status: "approved",
    active: true,
  },
];

describe("AiSensy CRM setup check", () => {
  it("prepares ordered parameters while hiding the key and full destination", () => {
    const result = checkAiSensyPilot(
      lead,
      roster,
      "test-key-not-a-real-secret",
    );
    expect(result).toEqual({
      campaignName: "zodiac_crm_hiring_pilot",
      keyConfigured: true,
      requestSent: false,
      destinationSuffix: "0011",
      templateParams: ["Jyoti", "Edward"],
    });
  });

  it("reports a missing server key without marking a request as sent", () => {
    expect(checkAiSensyPilot(lead, roster, " ")).toMatchObject({
      keyConfigured: false,
      requestSent: false,
    });
  });

  it("accepts duplicate representations of the same destination", () => {
    expect(
      checkAiSensyPilot({ ...lead, phone_2: "+91 90000 10011" }, roster),
    ).toMatchObject({
      destinationSuffix: "0011",
    });
  });

  it.each([
    { phone_2: "+91 90000 20022" },
    { country: null },
    { owner_name: null },
  ])(
    "requires a single recognized recipient and an assigned pilot owner: %o",
    (changes) => {
      expect(checkAiSensyPilot({ ...lead, ...changes }, roster)).toMatchObject({
        error: expect.any(String),
        requestSent: false,
      });
    },
  );
});
