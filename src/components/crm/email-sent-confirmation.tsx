import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCrmIdentity } from "./use-crm-identity";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CRM_EMAIL_OPENED,
  confirmCrmEmailSent,
  emailRecipient,
  type PendingCrmEmail,
} from "@/lib/crm-email-confirmation";
export function EmailSentConfirmation() {
  const { member } = useCrmIdentity();
  const qc = useQueryClient();
  const [queue, setQueue] = useState<PendingCrmEmail[]>([]);
  const pending = useRef<PendingCrmEmail[]>([]);
  const [returned, setReturned] = useState(false);
  const storageKey = `zodiac-crm.email-confirmations.${member?.id ?? "signed-out"}`;
  const persist = (rows: PendingCrmEmail[]) => {
    pending.current = rows;
    setQueue(rows);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(rows));
    } catch {
      /* Keep the in-memory confirmation available. */
    }
  };
  useEffect(() => {
    if (!member) {
      pending.current = [];
      setQueue([]);
      return;
    }
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
      const rows = Array.isArray(stored)
        ? stored
            .filter(
              (r): r is PendingCrmEmail =>
                r && typeof r.id === "string" && typeof r.recipient === "string",
            )
            .slice(0, 20)
        : [];
      pending.current = rows;
      setQueue(rows);
      setReturned(rows.length > 0);
    } catch {
      pending.current = [];
      setQueue([]);
    }
    const add = (entry: Omit<PendingCrmEmail, "id">) => {
      const rows = [...pending.current, { ...entry, id: crypto.randomUUID() }];
      pending.current = rows;
      setQueue(rows);
      setReturned(false);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(rows));
      } catch {
        /* In-memory fallback. */
      }
    };
    const clicked = (event: MouseEvent) => {
      if (event.button !== 0) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!anchor) return;
      const recipient = emailRecipient(anchor.getAttribute("href") || "");
      if (!recipient) return;
      const record = anchor.closest("[data-call-record-id]");
      const relatedId = record?.getAttribute("data-call-record-id");
      const relatedType = record?.getAttribute("data-call-record-type");
      add({
        recipient,
        ...(relatedId ? { relatedId } : {}),
        ...(relatedType ? { relatedType } : {}),
      });
    };
    const opened = (event: Event) =>
      add((event as CustomEvent<Omit<PendingCrmEmail, "id">>).detail);
    const back = () => {
      if (document.visibilityState !== "hidden" && pending.current.length) setReturned(true);
    };
    document.addEventListener("click", clicked, true);
    window.addEventListener(CRM_EMAIL_OPENED, opened);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      document.removeEventListener("click", clicked, true);
      window.removeEventListener(CRM_EMAIL_OPENED, opened);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, [member?.id, storageKey]);
  const email = queue[0];
  const save = useMutation({
    mutationFn: async () => {
      if (!email || !member) throw new Error("Sign in to confirm this email.");
      const confirmed = { ...email, confirmedAt: email.confirmedAt ?? new Date().toISOString() };
      persist([confirmed, ...pending.current.slice(1)]);
      await confirmCrmEmailSent(confirmed, member.display_name);
    },
    onSuccess: () => {
      persist(pending.current.slice(1));
      void qc.invalidateQueries({ queryKey: ["activities"] });
      void qc.invalidateQueries({ queryKey: ["performance-auto"] });
      toast.success("Email sent recorded under proposals shared");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <Dialog
      open={Boolean(member && email && returned)}
      onOpenChange={(open) => {
        if (!open && !save.isPending) setReturned(false);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Did you send the email?</DialogTitle>
          <DialogDescription>
            {email?.recipient}. Confirm only after pressing Send in Gmail. Cancelled or unsent
            drafts are not counted.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            disabled={save.isPending}
            onClick={() => persist(pending.current.slice(1))}
          >
            Not sent
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Saving…" : "Email sent"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
