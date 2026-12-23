import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requirePrimaryAdmin } from "./crm-admin.server";
import { getCampaignDestination } from "./aisensy-pilot.server";
import { internalTestTarget, sendAiSensyInternalTest } from "./aisensy-delivery.server";

type PilotArgs = {
  p_action: "status" | "set_pause" | "opt_out" | "reserve" | "finish";
  p_actor: string;
  p_destination?: string;
  p_paused?: boolean;
  p_attempt_id?: string;
  p_accepted?: boolean;
};

type PilotDatabase = {
  public: {
    Tables: Record<never, never>;
    Views: Record<never, never>;
    Functions: { manage_whatsapp_pilot: { Args: PilotArgs; Returns: unknown } };
  };
};

const snapshot = z.object({ status: z.literal("ok"), paused: z.boolean(), optedOut: z.boolean() });
const reservation = z.discriminatedUnion("status", [
  z.object({ status: z.literal("duplicate") }),
  z.object({ status: z.literal("paused") }),
  z.object({ status: z.literal("opted_out") }),
  z.object({ status: z.literal("reserved"), attemptId: z.string().uuid() }),
]);

export async function manageAiSensyDelivery(
  userId: string,
  input: { action: "status" | "pause" | "resume" | "opt_out" | "send_internal"; leadId: string },
) {
  const admin = await requirePrimaryAdmin(userId);
  const pilot = admin as unknown as SupabaseClient<PilotDatabase>;
  const run = async (args: Omit<PilotArgs, "p_actor">) => {
    const { data, error } = await pilot.rpc("manage_whatsapp_pilot", { ...args, p_actor: userId });
    if (error) throw new Error("WhatsApp pilot sending controls are unavailable.");
    return data;
  };

  const settings = {
    enabled: process.env["AISENSY_PILOT_INTERNAL_SEND_ENABLED"] === "true",
    apiKey: process.env["AISENSY_CAMPAIGN_API_KEY"],
    contactId: process.env["AISENSY_PILOT_TEST_CONTACT_ID"]?.trim(),
    destination: process.env["AISENSY_PILOT_TEST_DESTINATION"],
  };

  if (input.action === "pause" || input.action === "resume") {
    await run({ p_action: "set_pause", p_paused: input.action === "pause" });
    return { status: "updated" } as const;
  }

  if (input.action === "send_internal" && !settings.enabled) {
    return { status: "disabled" } as const;
  }

  if (input.action === "send_internal" || input.action === "status") {
    const testContact =
      settings.contactId && z.string().uuid().safeParse(settings.contactId).success
        ? await admin
            .from("contacts")
            .select("id,first_name,last_name,phone,owner_name")
            .eq("id", settings.contactId)
            .maybeSingle()
        : null;
    if (testContact?.error) throw new Error("Couldn’t load the internal test contact.");
    const target = testContact?.data ? internalTestTarget(testContact.data, settings) : null;

    if (input.action === "send_internal") {
      if (!testContact?.data || !target) return { status: "not_configured" } as const;
      return sendAiSensyInternalTest(testContact.data, settings, {
        reserve: async (destination) =>
          reservation.parse(await run({ p_action: "reserve", p_destination: destination })),
        finish: async (attemptId, accepted) => {
          await run({ p_action: "finish", p_attempt_id: attemptId, p_accepted: accepted });
        },
      });
    }

    const { data: lead, error } = await admin
      .from("leads")
      .select("phone,phone_2,country")
      .eq("id", input.leadId)
      .maybeSingle();
    if (error || !lead) throw new Error("Couldn’t load the selected lead.");
    const destination = getCampaignDestination(lead);
    const current = snapshot.parse(await run({ p_action: "status", p_destination: destination }));
    return {
      status: "snapshot",
      paused: current.paused,
      optedOut: current.optedOut,
      canRecordOptOut: Boolean(destination),
      sendingEnabled: settings.enabled,
      testTarget:
        target && settings.apiKey?.trim()
          ? { name: target.userName, suffix: target.destination.slice(-4) }
          : null,
    } as const;
  }

  const { data: lead, error } = await admin
    .from("leads")
    .select("phone,phone_2,country")
    .eq("id", input.leadId)
    .maybeSingle();
  if (error || !lead) throw new Error("Couldn’t load the selected lead.");
  const destination = getCampaignDestination(lead);
  if (!destination) return { status: "invalid_destination" } as const;
  await run({ p_action: "opt_out", p_destination: destination });
  return { status: "updated" } as const;
}
