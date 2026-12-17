import { useEffect, useRef } from "react";
import { Phone } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WhatsAppCallButton } from "./whatsapp-call-button";
import type { CallChoice } from "@/lib/call-logging";
export function CallMethodDialog({ choice, onClose }: { choice: CallChoice; onClose: () => void }) {
  const optionSelected = useRef(false);

  useEffect(() => {
    const closeAfterLeaving = () => {
      if (optionSelected.current && document.visibilityState === "hidden") onClose();
    };

    document.addEventListener("visibilitychange", closeAfterLeaving);
    return () => document.removeEventListener("visibilitychange", closeAfterLeaving);
  }, [onClose]);

  // Keep native links mounted until the browser has handed off to the dialer or WhatsApp.
  const selectOption = () => {
    optionSelected.current = true;
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>How would you like to call?</DialogTitle>
          <DialogDescription>{choice.phone}</DialogDescription>
        </DialogHeader>
        <div
          className="flex flex-wrap gap-3"
          data-call-record-id={choice.relatedId}
          data-call-record-type={choice.relatedType}
        >
          <a
            href={`tel:${choice.phone}`}
            data-crm-call-direct="true"
            className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-primary hover:bg-muted"
            onClick={selectOption}
          >
            <Phone className="size-4" />
            Regular phone call
          </a>
          <WhatsAppCallButton
            phone={choice.phone}
            recordId={choice.relatedId}
            recordType={choice.relatedType}
            country={choice.country}
            onCall={selectOption}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          For WhatsApp, tap the voice-call icon after the chat opens. A call is logged only after
          you choose an option.
        </p>
      </DialogContent>
    </Dialog>
  );
}
