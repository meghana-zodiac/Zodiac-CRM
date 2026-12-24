import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const checkWhatsAppPilotConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => z.object({ leadId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { requirePrimaryAdmin } = await import("./crm-admin.server");
    await requirePrimaryAdmin(context.userId);

    const [lead, members] = await Promise.all([
      context.supabase
        .from("leads")
        .select("contact_name,owner_name,phone,phone_2,country")
        .eq("id", data.leadId)
        .maybeSingle(),
      context.supabase
        .from("bd_team_members")
        .select("display_name,access_role,access_status,active")
        .eq("active", true)
        .eq("access_status", "approved")
        .eq("access_role", "bd_member"),
    ]);
    if (lead.error || !lead.data || members.error) {
      throw new Error("Couldn’t load the lead and its BD assignment.");
    }
    const { checkAiSensyPilot } = await import("./aisensy-pilot.server");
    return checkAiSensyPilot(lead.data, members.data, process.env["AISENSY_CAMPAIGN_API_KEY"]);
  });

export const whatsappPilotDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) =>
    z
      .object({
        leadId: z.string().uuid(),
        action: z.enum(["status", "pause", "resume", "opt_out", "send_internal"]),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { manageAiSensyDelivery } = await import("./aisensy-delivery-control.server");
    return manageAiSensyDelivery(context.userId, data);
  });
