import { useState } from "react";
import { WhatsAppPilotDeliveryControls } from "./whatsapp-pilot-delivery-controls";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Lead } from "@/lib/crm";
import { bdTeamMembersQuery } from "@/lib/poa";
import { checkWhatsAppPilotConnection } from "@/lib/aisensy-pilot.functions";
import { previewWhatsAppPilot } from "@/lib/whatsapp-pilot";

export function WhatsAppPilotPreview({
  lead,
}: {
  lead: Pick<Lead, "id" | "contact_name" | "owner_name">;
}) {
  const [open, setOpen] = useState(false);
  const checkConnection = useServerFn(checkWhatsAppPilotConnection);
  const connection = useMutation({
    mutationFn: () => checkConnection({ data: { leadId: lead.id } }),
  });
  const members = useQuery({ ...bdTeamMembersQuery(), enabled: open });
  const preview = members.isSuccess ? previewWhatsAppPilot(lead, members.data) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) connection.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          Preview WhatsApp pilot
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>WhatsApp pilot preview</DialogTitle>
          <DialogDescription>Opening this preview sends no messages.</DialogDescription>
        </DialogHeader>
        {members.isError ? <p role="alert">Couldn’t load the BD team.</p> : null}
        {members.isPending ? <p role="status">Loading the BD team…</p> : null}
        {preview && "error" in preview ? <p role="status">{preview.error}</p> : null}
        {preview && "message" in preview ? (
          <div className="space-y-3 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">HR first name</dt>
              <dd>{preview.templateParams[0]}</dd>
              <dt className="text-muted-foreground">Assigned BD</dt>
              <dd>{preview.templateParams[1]}</dd>
            </dl>
            <p className="whitespace-pre-wrap rounded-lg border bg-muted/30 p-3">
              {preview.message}
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={connection.isPending}
              onClick={() => connection.mutate()}
            >
              {connection.isPending ? "Checking setup…" : "Check AiSensy setup"}
            </Button>
            {connection.isError ? <p role="alert">Couldn’t check the AiSensy setup.</p> : null}
            {connection.data ? (
              <div role="status" className="space-y-1 text-muted-foreground">
                <p>Campaign: {connection.data.campaignName}</p>
                <p>
                  {connection.data.keyConfigured
                    ? "API key configured on the CRM server."
                    : "API key hasn’t been added to the CRM server."}
                </p>
                {"error" in connection.data ? (
                  <p>{connection.data.error}</p>
                ) : (
                  <p>
                    Request preview for mobile ending in {connection.data.destinationSuffix}:{" "}
                    {connection.data.templateParams?.join(", ")}.
                  </p>
                )}
                <p>No request was sent to AiSensy.</p>
              </div>
            ) : null}
          </div>
        ) : null}
        {open ? <WhatsAppPilotDeliveryControls leadId={lead.id} /> : null}
      </DialogContent>
    </Dialog>
  );
}
