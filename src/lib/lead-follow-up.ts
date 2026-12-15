import { supabase } from "@/integrations/supabase/client";
import type { Lead } from "./crm";
import type { FieldDef } from "@/components/crm/record-dialog";
export const LEAD_FOLLOW_UP_FIELDS: FieldDef[] = [
  { name: "title", label: "Subject", required: true, span: 2 },
  { name: "due_date", label: "Follow-up date & time", type: "datetime", required: true },
  { name: "reminder_at", label: "Reminder", type: "datetime" },
  {
    name: "priority",
    label: "Priority",
    type: "select",
    defaultValue: "Medium",
    options: ["Low", "Medium", "High"].map((value) => ({ value, label: value })),
  },
  { name: "notes", label: "Notes", type: "textarea", span: 2 },
];
export function leadFollowUpValues(lead: Lead) {
  return {
    activity_type: "Task",
    status: "Pending",
    owner_name: lead.owner_name,
    related_to_type: "Corporate Lead",
    related_to_id: lead.id,
    service_details: {
      contact_name: lead.contact_name,
      contact_phone: lead.phone,
      contact_phone_2: lead.phone_2,
      contact_landline: lead.landline,
      contact_email: lead.email,
      contact_email_2: lead.email_2,
    },
  };
}

/** Reopen the most recent pending follow-up instead of creating a duplicate. */
export async function findPendingLeadFollowUp(leadId: string) {
  const { data, error } = await supabase
    .from("activities")
    .select("*")
    .in("related_to_type", ["Corporate Lead", "Lead"])
    .eq("related_to_id", leadId)
    .eq("activity_type", "Task")
    .neq("status", "Completed")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not check existing follow-up tasks: ${error.message}`);
  return (
    (data ?? []).find((task) => {
      const title = task.title.toLowerCase();
      const details = task.service_details;
      const source =
        details && typeof details === "object" && !Array.isArray(details)
          ? details["source"]
          : null;
      return (
        title.startsWith("follow up:") ||
        title.startsWith("call back:") ||
        source === "Call follow-up" ||
        source === "CRM note follow-up"
      );
    }) ?? null
  );
}
