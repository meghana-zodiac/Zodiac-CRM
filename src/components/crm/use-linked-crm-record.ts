import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { crmRecordId } from "@/lib/global-search";
import type { Account, ContactWithAccount, Lead } from "@/lib/crm";
import { matchesCrmOwner } from "@/lib/crm-owner";
import { useCrmIdentity } from "./use-crm-identity";
import { useOwnerScope } from "./owner-filter";
type Records = { accounts: Account; contacts: ContactWithAccount; leads: Lead };
export function useLinkedCrmRecord<K extends keyof Records>(
  table: K,
  open: (record: Records[K]) => void,
  enabled = true,
) {
  const search = useRouterState({ select: (s) => s.location.search }) as {
    record?: unknown;
    lookup?: unknown;
  };
  const id = crmRecordId(search.record),
    identity = useCrmIdentity(),
    { owner } = useOwnerScope();
  const scope = identity.isAdmin ? owner : (identity.member?.display_name ?? "");
  const lookup = typeof search.lookup === "string" ? search.lookup.slice(0, 80) : "";
  const request = `${id}:${lookup}`;
  const handled = useRef("");
  const record = useQuery({
    queryKey: [table, "linked-search", identity.member?.id, id, lookup],
    enabled: enabled && Boolean(id && identity.member),
    queryFn: async () => {
      if (table === "contacts") {
        const { data, error } = await supabase
          .from("contacts")
          .select("*,accounts(name)")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data;
      }
      if (table === "accounts") {
        const { data, error } = await supabase
          .from("accounts")
          .select("*")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase.from("leads").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    if (!id) {
      handled.current = "";
      return;
    }
    if (!enabled || !scope || record.isPending || handled.current === request) return;
    handled.current = request;
    if (record.error || !record.data || !matchesCrmOwner(scope, record.data.owner_name)) {
      toast.error("This record could not be opened in the current member view.");
      return;
    }
    open(record.data as Records[K]);
  }, [enabled, id, request, scope, record.isPending, record.error, record.data, open]);
}
