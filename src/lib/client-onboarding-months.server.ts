import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { sameCrmOwner } from "./crm-owner";

const reviewedData = z.object({
  owner: z.string().trim().min(1),
  months: z.record(z.string(), z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)),
});

export async function reviewedClientOnboardingMonths(client: SupabaseClient<Database>) {
  const configured = process.env["CRM_REVIEWED_ONBOARDING_MONTHS"];
  if (!configured) return {};
  let parsed: z.infer<typeof reviewedData>;
  try {
    parsed = reviewedData.parse(JSON.parse(configured));
  } catch {
    throw new Error("Reviewed client onboarding month configuration is invalid.");
  }

  const months = new Map(Object.entries(parsed.months));
  if (!months.size) return {};
  const { data, error } = await client
    .from("accounts")
    .select("id,name,owner_name,onboarded_on")
    .in("name", [...months.keys()]);
  if (error) throw new Error("Reviewed client onboarding months could not load.");
  if (!data.length) return {};

  const { data: contracts, error: contractError } = await client
    .from("client_contracts")
    .select("account_id,owner_name")
    .in(
      "account_id",
      data.map((account) => account.id),
    )
    .order("created_at");
  if (contractError) throw new Error("Client ownership could not be checked.");
  const contractOwners = new Map(
    contracts.map((contract) => [contract.account_id, contract.owner_name]),
  );
  const matches = data.filter((account) =>
    sameCrmOwner(parsed.owner, contractOwners.get(account.id) ?? account.owner_name),
  );
  const counts = new Map<string, number>();
  for (const account of matches) counts.set(account.name, (counts.get(account.name) ?? 0) + 1);

  const result: Record<string, string> = {};
  for (const account of matches) {
    const month = months.get(account.name);
    if (month && !account.onboarded_on && counts.get(account.name) === 1)
      result[account.id] = month;
  }
  return result;
}
