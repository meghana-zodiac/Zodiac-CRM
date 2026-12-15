import { dialNumbers, whatsappNumber } from "./phone-links";
/** A WhatsApp call button opens the contact chat; the user starts voice calling there. */
export function whatsappCallNumber(value: string, country?: string | null): string | null {
  const number = dialNumbers(value)[0];
  if (!number) return null;
  const digits = number.replace(/\D/g, "");
  const internationalCountry = country?.trim() && !/^(india|in|bharat)$/i.test(country.trim());
  if (
    internationalCountry &&
    !number.startsWith("+") &&
    !number.startsWith("00") &&
    (digits.length <= 10 || digits.startsWith("0"))
  )
    return null;
  const normalized = whatsappNumber(number);
  return /^[1-9]\d{6,14}$/.test(normalized) ? normalized : null;
}
