import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { matchesCrmOwner } from "./crm-owner";
export type SearchKind = "Lead" | "Client" | "Contact";
export type SearchRecord = {
  id: string;
  kind: SearchKind;
  title: string;
  subtitle: string;
  owner_name: string | null;
  total_count: number;
};
export const searchRoutes = { Lead: "/leads", Client: "/accounts", Contact: "/contacts" } as const;
export const searchTerm = (value: string) => value.trim().replace(/\s+/g, " ").slice(0, 120);
export const crmRecordId = (value: unknown) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value
    : "";
export const globalSearchQuery = (query: string, owner: string, userId: string, limit = 10) =>
  queryOptions({
    queryKey: ["crm-search", userId, owner, searchTerm(query), limit],
    enabled: Boolean(userId && owner && searchTerm(query).length >= 2),
    staleTime: 15_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .rpc("search_crm_records", { p_query: searchTerm(query), p_owner: owner, p_limit: limit })
        .abortSignal(signal);
      if (error) throw error;
      return (data ?? []).filter((r) => matchesCrmOwner(owner, r.owner_name)) as SearchRecord[];
    },
  });
