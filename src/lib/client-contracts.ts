import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { isClientActivityStatus, type ClientActivityStatusValue } from "./client-activity-status";
export { commercialTerms } from "./contract-terms";

export type ClientContract = Tables<"client_contracts">;
export type ClientContractHistory = Tables<"client_contract_history">;
export type ClientStatusFilter = "all" | ClientActivityStatusValue;

export const clientContractsQuery = () =>
  queryOptions({
    queryKey: ["client-contracts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_contracts")
        .select("*")
        .order("created_at");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

export const contractHistoryQuery = (id?: string) =>
  queryOptions({
    queryKey: ["client-contract-history", id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_contract_history")
        .select("*")
        .eq("contract_id", id!)
        .order("revision", { ascending: false })
        .limit(30);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

export function contractMatchesStatus(
  contract: ClientContract | undefined,
  filter: ClientStatusFilter,
) {
  return filter === "all" || contract?.activity_status === filter;
}

export type ContractInput = Pick<
  ClientContract,
  | "activity_status"
  | "recruiter"
  | "approach_date"
  | "visit_date"
  | "mandate_received_date"
  | "terms"
  | "notes"
>;

export async function saveClientContract(
  contract: ClientContract | undefined,
  accountId: string,
  owner: string,
  input: Partial<ContractInput> & {
    agreement_details?: import("@/integrations/supabase/types").Json;
  },
) {
  if (!owner.trim()) throw new Error("Assign a BD owner before adding contract details.");
  const request = contract
    ? supabase
        .from("client_contracts")
        .update(input)
        .eq("id", contract.id)
        .eq("updated_at", contract.updated_at)
    : supabase
        .from("client_contracts")
        .insert({ ...input, account_id: accountId, owner_name: owner });
  const { data, error } = await request.select("*").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data)
    throw new Error(
      "This contract changed while you were editing. Close the editor, reload the details and try again.",
    );
  return data;
}

/** Change only status, preserving agreement fields and the existing concurrent-edit guard. */
export function saveClientActivityStatus(
  contract: ClientContract | undefined,
  accountId: string,
  owner: string,
  status: ClientActivityStatusValue,
) {
  if (!isClientActivityStatus(status)) throw new Error("Choose a valid client activity status.");
  if (contract && contract.account_id !== accountId)
    throw new Error("The status belongs to another client.");
  return saveClientContract(contract, accountId, owner, { activity_status: status });
}
