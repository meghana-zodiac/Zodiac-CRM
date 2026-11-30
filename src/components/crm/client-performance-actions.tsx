import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { performanceToday } from "@/lib/performance";
import { proposalNeedsReview } from "@/lib/proposal-history";
import type { Account } from "@/lib/crm";
export function ClientPerformanceActions({
  account,
  canEdit,
}: {
  account: Account;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const [proposalDate, setProposalDate] = useState(performanceToday);
  const [onboardingDate, setOnboardingDate] = useState(account.onboarded_on ?? "");
  const shares = useQuery({
    queryKey: ["proposal-shares", account.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposal_shares")
        .select("*")
        .eq("account_id", account.id)
        .order("shared_on", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async (kind: "proposal" | "onboarding") => {
      if (kind === "proposal") {
        const { error } = await supabase.rpc("record_proposal_share", {
          p_account: account.id,
          p_date: proposalDate,
        });
        if (error) throw error;
      } else {
        if (!onboardingDate) throw new Error("Choose the actual onboarding date.");
        const { error, data } = await supabase
          .from("accounts")
          .update({ onboarded_on: onboardingDate })
          .eq("id", account.id)
          .select("id")
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("Client could not be updated.");
      }
    },
    onSuccess: (_, kind) => {
      for (const key of ["accounts", "proposal-shares", "performance-auto"])
        qc.invalidateQueries({ queryKey: [key] });
      toast.success(
        kind === "proposal" ? "Proposal shared date recorded" : "Onboarding date recorded",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <section className="my-4 space-y-4 rounded-xl border border-border bg-muted/20 p-4">
      <h3 className="text-sm font-semibold">Performance tracking</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="text-sm" htmlFor={`proposal-${account.id}`}>
            Proposal shared on
          </label>
          <Input
            id={`proposal-${account.id}`}
            type="date"
            max={performanceToday()}
            value={proposalDate}
            disabled={!canEdit}
            onChange={(e) => setProposalDate(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!canEdit || !proposalDate || save.isPending}
            onClick={() => save.mutate("proposal")}
          >
            Mark proposal shared
          </Button>
          <p className="text-xs text-muted-foreground">
            {shares.error
              ? "Proposal history could not load."
              : shares.isPending
                ? "Loading history…"
                : `${shares.data?.length ?? 0} dated entries · ${(shares.data ?? [])
                    .slice(0, 3)
                    .map((s) => s.shared_on)
                    .join(", ")}`}
          </p>
          {proposalNeedsReview(account.notes ?? "") && (
            <p className="text-xs text-brand-accent">
              A sent/shared proposal in the remarks has no recognised date. Add a clear date or
              record it here.
            </p>
          )}
        </div>
        <div className="space-y-2">
          <label className="text-sm" htmlFor={`onboard-${account.id}`}>
            Confirmed onboarding date
          </label>
          <Input
            id={`onboard-${account.id}`}
            type="date"
            max={performanceToday()}
            value={onboardingDate}
            disabled={!canEdit}
            onChange={(e) => setOnboardingDate(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!canEdit || !onboardingDate || save.isPending}
            onClick={() => save.mutate("onboarding")}
          >
            {account.onboarded_on ? "Update onboarding date" : "Confirm client onboarded"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Use the original date for historical clients. Contact edits never count as onboarding.
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Clearly dated “Proposal sent/shared” entries in company remarks are also counted
        automatically. The same company/date counts once.
      </p>
    </section>
  );
}
