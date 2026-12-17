import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getReviewedClientOnboardingMonths = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: access, error } = await context.supabase.rpc("performance_access");
    if (error || access !== true) throw new Error("Approved CRM access is required.");

    const { reviewedClientOnboardingMonths } = await import("./client-onboarding-months.server");
    return reviewedClientOnboardingMonths(context.supabase);
  });
