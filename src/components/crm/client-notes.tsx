import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Account } from "@/lib/crm";
import { saveClientNotes } from "@/lib/client-notes";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
export function ClientNotes({ account, canEdit }: { account: Account; canEdit: boolean }) {
  const qc = useQueryClient();
  const [state, setState] = useState({ baseline: account.notes, draft: account.notes ?? "" });
  const { baseline, draft } = state;
  useEffect(() => {
    setState((current) =>
      current.draft === (current.baseline ?? "") && current.baseline !== account.notes
        ? { baseline: account.notes, draft: account.notes ?? "" }
        : current,
    );
  }, [account.notes]);
  const save = useMutation({
    mutationFn: (submitted: string) => saveClientNotes(account.id, baseline, submitted),
    onSuccess: async (_, submitted) => {
      await Promise.all(
        ["accounts", "activities", "proposal-shares", "performance-auto"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
      setState({ baseline: submitted || null, draft: submitted });
      toast.success("Notes saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <section className="mt-5 space-y-3">
      <label htmlFor={`client-notes-${account.id}`} className="block text-sm font-medium">
        Notes
      </label>
      <Textarea
        id={`client-notes-${account.id}`}
        rows={5}
        value={draft}
        readOnly={!canEdit}
        disabled={save.isPending}
        onChange={(e) => setState((current) => ({ ...current, draft: e.target.value }))}
      />
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {save.error.message}
        </p>
      )}
      {canEdit && (
        <Button
          size="sm"
          disabled={save.isPending || draft === (baseline ?? "")}
          onClick={() => save.mutate(draft)}
        >
          {save.isPending ? "Saving…" : "Save notes"}
        </Button>
      )}
    </section>
  );
}
