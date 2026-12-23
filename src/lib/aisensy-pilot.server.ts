import { dialNumbers, whatsappNumber } from "./phone-links";
import { previewWhatsAppPilot } from "./whatsapp-pilot";

type PreviewLead = Parameters<typeof previewWhatsAppPilot>[0];
type PilotMembers = Parameters<typeof previewWhatsAppPilot>[1];
type CampaignLead = PreviewLead & {
  phone: string | null;
  phone_2: string | null;
  country: string | null;
};

export const CAMPAIGN_NAME = "zodiac_crm_hiring_pilot";

export function campaignDestination(number: string, country: string | null) {
  const international = number.startsWith("+") || number.startsWith("00");
  const india = /^(?:india|in)$/i.test(country?.trim() ?? "");
  if (!international && !india) return undefined;
  const destination = `+${whatsappNumber(number)}`;
  return /^\+[1-9]\d{7,14}$/.test(destination) ? destination : undefined;
}

export function checkAiSensyPilot(lead: CampaignLead, members: PilotMembers, apiKey?: string) {
  const keyConfigured = Boolean(apiKey?.trim());
  const status = {
    campaignName: CAMPAIGN_NAME,
    keyConfigured,
    requestSent: false,
  } as const;

  const preview = previewWhatsAppPilot(lead, members);
  if ("error" in preview) return { ...status, error: preview.error };

  const destination = getCampaignDestination(lead);
  if (!destination) {
    return {
      ...status,
      error: "Set one unambiguous mobile number with its country code to check the API request.",
    };
  }

  const request = {
    apiKey: apiKey?.trim(),
    campaignName: CAMPAIGN_NAME,
    destination,
    userName: lead.contact_name?.trim() ?? preview.templateParams[0],
    templateParams: preview.templateParams,
    source: "Zodiac CRM",
  };

  return {
    ...status,
    campaignName: request.campaignName,
    keyConfigured: Boolean(request.apiKey),
    destinationSuffix: request.destination.slice(-4),
    templateParams: request.templateParams,
  };
}

export function getCampaignDestination(lead: Pick<CampaignLead, "phone" | "phone_2" | "country">) {
  const storedNumbers = [...dialNumbers(lead.phone), ...dialNumbers(lead.phone_2)];
  const destinations = [
    ...new Set(storedNumbers.map((number) => campaignDestination(number, lead.country))),
  ];
  return destinations.length === 1 ? destinations[0] : undefined;
}
