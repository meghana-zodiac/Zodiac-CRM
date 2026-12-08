import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const extractLeadDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => z.object({ text: z.string().trim().min(1).max(12000) }).parse(data))
  .handler(async ({ context, data }) => {
    const { data: access, error } = await context.supabase.rpc("performance_access");
    if (error || access !== true) throw new Error("Approved CRM access is required.");
    const { extractWithFlint } = await import("./lead-ai-parser.server");
    return extractWithFlint(data.text, process.env["OPENROUTER_API_KEY"]);
  });
