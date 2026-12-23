import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { whatsappPilotDelivery } from "@/lib/aisensy-pilot.functions";

type ControlAction = "pause" | "resume" | "opt_out" | "send_internal";

const sendResults = {
  accepted: "AiSensy accepted the test request. Check the campaign for delivery.",
  uncertain: "The result is uncertain. Check AiSensy before trying again.",
  duplicate: "A test attempt already exists for this number and campaign.",
  opted_out: "This number has opted out.",
  paused: "The pilot is paused.",
  disabled: "Sending is disabled.",
  not_configured: "The selected test lead or API key is missing.",
  invalid_destination: "The lead needs one unambiguous phone number with a country code.",
};

export function WhatsAppPilotDeliveryControls({ leadId }: { leadId: string }) {
  const call = useServerFn(whatsappPilotDelivery);
  const queryClient = useQueryClient();
  const queryKey = ["whatsapp-pilot-delivery", leadId];
  const state = useQuery({ queryKey, queryFn: () => call({ data: { action: "status", leadId } }) });
  const change = useMutation({
    mutationFn: (action: ControlAction) => call({ data: { action, leadId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["whatsapp-pilot-delivery"] }),
  });
  const current = state.data?.status === "snapshot" ? state.data : null;
  const outcome = change.data?.status;
  const feedback =
    outcome && outcome in sendResults ? sendResults[outcome as keyof typeof sendResults] : null;

  return (
    <section aria-label="Pilot sending controls" className="space-y-2 border-t pt-3 text-sm">
      {state.isError ? (
        <p role="status">Sending controls are unavailable on this deployment.</p>
      ) : null}
      {state.isPending ? <p role="status">Loading sending controls…</p> : null}
      {current ? (
        <>
          <p>
            {current.paused ? "Pilot paused." : "Pilot unpaused."}{" "}
            {current.sendingEnabled ? "Internal tests enabled." : "Sending disabled."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={change.isPending}
              onClick={() => change.mutate(current.paused ? "resume" : "pause")}
            >
              {current.paused ? "Resume pilot" : "Pause pilot"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={current.optedOut || !current.canRecordOptOut || change.isPending}
              onClick={() => {
                if (window.confirm("Record a WhatsApp opt-out for this lead’s number?"))
                  change.mutate("opt_out");
              }}
            >
              {current.optedOut ? "Opt-out recorded" : "Record opt-out"}
            </Button>
          </div>
          {current.testTarget ? (
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {current.testTarget.name} · number ending in {current.testTarget.suffix}
              </span>
              <Button
                type="button"
                size="sm"
                disabled={
                  current.paused || current.optedOut || !current.sendingEnabled || change.isPending
                }
                onClick={() => {
                  if (
                    window.confirm(
                      "Send one WhatsApp message to the configured internal test lead?",
                    )
                  )
                    change.mutate("send_internal");
                }}
              >
                Send internal test
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
      {change.isError ? (
        <p role="alert">
          The action could not be confirmed. Check the pilot status before retrying.
        </p>
      ) : null}
      {feedback ? <p role="status">{feedback}</p> : null}
    </section>
  );
}
