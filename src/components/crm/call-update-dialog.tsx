import { CALL_STATUSES, CALL_STATUS_STYLE, isCallStatus } from "@/lib/call-status";
import { readCallDrafts, writeCallDraft, removeCallDraft } from "@/lib/call-drafts";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { callDetails, detailText, saveCallUpdates, type ReviewCall } from "@/lib/call-updates";

const nextActions = [
  "Call Again",
  "Send Proposal",
  "Send Email",
  "Schedule Meeting",
  "Close / No Action",
];

function localDateTime(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function CallUpdateDialog({ call, onClose }: { call: ReviewCall; onClose: () => void }) {
  const queryClient = useQueryClient();
  const followUpInput = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState(() => detailText(call.activity, "outcome") || "");
  const [isFollowUp, setIsFollowUp] = useState(
    () => callDetails(call.activity?.service_details ?? null)["is_follow_up"] === true,
  );
  const [notes, setNotes] = useState(call.activity?.notes ?? "");
  const [nextAction, setNextAction] = useState(
    () => detailText(call.activity, "next_action") || "Call Again",
  );
  const [priority, setPriority] = useState(() => detailText(call.activity, "priority") || "Medium");
  const [followUpAt, setFollowUpAt] = useState(() =>
    localDateTime(detailText(call.activity, "follow_up_at")),
  );
  const [followUpId] = useState(() => crypto.randomUUID());
  const [draftCall, setDraftCall] = useState(call);
  const [draftUser, setDraftUser] = useState("");
  const [draftReady, setDraftReady] = useState(false);
  const [draftUnavailable, setDraftUnavailable] = useState(false);
  const [draftFollowUpId, setDraftFollowUpId] = useState<string>(followUpId);
  useEffect(() => {
    let active = true;
    void supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        if (!data.user) {
          setDraftUnavailable(true);
          setDraftReady(true);
          return;
        }
        const userId = data.user.id;
        const draft = readCallDrafts(userId).find((d) => d.call.id === call.id);
        if (draft) {
          setDraftCall({ ...draft.call, ...call });
          setOutcome(draft.input.outcome);
          setNotes(draft.input.notes);
          setNextAction(draft.input.nextAction);
          setPriority(draft.input.priority);
          setFollowUpAt(draft.input.followUpAt);
          setIsFollowUp(Boolean(draft.input.isFollowUp));
          setDraftFollowUpId(draft.input.followUpId);
        }
        setDraftUser(userId);
        setDraftReady(true);
      })
      .catch(() => {
        if (active) {
          setDraftUnavailable(true);
          setDraftReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, [call.id]);
  useEffect(() => {
    if (!draftReady) return;
    setDraftUnavailable(
      !writeCallDraft(draftUser, draftCall, {
        outcome,
        notes,
        nextAction,
        priority,
        followUpAt,
        followUpId: draftFollowUpId,
        isFollowUp,
      }),
    );
  }, [
    draftReady,
    draftUser,
    draftCall,
    outcome,
    notes,
    nextAction,
    priority,
    followUpAt,
    draftFollowUpId,
    isFollowUp,
  ]);
  const save = useMutation({
    mutationFn: () =>
      saveCallUpdates(draftCall, {
        outcome,
        notes,
        nextAction,
        priority,
        followUpAt,
        followUpId: draftFollowUpId,
        isFollowUp,
      }),
    onSuccess: () => {
      removeCallDraft(draftUser, call.id);
      for (const key of [
        "call-logs",
        "call-log-updates",
        "activities",
        "performance-auto",
        "leads",
      ]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast.success("Call updates saved");
      onClose();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const inputClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add call updates</DialogTitle>
          <DialogDescription>
            {call.phone} is already in the automatic call log. Add optional notes, an outcome or a
            follow-up. Returning to the CRM does not confirm a connection or actual talk time.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
          className="space-y-4"
        >
          {draftUnavailable ? (
            <p role="alert" className="text-sm text-amber-800">
              This browser could not keep a draft. Keep this form open until you save.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Unfinished updates are kept on this device until saved or discarded.
            </p>
          )}
          <fieldset disabled={save.isPending || !draftReady} className="space-y-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(isFollowUp)}
                onChange={(e) => setIsFollowUp(e.target.checked)}
              />
              This was a follow-up call
            </label>
            <div className="space-y-1.5">
              <Label htmlFor="call-update-outcome">Call outcome</Label>
              <select
                id="call-update-outcome"
                className={`${inputClass} ${isCallStatus(outcome) ? CALL_STATUS_STYLE[outcome].pill : ""}`}
                value={outcome}
                onChange={(event) => {
                  setOutcome(event.target.value);
                  if (event.target.value === "Follow-up Required") {
                    requestAnimationFrame(() => followUpInput.current?.focus());
                  }
                }}
              >
                <option value="">Select status</option>
                {outcome && !isCallStatus(outcome) ? (
                  <option value={outcome} disabled>
                    {outcome} (saved previously)
                  </option>
                ) : null}
                {CALL_STATUSES.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="call-update-notes">Discussion notes</Label>
              <Textarea
                id="call-update-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="What was discussed?"
                rows={4}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="call-update-action">Next action</Label>
                <select
                  id="call-update-action"
                  className={inputClass}
                  value={nextAction}
                  onChange={(event) => setNextAction(event.target.value)}
                >
                  {nextActions.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="call-update-priority">Priority</Label>
                <select
                  id="call-update-priority"
                  className={inputClass}
                  value={priority}
                  onChange={(event) => setPriority(event.target.value)}
                >
                  {["Low", "Medium", "High"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </div>
            </div>
            <div
              className={
                outcome === "Follow-up Required"
                  ? "space-y-2 rounded-lg border border-amber-300 bg-amber-50/50 p-3"
                  : "space-y-1.5"
              }
            >
              {outcome === "Follow-up Required" && (
                <p className="font-medium text-sm">Follow-up task</p>
              )}
              <Label htmlFor="call-update-followup">
                Follow-up date and time
                {outcome === "Follow-up Required" ? " (required)" : " (optional)"}
              </Label>
              <Input
                id="call-update-followup"
                ref={followUpInput}
                required={outcome === "Follow-up Required"}
                type="datetime-local"
                value={followUpAt}
                onChange={(event) => setFollowUpAt(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {outcome === "Follow-up Required"
                  ? "Saving creates a linked task under Tasks, with these notes and priority. The CRM will show a reminder pop-up when it is due."
                  : "Clearing this date keeps any existing task. Manage saved tasks from Tasks."}
              </p>
            </div>
          </fieldset>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => {
                removeCallDraft(draftUser, call.id);
                onClose();
              }}
            >
              Discard draft
            </Button>
            <Button type="submit" disabled={save.isPending || !draftReady}>
              {save.isPending ? "Saving…" : followUpAt ? "Save updates & task" : "Save updates"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
