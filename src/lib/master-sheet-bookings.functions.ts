import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const loadMasterSheetBookings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requirePrimaryAdmin } = await import("./crm-admin.server");
    await requirePrimaryAdmin(context.userId);
    const { masterSheetBookings } = await import("./master-sheet-bookings.server");
    try {
      return await masterSheetBookings();
    } catch {
      throw new Error("Could not refresh bookings from the Master Sheet.");
    }
  });
