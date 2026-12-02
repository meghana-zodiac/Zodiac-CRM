import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  agreementDraft,
  parseAgreementPaste,
  mergeAgreementDetails,
} from "@/lib/agreement-details";
import { saveClientContract, type ClientContract } from "@/lib/client-contracts";
import { AgreementForm } from "./agreement-form";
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
export function AgreementEditor({
  accountId,
  name,
  contract,
  owner,
  onClose,
}: {
  accountId: string;
  name: string;
  contract?: ClientContract | undefined;
  owner: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(() =>
    agreementDraft(contract?.agreement_details, contract?.terms),
  );
  const [recruiter, setRecruiter] = useState(contract?.recruiter ?? "");
  const [paste, setPaste] = useState("");
  const [review, setReview] = useState<string[]>([]);
  const save = useMutation({
    mutationFn: () =>
      saveClientContract(contract, accountId, owner, {
        recruiter: recruiter.trim() || null,
        agreement_details: mergeAgreementDetails(contract?.agreement_details, draft),
      }),
    onSuccess: async () => {
      await Promise.all(
        ["client-contracts", "client-contract-history"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast.success("Contract details saved");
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{contract ? "Edit Contract Details" : "Add Contract Details"}</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <fieldset disabled={save.isPending} className="space-y-4">
            <details className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">
                Paste agreement details (optional)
              </summary>
              <Textarea
                aria-label="Paste agreement details"
                className="mt-3"
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                placeholder="Agreement date: DD.MM.YYYY"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={!paste.trim()}
                onClick={() => {
                  const result = parseAgreementPaste(paste, draft);
                  setDraft(result.draft);
                  if (result.recruiter && (!recruiter || result.recruiter === recruiter))
                    setRecruiter(result.recruiter);
                  setReview(
                    result.recruiter && recruiter && result.recruiter !== recruiter
                      ? [
                          ...result.review,
                          `Assigned recruiter: ${result.recruiter} (existing value kept; review manually)`,
                        ]
                      : result.review,
                  );
                }}
              >
                Sort into fields
              </Button>
              {review.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                  {review.map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ul>
              )}
            </details>
            <label className="block space-y-1 text-sm">
              Assigned recruiter
              <Input value={recruiter} onChange={(e) => setRecruiter(e.target.value)} />
            </label>
            <AgreementForm value={draft} onChange={setDraft} />
          </fieldset>
          {save.error && (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
