import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { performanceToday } from "@/lib/performance";
import type { Lead } from "@/lib/crm";
export function ConvertLeadButton({ lead }: { lead: Lead }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(performanceToday);
  const qc = useQueryClient();
  const convert = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("convert_lead_to_client", {
        p_lead: lead.id,
        p_onboarded: date,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      for (const key of ["leads", "accounts", "contacts", "performance-auto"])
        qc.invalidateQueries({ queryKey: [key] });
      setOpen(false);
      toast.success(
        "Client linked and onboarding recorded. HR contacts are grouped under the company.",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={Boolean(lead.converted_account_id)}
        onClick={() => setOpen(true)}
      >
        {lead.converted_account_id ? "Client linked" : "Convert to client"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convert {lead.company_name} to a client</DialogTitle>
            <DialogDescription>
              Keep the BD owner and group this company's HR contacts under one client. An existing
              exact company match is reused.
            </DialogDescription>
          </DialogHeader>
          <label className="space-y-2 text-sm">
            Confirmed onboarding date
            <Input
              type="date"
              max={performanceToday()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Use the original date if onboarding happened earlier. Converting the same company again
            does not create another onboarding count.
          </p>
          <Button disabled={!date || convert.isPending} onClick={() => convert.mutate()}>
            {convert.isPending ? "Converting…" : "Confirm conversion"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
