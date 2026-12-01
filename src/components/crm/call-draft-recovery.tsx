import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { readCallDrafts, removeCallDraft, type CallDraft } from "@/lib/call-drafts";
import { callUpdatesQuery, type ReviewCall } from "@/lib/call-updates";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function CallDraftRecovery({ onResume }: { onResume: (call: ReviewCall) => void }) {
  const [userId, setUserId] = useState("");
  const [drafts, setDrafts] = useState<CallDraft[]>([]);
  const queryClient = useQueryClient();
  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setUserId(data.user?.id ?? "");
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUserId(session?.user.id ?? "");
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    const refresh = () => setDrafts(readCallDrafts(userId));
    refresh();
    window.addEventListener("zodiac-call-drafts", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("zodiac-call-drafts", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [userId]);
  if (!userId || !drafts.length) return null;
  const first = drafts[0]!;
  const resume = async () => {
    try {
      // Verify the current identity and fetch saved activity before merging a local draft.
      const { data } = await supabase.auth.getUser();
      if (data.user?.id !== userId) return;
      const activities = await queryClient.fetchQuery(callUpdatesQuery());
      const activity = activities.find(
        (a) =>
          a.id === first.call.id ||
          (a.service_details as Record<string, unknown> | null)?.["call_log_id"] === first.call.id,
      );
      onResume({ ...first.call, ...(activity ? { activity } : {}) });
    } catch {
      toast.error("Could not load this call. Your draft is kept; please retry.");
    }
  };
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm"
      role="status"
    >
      <span>
        {drafts.length === 1
          ? "Unfinished call update"
          : `${drafts.length} unfinished call updates`}{" "}
        · {first.call.phone}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => void resume()}>
          Resume update
        </Button>
        <Button size="sm" variant="ghost" onClick={() => removeCallDraft(userId, first.call.id)}>
          Discard draft
        </Button>
      </div>
    </div>
  );
}
