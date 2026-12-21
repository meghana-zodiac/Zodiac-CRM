import type { ExtractedLead, LeadExtraction } from "./lead-ai-parser";

const fullName = /^(?:\p{L}[\p{L}.'’-]+)(?: +\p{L}[\p{L}.'’-]+){1,3}$/u;
const phone = /^\+?\d[\d ().-]{5,}\d$/;
const email = /^([A-Z0-9._%+-]+)@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
const role =
  /\b(?:hr|human resources|procurement|purchasing|manager|director|recruiter|officer|head|lead|founder|executive|talent acquisition)\b/i;
const note = /\b(?:proposal|quote|call|picks up|prefers|follow[ -]?up|asked|send|reconnect)\b/i;
const company =
  /\b(?:logistics|packaging|hospitality|consulting|solutions|technologies|industries|consultants|labs|limited|ltd|llp|inc|corp)\.?$/i;

function inlineContact(line: string) {
  const slash = line.split(/\s+\/\s+/);
  const dash = line.split(/\s+[-–—]\s+|,\s*/);
  const [name, title, number] = slash.length === 3 ? slash : [dash[1], dash[2], dash[0]];
  if (
    (slash.length !== 3 && dash.length !== 3) ||
    !name ||
    !title ||
    !number ||
    !fullName.test(name) ||
    !role.test(title) ||
    !phone.test(number)
  )
    return;
  const digits = number.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return;
  return { contact_name: name, designation: title, phone: number, digits };
}

/** Handle unlabelled text only when multiple contact lines provide independent identities. */
export function parseUnlabelledLeadContacts(
  raw: string,
  places: string[],
): LeadExtraction | undefined {
  if (
    /^(?:company(?: name)?|organisation|organization|client name|contact(?: name| person)?|name)\s*:/im.test(
      raw,
    )
  )
    return;
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const anchors = new Map(
    lines.flatMap((line, index) => {
      const contact = inlineContact(line);
      return contact ? [[index, contact] as const] : [];
    }),
  );
  const distinctNames = new Set(
    [...anchors.values()].map((contact) => contact.contact_name.toLowerCase()),
  );
  if (distinctNames.size < 2) return;

  const leads: ExtractedLead[] = [];
  const byName = new Map<string, ExtractedLead>();
  const warnings = ["Several contacts found. Choose one; contacts are never merged automatically."];
  const [companyName, cityName, extra] = lines[0]!.split(/,\s*/);
  const city = places.find((place) => place.toLowerCase() === cityName?.toLowerCase());
  const shared =
    companyName && city && !extra && company.test(companyName)
      ? { company_name: companyName, city }
      : undefined;
  for (const anchor of anchors.values()) {
    const name = anchor.contact_name.toLowerCase();
    if (byName.has(name)) continue;
    const lead = { ...shared, contact_name: anchor.contact_name, designation: anchor.designation };
    leads.push(lead);
    byName.set(name, lead);
  }
  const phoneOwners = new Map<string, Set<string>>();
  for (const anchor of anchors.values()) {
    const owners = phoneOwners.get(anchor.digits) ?? new Set<string>();
    owners.add(anchor.contact_name.toLowerCase());
    phoneOwners.set(anchor.digits, owners);
  }
  for (const [index, line] of lines.entries()) {
    if (index === 0 && shared) continue;
    const contact = anchors.get(index);
    if (contact) {
      const lead = byName.get(contact.contact_name.toLowerCase())!;
      if (phoneOwners.get(contact.digits)?.size !== 1)
        warnings.push(`Review phone number (contact unclear): ${line}`);
      else if (!lead.phone) lead.phone = contact.phone;
      else if (lead.phone.replace(/\D/g, "") !== contact.digits) warnings.push(`Review: ${line}`);
      continue;
    }
    const local = email.exec(line)?.[1];
    if (local) {
      const matching = leads.filter(
        (lead) =>
          lead.contact_name!.toLowerCase().split(/ +/).join(".") ===
          local.toLowerCase().replace(/[_-]/g, "."),
      );
      const lead = matching.length === 1 ? matching[0] : undefined;
      if (lead && (!lead.email || lead.email.toLowerCase() === line.toLowerCase())) {
        lead.email = line;
        continue;
      }
    }
    if (!local && note.test(line) && !/\d[\d ().-]{5,}\d|@/.test(line)) {
      const words = line.toLowerCase().match(/[\p{L}.'’-]+/gu) ?? [];
      const matching = leads.filter((lead) => {
        const name = lead.contact_name!.toLowerCase().split(/ +/);
        return (
          words.some((_, i) => name.every((part, j) => words[i + j] === part)) ||
          words.includes(name.at(-1)!)
        );
      });
      if (matching.length === 1) {
        const lead = matching[0]!;
        lead.notes = lead.notes ? `${lead.notes}\n${line}` : line;
        continue;
      }
    }
    warnings.push(`Review: ${line}`);
  }
  if (leads.length > 20)
    warnings.push("Only the first 20 contacts are shown. Paste the remaining contacts separately.");
  return { leads: leads.slice(0, 20), warnings: [...new Set(warnings)] };
}
