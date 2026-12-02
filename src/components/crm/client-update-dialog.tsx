import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { saveClientUpdate } from "@/lib/client-updates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
export function ClientUpdateDialog({
  accountId,
  name,
  owner,
  onClose,
}: {
  accountId: string;
  name: string;
  owner: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [createdAt] = useState(() => new Date().toISOString());
  const [id] = useState(() => crypto.randomUUID());
  const [followUpId] = useState(() => crypto.randomUUID());
  const [outcome, setOutcome] = useState("");
  const [notes, setNotes] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [nextAction, setNextAction] = useState("");
  const save = useMutation({
    mutationFn: () =>
      saveClientUpdate({
        createdAt,
        id,
        followUpId,
        accountId,
        owner,
        outcome,
        notes,
        followUpAt,
        nextAction,
      }),
    onSuccess: async () => {
      await Promise.all(
        ["activities", "client-updates", "performance-auto"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast.success("Update saved");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add update</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <label className="block space-y-1 text-sm">
            Outcome
            <Input
              required
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="What happened?"
              disabled={save.isPending}
            />
          </label>
          <label className="block space-y-1 text-sm">
            Notes
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={save.isPending}
            />
          </label>
          <label className="block space-y-1 text-sm">
            Next follow-up (optional)
            <Input
              type="datetime-local"
              value={followUpAt}
              onChange={(e) => setFollowUpAt(e.target.value)}
              disabled={save.isPending}
            />
          </label>
          {followUpAt && (
            <label className="block space-y-1 text-sm">
              Next action
              <Input
                required
                value={nextAction}
                onChange={(e) => setNextAction(e.target.value)}
                disabled={save.isPending}
              />
            </label>
          )}
          {save.error && (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={save.isPending || !outcome.trim()}>
              {save.isPending ? "Saving…" : "Save update"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
