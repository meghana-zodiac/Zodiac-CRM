import { whatsappCallNumber } from "@/lib/whatsapp-calls";
import { cn } from "@/lib/utils";
export function WhatsAppCallButton({
  phone,
  recordId,
  recordType,
  country,
  compact = false,
  onCall,
}: {
  phone?: string | null;
  recordId?: string | undefined;
  recordType?: string | undefined;
  country?: string | null | undefined;
  compact?: boolean;
  onCall?: () => void;
}) {
  if (!phone?.trim()) return null;
  const number = whatsappCallNumber(phone, country);
  const className = cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-border px-2.5 py-2 text-xs font-medium text-primary hover:bg-emerald-50",
    compact && "size-9 p-1.5",
  );
  const content = (
    <>
      <img src="/whatsapp.svg" alt="" aria-hidden="true" className="size-4" />
      <span className={compact ? "sr-only" : undefined}>Call via WhatsApp</span>
    </>
  );
  if (!number)
    return (
      <button
        type="button"
        disabled
        className={cn(className, "opacity-50")}
        title="Add the full international phone number with country code to call via WhatsApp."
      >
        {content}
      </button>
    );
  return (
    <a
      href={`https://wa.me/${number}`}
      target="_blank"
      rel="noreferrer"
      data-crm-call-channel="whatsapp"
      data-crm-call-phone={`+${number}`}
      data-call-record-id={recordId}
      data-call-record-type={recordType}
      aria-label={`Call via WhatsApp: ${phone}`}
      title="Call via WhatsApp — tap the voice-call icon in WhatsApp. The CRM records a call attempt; duration is estimated."
      className={className}
      onClick={(event) => {
        event.stopPropagation();
        onCall?.();
      }}
    >
      {content}
    </a>
  );
}
