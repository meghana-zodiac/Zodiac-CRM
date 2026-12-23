import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { previewWhatsAppPilot } from "@/lib/whatsapp-pilot";

export function WhatsAppPilotPreview({
  lead,
}: {
  lead: Pick<Lead, "contact_name" | "owner_name">;
}) {
  const [open, setOpen] = useState(false);
  const members = useQuery({ ...bdTeamMembersQuery(), enabled: open });
  const preview = members.isSuccess ? previewWhatsAppPilot(lead, members.data) : null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          Preview WhatsApp pilot
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>WhatsApp pilot preview</DialogTitle>
          <DialogDescription>Preview only. No message will be sent.</DialogDescription>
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
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
