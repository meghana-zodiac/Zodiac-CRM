import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Activity, ActivityType } from "@/lib/crm";
import { useCrmIdentity } from "./use-crm-identity";
import { ownerMatches, useOwnerScope } from "./owner-filter";

/** Resolve an exact linked record through RLS, even beyond the module's first page. */
export function useLinkedActivity(type: ActivityType, open: (activity: Activity) => void) {
  const search = useRouterState({ select: (s) => s.location.search }) as { activity?: unknown };
  const id =
    typeof search.activity === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(search.activity)
      ? search.activity
      : "";
  const identity = useCrmIdentity();
  const { owner } = useOwnerScope();
  const scope = identity.isAdmin ? owner : identity.member?.display_name;
  const handled = useRef("");
  const record = useQuery({
    queryKey: ["activities", "linked", type, id],
    enabled: Boolean(id && identity.member),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("activities")
        .select("*")
        .eq("id", id)
        .eq("activity_type", type)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    if (!id) {
      handled.current = "";
      return;
    }
    if (!scope || record.isPending || handled.current === id) return;
    handled.current = id;
    if (record.error || !record.data || !ownerMatches(scope, record.data.owner_name)) {
      toast.error("This item could not be opened in the current member view.");
      return;
    }
    open(record.data);
  }, [id, scope, record.isPending, record.error, record.data, open]);
}
