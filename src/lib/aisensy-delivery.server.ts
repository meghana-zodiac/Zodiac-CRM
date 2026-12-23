import { CAMPAIGN_NAME, getCampaignDestination } from "./aisensy-pilot.server";
import { sameCrmOwner } from "./crm-owner";

const CAMPAIGN_ENDPOINT = "https://backend.aisensy.com/campaign/t1/api/v2";

type TestContact = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  owner_name: string | null;
};

type TestSettings = {
  enabled: boolean;
  apiKey?: string;
  contactId?: string;
  destination?: string;
};

type Claim =
  | { status: "duplicate" | "paused" | "opted_out" }
  | { status: "reserved"; attemptId: string };

export function internalTestTarget(contact: TestContact, settings: TestSettings) {
  const expectedDestination = settings.destination?.trim();
  const firstName = contact.first_name?.trim().split(/\s+/)[0];
  const destination = getCampaignDestination({
    phone: contact.phone,
    phone_2: null,
    country: null,
  });
  if (
    contact.id !== settings.contactId ||
    !sameCrmOwner("Meghana M", contact.owner_name) ||
    !destination ||
    destination !== expectedDestination ||
    !firstName ||
    !/^\p{L}[\p{L}\p{M}'’.-]*$/u.test(firstName)
  ) {
    return null;
  }
  return {
    destination,
    userName: [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim(),
    templateParams: [firstName, "Meghana"] as [string, string],
  };
}

export async function sendAiSensyInternalTest(
  contact: TestContact,
  settings: TestSettings,
  actions: {
    reserve: (destination: string) => Promise<Claim>;
    finish: (attemptId: string, accepted: boolean) => Promise<void>;
  },
  request: typeof fetch = fetch,
) {
  if (!settings.enabled) return { status: "disabled" } as const;

  const apiKey = settings.apiKey?.trim();
  const target = internalTestTarget(contact, settings);
  if (!apiKey || !target) return { status: "not_configured" } as const;

  const claim = await actions.reserve(target.destination);
  if (claim.status !== "reserved") return claim;

  let accepted = false;
  try {
    const response = await request(CAMPAIGN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apiKey,
        campaignName: CAMPAIGN_NAME,
        ...target,
        source: "Zodiac CRM",
      }),
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    accepted = response.status === 200;
  } catch {
    // The provider could have accepted a timed-out request. Keep the reservation
    // and require a manual check in AiSensy before any later retry is considered.
  }
  await actions.finish(claim.attemptId, accepted);
  return { status: accepted ? "accepted" : "uncertain" } as const;
}
