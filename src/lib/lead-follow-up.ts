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
