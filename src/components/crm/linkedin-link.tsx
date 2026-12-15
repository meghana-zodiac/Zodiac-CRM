import { linkedinUrl } from "@/lib/linkedin-url";
export function LinkedInLink({ value }: { value?: string | null | undefined }) {
  const href = linkedinUrl(value);
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      className="break-all text-sm text-primary underline underline-offset-2"
      title={href}
    >
      {href.replace(/^https:\/\/(www\.)?/, "")}
    </a>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}
