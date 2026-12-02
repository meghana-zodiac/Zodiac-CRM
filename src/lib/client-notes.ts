import { supabase } from "@/integrations/supabase/client";

export async function saveClientNotes(accountId: string, previous: string | null, notes: string) {
  const update = supabase
    .from("accounts")
    .update({ notes: notes || null })
    .eq("id", accountId);
  const request = previous === null ? update.is("notes", null) : update.eq("notes", previous);
  const { data, error } = await request.select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data)
    throw new Error("Notes changed or the client is unavailable. Your draft is still here.");
}
