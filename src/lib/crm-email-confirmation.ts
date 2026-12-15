import { supabase } from "@/integrations/supabase/client";
export type PendingCrmEmail = {
  id: string;
  recipient: string;
  relatedId?: string;
  relatedType?: string;
  confirmedAt?: string;
};
export const CRM_EMAIL_OPENED = "zodiac-crm-email-opened";
export function emailRecipient(href: string): string | null {
  try {
    if (href.startsWith("mailto:"))
      return decodeURIComponent(href.slice(7).split("?")[0] || "") || null;
    const url = new URL(href);
    if (url.protocol !== "https:" || url.hostname !== "mail.google.com") return null;
    return url.searchParams.get("to");
  } catch {
    return null;
  }
}
export function notifyCrmEmailOpened(recipient: string, relatedId?: string, relatedType?: string) {
  window.dispatchEvent(
    new CustomEvent(CRM_EMAIL_OPENED, {
      detail: {
        recipient,
        ...(relatedId ? { relatedId } : {}),
        ...(relatedType ? { relatedType } : {}),
      },
    }),
  );
}
export async function confirmCrmEmailSent(email: PendingCrmEmail, owner: string) {
  if (!email.recipient.trim() || !owner.trim() || !email.confirmedAt)
    throw new Error("The email confirmation is incomplete.");
  const { error } = await supabase.from("activities").upsert(
    {
      id: email.id,
      title: `Proposal email sent to ${email.recipient}`,
      activity_type: "Task",
      status: "Completed",
      due_date: email.confirmedAt,
      owner_name: owner,
      related_to_id: email.relatedId ?? null,
      related_to_type: email.relatedType ?? null,
      service_details: {
        source: "CRM email confirmed",
        recipient: email.recipient,
        confirmation: "user_confirmed_sent",
      },
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}
