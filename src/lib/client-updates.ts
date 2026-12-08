import type { TablesInsert } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { queryOptions } from "@tanstack/react-query";

export type ClientUpdateInput = {
  createdAt: string;
  id: string;
  followUpId: string;
  accountId: string;
  owner: string;
  outcome: string;
  notes: string;
  nextAction: string;
  followUpAt: string;
};
export function clientUpdateRows(input: ClientUpdateInput) {
  if (!input.outcome.trim()) throw new Error("Add an outcome.");
  if (!input.owner.trim()) throw new Error("This client needs an owner before adding updates.");
  if (
    input.followUpAt &&
    (!Number.isFinite(Date.parse(input.followUpAt)) || !input.nextAction.trim())
  )
    throw new Error("Add a next action and valid follow-up date.");
  const shared = {
    owner_name: input.owner,
    related_to_type: "Client",
    related_to_id: input.accountId,
    priority: "Medium",
    created_at: input.createdAt,
    due_date: input.createdAt,
  };
  const rows: TablesInsert<"activities">[] = [
    {
      ...shared,
      id: input.id,
      title: input.outcome.trim(),
      activity_type: "Task",
      status: "Completed",
      notes: input.notes.trim() || null,
      service_details: { source: "Client update", explicit_follow_up: Boolean(input.followUpAt) },
    },
  ];
  if (input.followUpAt)
    rows.push({
      ...shared,
      id: input.followUpId,
      title: input.nextAction.trim(),
      activity_type: "Task",
      status: "Pending",
      notes: input.notes.trim() || null,
      service_details: { source: "Client follow-up" },
      due_date: new Date(input.followUpAt).toISOString(),
    });
  return rows;
}
export async function saveClientUpdate(input: ClientUpdateInput) {
  // One atomic request, with stable IDs for safe retries after a lost response.
  const { error } = await supabase.from("activities").upsert(clientUpdateRows(input));
  if (error) throw new Error(error.message);
}
export const clientUpdatesQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["client-updates", accountId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("activities")
        .select("*")
        .eq("related_to_type", "Client")
        .eq("related_to_id", accountId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      return data;
    },
  });
