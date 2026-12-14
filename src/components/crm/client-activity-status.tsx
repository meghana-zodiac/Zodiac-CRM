import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CLIENT_ACTIVITY_STATUSES,
  CLIENT_ACTIVITY_STATUS_STYLE,
  isClientActivityStatus,
  type ClientActivityStatusValue,
} from "@/lib/client-activity-status";
import { saveClientActivityStatus, type ClientContract } from "@/lib/client-contracts";
import type { Account } from "@/lib/crm";

export function ClientActivityStatus({
  status,
  account,
  contract,
  canEdit = false,
}: {
  status?: string | null | undefined;
  account?: Account;
  contract?: ClientContract | undefined;
  canEdit?: boolean;
}) {
  const queryClient = useQueryClient();
  const owner = contract?.owner_name ?? account?.owner_name ?? "";
  const save = useMutation({
    mutationFn: (value: ClientActivityStatusValue) => {
      if (!account || !canEdit)
        throw new Error("Only the client owner or an administrator can change this status.");
      return saveClientActivityStatus(contract, account.id, owner, value);
    },
    onSuccess: async (saved) => {
      queryClient.setQueryData<ClientContract[]>(["client-contracts"], (current = []) =>
        current.some((row) => row.id === saved.id)
          ? current.map((row) => (row.id === saved.id ? saved : row))
          : [...current, saved],
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["client-contracts"] }),
        queryClient.invalidateQueries({ queryKey: ["client-contract-history"] }),
      ]);
      toast.success("Client status updated");
    },
    onError: (error: Error) => {
      toast.error(error.message);
      void queryClient.invalidateQueries({ queryKey: ["client-contracts"] });
    },
  });
  const shown = save.isPending ? save.variables : status;
  const color =
    shown && isClientActivityStatus(shown)
      ? CLIENT_ACTIVITY_STATUS_STYLE[shown]
      : "border-border bg-muted text-muted-foreground";
  if (!account || !canEdit)
    return (
      <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${color}`}>
        {status || "Status not set"}
      </span>
    );
  return (
    <span
      className="inline-flex shrink-0"
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Select
        value={shown && isClientActivityStatus(shown) ? shown : ""}
        disabled={save.isPending || !owner.trim()}
        onValueChange={(value) => {
          if (isClientActivityStatus(value) && value !== status) save.mutate(value);
        }}
      >
        <SelectTrigger
          aria-label={`Client activity status for ${account.name}`}
          title={
            !owner.trim()
              ? "Assign a BD owner before changing client status."
              : "Change client activity status"
          }
          className={`h-7 w-auto min-w-[110px] gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${color}`}
        >
          <SelectValue placeholder="Status not set" />
        </SelectTrigger>
        <SelectContent onClick={(event) => event.stopPropagation()}>
          {CLIENT_ACTIVITY_STATUSES.map((value) => (
            <SelectItem key={value} value={value}>
              <span className={`rounded px-1.5 py-0.5 ${CLIENT_ACTIVITY_STATUS_STYLE[value]}`}>
                {value}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </span>
  );
}
