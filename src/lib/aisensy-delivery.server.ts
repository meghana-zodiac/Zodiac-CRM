import { CAMPAIGN_NAME, getCampaignDestination } from "./aisensy-pilot.server";
import { sameCrmOwner } from "./crm-owner";

const CAMPAIGN_ENDPOINT = "https://backend.aisensy.com/campaign/t1/api/v2";

type TestLead = {
  id: string;
  contact_name: string | null;
  phone: string | null;
  phone_2: string | null;
  country: string | null;
  owner_name: string | null;
};

type TestSettings = {
  enabled: boolean;
  apiKey?: string;
  leadId?: string;
  destination?: string;
};

type Claim =
  | { status: "duplicate" | "paused" | "opted_out" }
  | { status: "reserved"; attemptId: string };

export function internalTestTarget(lead: TestLead, settings: TestSettings) {
  const expectedDestination = settings.destination?.trim();
  const userName = lead.contact_name?.trim();
  const firstName = userName?.split(/\s+/)[0];
  const destination = getCampaignDestination({
    ...lead,
    // Only the explicitly configured test destination can supply a missing country.
    country: lead.country ?? (expectedDestination?.startsWith("+91") ? "India" : null),
  });
  if (
    lead.id !== settings.leadId ||
    !sameCrmOwner("Meghana M", lead.owner_name) ||
    !destination ||
    destination !== expectedDestination ||
    !firstName ||
    !/^\p{L}[\p{L}\p{M}'’.-]*$/u.test(firstName)
  ) {
    return null;
  }
  return {
    destination,
    userName: userName!,
    templateParams: [firstName, "Meghana"] as [string, string],
  };
}

export async function sendAiSensyInternalTest(
  lead: TestLead,
  settings: TestSettings,
  actions: {
    reserve: (destination: string) => Promise<Claim>;
    finish: (attemptId: string, accepted: boolean) => Promise<void>;
  },
  request: typeof fetch = fetch,
) {
  if (!settings.enabled) return { status: "disabled" } as const;

  const apiKey = settings.apiKey?.trim();
  const target = internalTestTarget(lead, settings);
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
