import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fullName, type Activity } from "./crm";

/** Exact lookup avoids the add/edit chooser's newest-100-record limit. RLS still applies. */
export const taskLinkedRecordQuery = (task: Activity | null) =>
  queryOptions({
    queryKey: ["task-linked-record", task?.related_to_type, task?.related_to_id],
    enabled: Boolean(task?.related_to_id),
    staleTime: 60_000,
    queryFn: async () => {
      const id = task?.related_to_id;
      if (!id) return null;
      if (task.related_to_type === "Lead" || task.related_to_type === "Corporate Lead") {
        const { data, error } = await supabase
          .from("leads")
          .select("company_name,contact_name")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data ? [data.company_name, data.contact_name].filter(Boolean).join(" · ") : null;
      }
      if (task.related_to_type === "Client") {
        const { data, error } = await supabase
          .from("accounts")
          .select("name")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data?.name ?? null;
      }
      if (task.related_to_type === "Client Contact") {
        const { data, error } = await supabase
          .from("contacts")
          .select("first_name,last_name,accounts(name)")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data
          ? [data.accounts?.name, fullName(data.first_name, data.last_name)]
              .filter(Boolean)
              .join(" · ")
          : null;
      }
      if (task.related_to_type === "Training Request") {
        const { data, error } = await supabase
          .from("training_requests")
          .select("client_name,course_topic,accounts(name)")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data
          ? [data.accounts?.name || data.client_name, data.course_topic].filter(Boolean).join(" · ")
          : null;
      }
      if (task.related_to_type === "Training Batch") {
        const { data, error } = await supabase
          .from("training_batches")
          .select("batch_code,course_topic")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data ? [data.batch_code, data.course_topic].filter(Boolean).join(" · ") : null;
      }
      return null;
    },
  });
export function taskStoredValue(task: Activity, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined,
      task,
    );
}
export function hasTaskValue(value: unknown): boolean {
  return (
    value !== null &&
    value !== undefined &&
    (typeof value !== "string" || value.trim() !== "") &&
    (!Array.isArray(value) || value.length > 0)
  );
}
