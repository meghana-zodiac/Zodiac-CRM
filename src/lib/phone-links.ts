/** WhatsApp requires the international digits without the leading plus sign. */
export function whatsappNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  // Explicit international numbers must never receive an extra Indian prefix.
  if (value.trim().startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  return digits.length === 10
    ? `91${digits}`
    : digits.length === 11 && digits.startsWith("0")
      ? `91${digits.slice(1)}`
      : digits;
}

/** Extract dialable numbers without changing the stored contact text. */
export function dialNumbers(value: string | null | undefined): string[] {
  if (!value) return [];
  const numbers = value.split(/[\n,;/|]+/).flatMap((part) => {
    const base = part.split(/\b(?:ext(?:ension)?\.?|x)\s*[:.=]?/i)[0] ?? "";
    return (base.match(/\+?\d[\d\s().-]*\d/g) ?? [])
      .map((number) => {
        const digits = number.replace(/\D/g, "");
        return digits.length >= 7 && digits.length <= 15
          ? `${number.trim().startsWith("+") ? "+" : ""}${digits}`
          : "";
      })
      .filter(Boolean);
  });
  return [...new Set(numbers)];
}
export function telephoneUrl(value: string | null | undefined): string | undefined {
  const number = dialNumbers(value)[0];
  return number ? `tel:${number}` : undefined;
}
