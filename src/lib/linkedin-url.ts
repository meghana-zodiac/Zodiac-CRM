/** Restrict profile links to LinkedIn and always open them over HTTPS. */
export function linkedinUrl(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw || raw.length > 2048) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !(url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com"))
    )
      return null;
    url.protocol = "https:";
    return url.href;
  } catch {
    return null;
  }
}
export function validateLinkedInUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const result = linkedinUrl(value);
  if (!result) throw new Error("LinkedIn URL must be a valid linkedin.com link.");
  return result;
}
