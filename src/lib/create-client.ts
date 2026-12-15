import { validateLinkedInUrl } from "./linkedin-url";
import { agreementDraft, mergeAgreementDetails } from "./agreement-details";
import { supabase } from "@/integrations/supabase/client";
import { CONTRACT_FIELD_LABELS } from "./contract-smart-paste";
import type { Json } from "@/integrations/supabase/types";
import { extractEmails, type ClientContactDraft } from "./client-group-paste";

export function prepareClientCreation(id: string, payload: Record<string, unknown>) {
  const { contract, ...client } = payload;
  const input =
    contract && typeof contract === "object" ? (contract as Record<string, unknown>) : {};
  const structured = input["agreement_details"] && typeof input["agreement_details"] === "object";
  const details: Record<string, unknown> = Object.fromEntries(
    Object.keys(CONTRACT_FIELD_LABELS).map((key) => [key, String(input[key] ?? "").trim() || null]),
  );
  if (structured)
    details["agreement_details"] = mergeAgreementDetails(
      input["agreement_details"] as Json,
      agreementDraft(input["agreement_details"] as Json, String(input["terms"] ?? "")),
    );
  const hasContract = Object.entries(details).some(([key, value]) =>
    key === "agreement_details" ? Object.values(value as object).some(Boolean) : Boolean(value),
  );
  if (hasContract && !String(client["owner_name"] ?? "").trim())
    throw new Error("Choose a BD owner to save contract details.");
  if (
    hasContract &&
    !structured &&
    !["Active", "Non-active"].includes(String(details["activity_status"]))
  )
    throw new Error("Choose Active or Non-active for the contract.");
  return {
    p_client: { ...client, id } as Json,
    p_contract: hasContract ? (details as Json) : null,
  };
}

export async function createClientWithContract(id: string, payload: Record<string, unknown>) {
  const input = prepareClientCreation(id, payload);
  const structured =
    input.p_contract &&
    typeof input.p_contract === "object" &&
    "agreement_details" in input.p_contract;
  const { error } = structured
    ? await supabase.rpc("create_client_group_with_agreement", { ...input, p_contacts: [] })
    : await supabase.rpc("create_client_with_contract", input);
  if (error) throw new Error(error.message);
}

export async function createClientGroup(
  id: string,
  payload: Record<string, unknown>,
  contacts: ClientContactDraft[],
) {
  const input = prepareClientCreation(id, payload);
  const client = {
    ...(input.p_client as Record<string, Json>),
    email_addresses: extractEmails(String(payload["email_addresses"] ?? "")),
  };
  const rows = contacts
    .filter((c) => Object.entries(c).some(([key, value]) => key !== "id" && value.trim()))
    .map((c) => {
      if (!c.name.trim())
        throw new Error(
          "Add a name for each HR contact, or keep unassigned details with the company.",
        );
      const names = c.name.trim().split(/\s+/);
      const emailList = extractEmails(c.emails);
      return {
        id: c.id,
        first_name: names.length > 1 ? names.slice(0, -1).join(" ") : null,
        last_name: names.at(-1),
        title: c.title.trim() || null,
        ...(c.linkedin_url?.trim() ? { linkedin_url: validateLinkedInUrl(c.linkedin_url) } : {}),
        phone: c.phone.trim() || null,
        landline: c.landline.trim() || null,
        email: emailList[0] || null,
        email_addresses: emailList,
      };
    });
  const { error } = await supabase.rpc(
    input.p_contract &&
      typeof input.p_contract === "object" &&
      "agreement_details" in input.p_contract
      ? "create_client_group_with_agreement"
      : payload["onboarded_on"]
        ? "create_client_group_with_onboarding"
        : "create_client_group",
    {
      p_client: client as Json,
      p_contract: input.p_contract,
      p_contacts: rows as Json,
    },
  );
  if (error) throw new Error(error.message);
}
