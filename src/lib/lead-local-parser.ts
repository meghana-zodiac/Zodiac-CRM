import type { ExtractedLead, LeadExtraction } from "./lead-ai-parser";
import { parseLeadPasteDetailed } from "./lead-smart-paste";
import { parseClientGroups } from "./client-group-paste";
import { CALL_STATUSES } from "./call-status";
import { extractLeadProseClauses } from "./lead-prose-clauses";
import { linkedinUrl } from "./linkedin-url";
import { parseUnlabelledLeadContacts } from "./lead-unlabelled-contacts";
import { routeNamedLeadPhones } from "./lead-named-phones";

const aliases: Record<string, keyof ExtractedLead> = {
  company: "company_name",
  "company name": "company_name",
  organisation: "company_name",
  organization: "company_name",
  "current company": "company_name",
  name: "contact_name",
  "contact name": "contact_name",
  "contact person": "contact_name",
  contact: "contact_name",
  designation: "designation",
  title: "designation",
  department: "designation",
  "job title": "designation",
  city: "city",
  location: "city",
  "current location": "city",
  country: "country",
  industry: "industry",
  sector: "industry",
  email: "email",
  "email id": "email",
  "email 1": "email",
  "email 2": "email_2",
  "secondary email": "email_2",
  "alternate email": "email_2",
  linkedin: "linkedin_url",
  "linkedin url": "linkedin_url",
  "linkedin profile": "linkedin_url",
  phone: "phone",
  mobile: "phone",
  "phone 1": "phone",
  "phone 2": "phone_2",
  "mobile 2": "phone_2",
  "alternate phone": "phone_2",
  "secondary phone": "phone_2",
  landline: "landline",
  telephone: "landline",
  board: "landline",
  priority: "priority",
  "call status": "call_status",
  "call outcome": "call_status",
  dob: "age_or_dob",
  "date of birth": "age_or_dob",
  "age or dob": "age_or_dob",
  born: "age_or_dob",
  source: "source",
  "lead source": "source",
  budget: "estimated_value",
  "estimated value": "estimated_value",
  "tentative value": "estimated_value",
  notes: "notes",
  remarks: "notes",
};
const key = (value: string) =>
  value.toLowerCase().replace(/[_-]/g, " ").replace(/\s+/g, " ").trim();
const urlToken = /(?:https?:\/\/|www\.|\blinkedin\.com\/)[^\s<>,;|]+/gi;
const alternatePhoneLabel =
  /\b(?:phone\s*2|mobile\s*2|(?:alt(?:ernate)?|secondary)(?: number| phone| mobile)?)\s*:?\s*$/i;
const noteText =
  /\b(?:follow[ -]?up|reconnect|call (?:back|again|next|on|after|in)|(?:second|next) call|try again|discuss(?:ed|ion)|needs?|requirements?|requested|asked|(?:met|spoke) at|send (?:the |a )?(?:proposal|quote|email))\b/i;
const emails = (text: string) => [
  ...new Set(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? []),
];
const company =
  /\b(?:pvt\.?\s*ltd\.?|private\s+limited|limited|ltd\.?|llp|inc\.?|corporation|corp\.?|realty|solutions|technologies|industries|consultants|labs)\.?$/i;
const role =
  /\b(?:hr|human resources|manager|vp|vice president|director|executive|recruiter|officer|head|president|founder|ceo|chro|talent acquisition)\b/i;
const action =
  /^(?:fwd|re|notes?|remarks?|needs?|met|spoke|follow|second call|call|ignore|send|please|budget|value|priority|tentative|born|dob|landline|mobile|alt|secondary)\b/i;
const places = [
  "Mumbai",
  "Pune",
  "Delhi",
  "New Delhi",
  "Bengaluru",
  "Bangalore",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Ahmedabad",
  "Gurugram",
  "Gurgaon",
  "Noida",
  "Thane",
  "Navi Mumbai",
  "Jaipur",
  "Surat",
  "Vadodara",
  "Indore",
  "Lucknow",
  "Kochi",
  "Coimbatore",
  "Nagpur",
  "Nashik",
  "Chandigarh",
  "Goa",
  "Dubai",
  "Singapore",
  "London",
];
const countries = [
  "India",
  "United Arab Emirates",
  "UAE",
  "United Kingdom",
  "UK",
  "United States",
  "USA",
  "Singapore",
  "Australia",
  "Canada",
  "Germany",
];

function birthDate(raw: string): string | undefined {
  const indian = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw.trim());
  const written = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+),?\s+(\d{4})$/i.exec(raw.trim());
  const month = written
    ? ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(
        written[2]!.slice(0, 3).toLowerCase(),
      ) + 1
    : 0;
  const iso =
    written && month
      ? `${written[3]}-${String(month).padStart(2, "0")}-${written[1]!.padStart(2, "0")}`
      : indian
        ? `${indian[3]}-${indian[2]!.padStart(2, "0")}-${indian[1]!.padStart(2, "0")}`
        : raw.trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00Z`) : new Date(NaN);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso
    ? iso
    : undefined;
}
function amount(raw: string): string | undefined {
  const match =
    /(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|lakh|lac|k)?\b/i.exec(raw);
  if (!match) return;
  const scale = /^cr/i.test(match[2] ?? "")
    ? 10000000
    : /^la/i.test(match[2] ?? "")
      ? 100000
      : match[2]?.toLowerCase() === "k"
        ? 1000
        : 1;
  const result = Number(match[1]!.replace(/,/g, "")) * scale;
  return Number.isFinite(result) && result >= 0 ? String(result) : undefined;
}

type LeadCandidates = Partial<Record<keyof ExtractedLead, string | undefined>>;

function reviewLeadFragments(chunks: string[], lead: LeadCandidates) {
  const notes: string[] = [];
  const review: string[] = [];
  const comparable = (value: string) =>
    value
      .trim()
      .replace(/[.!?]+$/, "")
      .toLowerCase()
      .replace(/\s+/g, " ");
  const mapped = Object.values(lead).flatMap((value) => (value ? [comparable(value)] : []));
  const mappedPhones = [lead.phone, lead.phone_2, lead.landline].map((value) =>
    value?.replace(/\D/g, ""),
  );
  for (const chunk of chunks) {
    const labelled = /^([^:]{1,40}):\s*(.+)$/.exec(chunk);
    const field = labelled && aliases[key(labelled[1]!)];
    if (field === "notes") {
      notes.push(labelled![2]!.trim());
      continue;
    }
    const fragments = field
      ? [chunk]
      : chunk.split(/(?<!\b(?:Pvt|Ltd|Inc|Mr|Ms|Dr))(?<=[.!?])\s+(?=[A-Z])/i);
    for (const fragment of fragments) {
      const value = (field ? labelled![2]! : fragment).trim();
      if (!value) continue;
      const plainPhone = value.replace(
        /^(?:(?:mobile|phone(?: number)?|landline|office|alt(?:ernate)?(?: number| phone| mobile)?|secondary(?: phone| number)?)\s*:?\s*)/i,
        "",
      );
      if (
        mapped.includes(comparable(value)) ||
        (lead.linkedin_url && linkedinUrl(value) === lead.linkedin_url) ||
        (/^\+?[\d ()\t.-]+$/.test(plainPhone) &&
          mappedPhones.includes(plainPhone.replace(/\D/g, ""))) ||
        (field === "age_or_dob" && birthDate(value) === lead.age_or_dob && lead.age_or_dob) ||
        (field === "estimated_value" &&
          amount(value) === lead.estimated_value &&
          lead.estimated_value)
      )
        continue;
      if (
        !field &&
        (!labelled || /^(?:please|follow[ -]?up|reconnect|call back)\b/i.test(fragment)) &&
        noteText.test(fragment)
      )
        notes.push(fragment);
      else review.push(fragment);
    }
  }
  return { notes: [...new Set(notes)].join("\n"), review: [...new Set(review)] };
}

function single(raw: string): { lead: ExtractedLead; warnings: string[] } {
  const lead: LeadCandidates = {};
  const warnings: string[] = [];
  const fragments = raw
    .split(/\s+\/\s+|\r?\n|\s*\|\s*|;/)
    .map((value) => value.trim())
    .filter(Boolean);
  // Commas inside currency amounts must remain intact.
  const chunks =
    fragments.length === 1 && !/\d,\d/.test(raw)
      ? raw.split(/,\s*/).map((v) => v.trim())
      : fragments;
  const clauses = extractLeadProseClauses(raw);
  Object.assign(lead, clauses.values);
  warnings.push(...clauses.warnings);
  const prosePeople: string[] = [...clauses.people];
  for (const city of places) {
    const escapedCity = city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const country of countries) {
      const escapedCountry = country.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (
        new RegExp(
          `(?:^|[.!?\\n]\\s*)${escapedCity}\\s*,\\s*${escapedCountry}(?=[.!?;\\n]|$)`,
          "i",
        ).test(raw)
      ) {
        lead.city ??= city;
        lead.country ??= country;
      }
    }
  }
  // Sentence grammar supplies the association; never treat "operates in" as a city.
  const identities = [
    ...raw.matchAll(
      /(?:^|[.!?]\s+)([\p{L}][\p{L}.'-]+(?:\s+[\p{L}][\p{L}.'-]+){1,3})\s+(?:is|works as)\s+(?:(?:the|an?)\s+)?([^.!?;\n]+?)\s+(?:at|with|for)\s+([^!?;\n]+?)\s+(?:in|based in|located in)\s+([^.!?;\n]+)/giu,
    ),
  ];
  for (const identity of identities) {
    prosePeople.push(identity[1]!.trim());
    lead.contact_name ??= identity[1]!.trim();
    lead.designation ??= identity[2]!.trim();
    lead.company_name ??= identity[3]!.trim();
    const location = identity[4]!.split(",").map((entry) => entry.trim());
    lead.city ??= location[0];
    lead.country ??= countries.find((entry) =>
      location.slice(1).some((part) => part.toLowerCase() === entry.toLowerCase()),
    );
  }
  const businessSector =
    /\b(?:company|business|organisation|organization|it)\s+operates?\s+in\s+([^.!?;\n]+)/i.exec(
      raw,
    )?.[1];
  if (businessSector)
    lead.industry = businessSector.trim().replace(/^the\s+|\s+(?:industry|sector)$/gi, "");
  const based =
    /\b(?:based|located|headquartered)\s+(?:in|at)\s+([^,.!?;\n]+)(?:,\s*([^.!?;\n]+))?/i.exec(raw);
  if (based) {
    lead.city ??= based[1]!.trim();
    lead.country ??= countries.find(
      (entry) => entry.toLowerCase() === based[2]?.trim().toLowerCase(),
    );
  }
  const consumed = new Set<number>();
  for (const [i, fragment] of chunks.entries()) {
    const labelled = /^([^:]{1,40}):\s*(.+)$/.exec(fragment);
    const field = labelled && aliases[key(labelled[1]!)];
    if (
      field &&
      !["email", "email_2", "phone", "phone_2", "landline", "linkedin_url", "notes"].includes(field)
    ) {
      lead[field] = labelled![2]!.trim();
      consumed.add(i);
    }
  }
  for (const [i, fragment] of chunks.entries()) {
    if (consumed.has(i) || emails(fragment).length) continue;
    const status = CALL_STATUSES.find((entry) => key(entry) === key(fragment));
    if (status) {
      lead.call_status ??= status;
      consumed.add(i);
      continue;
    }
    const exactPriority = ["Hot", "Warm", "Cold"].find((entry) => key(entry) === key(fragment));
    if (exactPriority) {
      lead.priority ??= exactPriority;
      consumed.add(i);
      continue;
    }
    const city = places.find((value) => value.toLowerCase() === fragment.toLowerCase());
    const country = countries.find((value) => value.toLowerCase() === fragment.toLowerCase());
    if (city) {
      lead.city ??= city;
      consumed.add(i);
    }
    if (country) {
      lead.country ??= country;
      consumed.add(i);
    }
    if (!action.test(fragment) && company.test(fragment) && fragment.length < 150) {
      lead.company_name ??= fragment;
      consumed.add(i);
    }
    if (
      !action.test(fragment) &&
      !company.test(fragment) &&
      role.test(fragment) &&
      !/\b(?:is|works|reach)\b/i.test(fragment) &&
      fragment.length < 90
    ) {
      lead.designation ??= fragment;
      consumed.add(i);
    }
    if (
      /^(?:IT(?:\s*(?:&|and)\s*(?:software|services))?|healthcare(?:\s*(?:&|and)\s*pharma)?|manufacturing|real estate|hospitality|fmcg|retail|engineering|banking|finance|pharma(?:ceuticals)?|logistics|education|automotive|construction)$/i.test(
        fragment,
      )
    ) {
      lead.industry ??= fragment;
      consumed.add(i);
    }
  }
  // A forwarded subject can contain the contact after the final dash.
  const subjectName = chunks[0]?.match(
    /^(?:fwd\s*:\s*)?(?:re\s*:\s*)?.+\s[-–—]\s([\p{L}][\p{L}.'-]+(?:\s+[\p{L}][\p{L}.'-]+){1,3})$/u,
  )?.[1];
  if (subjectName && !role.test(subjectName) && !company.test(subjectName)) {
    lead.contact_name ??= subjectName;
    consumed.add(0);
  }
  const people = chunks.filter(
    (fragment, i) =>
      !consumed.has(i) &&
      !action.test(fragment) &&
      !role.test(fragment) &&
      !company.test(fragment) &&
      /^(?:(?:Mr|Ms|Mrs|Dr)\.?\s+)?\p{Lu}[\p{L}.'-]+(?:\s+\p{Lu}[\p{L}.'-]+){1,3}$/u.test(fragment),
  );
  if (!lead.contact_name && people.length === 1) {
    lead.contact_name = people[0];
    warnings.push("Name was inferred from an unlabelled phrase. Please verify it.");
  } else if (!lead.contact_name && people.length > 1)
    warnings.push(
      "Several phrases could be names or companies. Check Name and Current company manually.",
    );
  if (
    !lead.contact_name &&
    chunks.length >= 4 &&
    role.test(chunks[1] ?? "") &&
    /^[\p{L}.' -]+$/u.test(chunks[0] ?? "") &&
    !consumed.has(0)
  ) {
    lead.contact_name = chunks[0];
    if (!lead.company_name && chunks[2] && !consumed.has(2) && /^[\p{L}.' -]+$/u.test(chunks[2]))
      lead.company_name = chunks[2];
    warnings.push(
      "Name and company were inferred from the order of the fragments. Please verify them.",
    );
  }
  const withoutUrls = raw.replace(urlToken, " ");
  const profileLinks = [
    ...new Set(
      [...raw.matchAll(urlToken)].flatMap((match) => {
        const profile = linkedinUrl(match[0].replace(/[.!?)]+$/, ""));
        return profile && /^\/(?:in|pub)\//i.test(new URL(profile).pathname) ? [profile] : [];
      }),
    ),
  ];
  if (profileLinks.length === 1) lead.linkedin_url = profileLinks[0];
  else if (profileLinks.length > 1)
    warnings.push("Several LinkedIn profiles were found. Choose the correct profile manually.");
  const allEmails = emails(withoutUrls);
  const alternateEmail =
    /(?:email\s*2|alt(?:ernate)?\s*(?:e?mail)?|secondary\s*(?:e?mail)?)\s*:?\s*(?:is\s+)?([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i.exec(
      raw,
    )?.[1] ??
    /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})\s+(?:is|as)\s+(?:the\s+)?(?:secondary|alternate|backup)\s+(?:e?mail|email address)\b/i.exec(
      raw,
    )?.[1];
  lead.email = allEmails.find((email) => email.toLowerCase() !== alternateEmail?.toLowerCase());
  lead.email_2 = alternateEmail ?? allEmails[1];
  if (allEmails.length > 2)
    warnings.push(
      "More than two emails were found. Check the extra addresses in the original paste.",
    );
  const dob =
    /\b(?:dob|born|date of birth)\s*:?\s*(?:(?:is|on|was)\s+)?(\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+[a-z]+,?\s+\d{4})\b/i.exec(
      raw,
    )?.[1] ?? lead.age_or_dob;
  if (dob) {
    lead.age_or_dob = birthDate(dob);
    if (!lead.age_or_dob)
      warnings.push("The birth date is invalid or ambiguous. Enter it manually.");
  }
  const budget =
    /\b(?:budget|tentative value|estimated value|amount)\s*:?\s*(?:(?:around|about|approx(?:imately)?\.?)\s*)?((?:₹|rs\.?|inr)?\s*\d[\d,]*(?:\.\d+)?\s*(?:crores?|cr|lakhs?|lacs?|k)?)/i.exec(
      raw,
    )?.[1] ??
    /₹\s*\d[\d,]*(?:\.\d+)?\s*(?:crores?|cr|lakhs?|lacs?|k)?/i.exec(raw)?.[0] ??
    lead.estimated_value;
  if (budget) lead.estimated_value = amount(budget);
  const withoutDatesAndMoney = withoutUrls
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, " ")
    .replace(/\b(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}-\d{2}-\d{2})\b/g, " ")
    .replace(/(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?/gi, " ");
  const phones = [...withoutDatesAndMoney.matchAll(/\+?\d[\d ()\t.-]{5,}\d/g)]
    .map((match) => ({
      value: match[0].trim(),
      prefix: withoutDatesAndMoney.slice(Math.max(0, match.index! - 35), match.index),
      digits: match[0].replace(/\D/g, ""),
    }))
    .filter(
      (entry) =>
        entry.digits.length >= 7 &&
        entry.digits.length <= 15 &&
        (!budget || entry.value.trim() !== budget.trim()),
    );
  const unique = phones.filter(
    (entry, i) => phones.findIndex((other) => other.digits === entry.digits) === i,
  );
  const explicitLandline = unique.find((entry) =>
    /\b(?:landline|board|telephone|tel|office)\s*:?\s*$/i.test(entry.prefix),
  );
  const landline =
    explicitLandline ??
    unique.find(
      (entry) => /^0\d{9,11}$/.test(entry.digits) && !alternatePhoneLabel.test(entry.prefix),
    );
  if (landline) lead.landline = landline.value;
  const rest = unique.filter((entry) => entry !== landline);
  const explicitSecondary = rest.find((entry) => alternatePhoneLabel.test(entry.prefix));
  const primaryOptions = rest.filter((entry) => entry !== explicitSecondary);
  const primary =
    primaryOptions.find((entry) => /\b(?:mobile|phone\s*1)\s*:?\s*$/i.test(entry.prefix)) ??
    primaryOptions.find((entry) => /^(?:91)?[6-9]\d{9}$/.test(entry.digits)) ??
    primaryOptions[0];
  if (primary) lead.phone = primary.value;
  const secondary = explicitSecondary ?? rest.find((entry) => entry !== primary);
  if (secondary) lead.phone_2 = secondary.value;
  if (unique.length > 3)
    warnings.push(
      "More than three phone numbers were found. Check the extra numbers in the original paste.",
    );
  const priority =
    /\b(?:priority\s*:?\s*(hot|warm|cold|high|medium|low)|(hot|warm|cold|high|medium|low)[\s-]+priority)\b/i.exec(
      raw,
    );
  const priorityValue = (priority?.[1] ?? priority?.[2] ?? lead.priority)?.toLowerCase();
  if (priorityValue) {
    const mapped = {
      hot: "Hot",
      high: "Hot",
      warm: "Warm",
      medium: "Warm",
      cold: "Cold",
      low: "Cold",
    }[priorityValue];
    if (mapped) {
      lead.priority = mapped;
      if (["high", "medium", "low"].includes(priorityValue))
        warnings.push(`Priority '${priorityValue}' was mapped to ${mapped}.`);
    }
  }
  const explicitStatus = CALL_STATUSES.find(
    (status) => key(lead.call_status ?? "") === key(status),
  );
  if (explicitStatus) lead.call_status = explicitStatus;
  else if (/\bfollow[ -]?up\b|\b(?:second|next) call\s+scheduled\b/i.test(raw)) {
    lead.call_status = "Follow-up Required";
    warnings.push(
      "Follow-up Required was suggested from the text. No exact follow-up date was assumed.",
    );
  }
  if (!lead.source) {
    if (/\b(?:summit|webinar|conference|exhibition)\b/i.test(raw)) lead.source = "Event";
    else if (/\b(?:(?:via|through|from|on)\s+linkedin|linkedin outreach)\b/i.test(withoutUrls))
      lead.source = "LinkedIn Outreach";
    else if (/\breferr(?:al|ed)\b/i.test(raw)) lead.source = "Referral";
    else if (/\bnaukri\b/i.test(raw)) lead.source = "Naukri Resdex";
    else if (/\bcold call\b/i.test(raw)) lead.source = "Cold Call";
  }
  if (!lead.company_name && (chunks.length <= 1 || /\b(?:is|works|based|located)\b/i.test(raw))) {
    const basic = parseLeadPasteDetailed(raw);
    for (const field of ["company_name", "contact_name"] as const)
      if (!lead[field] && basic.values[field]) {
        lead[field] = basic.values[field];
        warnings.push(`Please verify the suggested ${field.replace(/_/g, " ")}.`);
      }
  }
  const distinctPeople = new Set(
    [...people, ...prosePeople, ...(lead.contact_name ? [lead.contact_name] : [])].map((name) =>
      name.toLowerCase().replace(/^(?:mr|ms|mrs|dr)\.?\s+/, ""),
    ),
  );
  if (distinctPeople.size > 1) {
    for (const field of [
      "contact_name",
      "designation",
      "age_or_dob",
      "phone",
      "phone_2",
      "landline",
      "email",
      "email_2",
      "linkedin_url",
    ] as const)
      delete lead[field];
    warnings.push(
      "Contact channels were left unassigned because the person is uncertain. Check the original paste.",
    );
  }
  const { notes, review } = reviewLeadFragments(chunks, lead);
  if (notes) lead.notes = notes;
  warnings.push(...review.map((fragment) => `Review: ${fragment}`));
  return {
    lead: Object.fromEntries(
      Object.entries(lead).filter(([, value]) => Boolean(value)),
    ) as ExtractedLead,
    warnings,
  };
}

/** Local-only extraction: no API, record writes, ownership changes or network access. */
export function parseLeadLocally(raw: string): LeadExtraction {
  if (!raw.trim()) return { leads: [], warnings: ["Paste some lead information first."] };
  if (raw.length > 12000)
    return { leads: [], warnings: ["Split the text into selections of up to 12,000 characters."] };
  if (raw.includes("\t")) return parseLeadBlocks(raw);
  const unlabelled = parseUnlabelledLeadContacts(raw, places);
  if (unlabelled) return unlabelled;
  const routed = routeNamedLeadPhones(raw, (label) => Boolean(aliases[key(label)]));
  const parsed = parseLeadBlocks(routed.text);
  return { leads: parsed.leads, warnings: [...new Set([...parsed.warnings, ...routed.warnings])] };
}

function parseLeadBlocks(raw: string): LeadExtraction {
  const companyStarts = [
    ...raw.matchAll(/^(?:company(?: name)?|organisation|organization|client name)\s*:/gim),
  ];
  if (companyStarts.length > 1) {
    const results = companyStarts.map((entry, i) =>
      parseLeadBlocks(raw.slice(entry.index, companyStarts[i + 1]?.index)),
    );
    const leads = results.flatMap((item) => item.leads);
    return {
      leads: leads.slice(0, 20),
      warnings: [
        ...new Set([
          ...results.flatMap((item) => item.warnings),
          ...(leads.length > 20
            ? ["Only the first 20 contacts are shown. Paste the remaining contacts separately."]
            : []),
        ]),
      ],
    };
  }
  const lines = raw.trim().split(/\r?\n/);
  if (raw.includes("\t")) {
    const headers = lines[0]!.split("\t").map((header) => aliases[key(header)]);
    if (headers.includes("contact_name") && headers.filter(Boolean).length >= 2) {
      let context: ExtractedLead = {};
      const results = lines
        .slice(1)
        .filter((line) => line.trim())
        .map((line) => {
          const parsed = single(
            line
              .split("\t")
              .map((cell, i) =>
                headers[i]
                  ? `${headers[i]!.replace(/_/g, " ")}: ${cell}`
                  : cell.trim()
                    ? `Unmapped column: ${cell}`
                    : "",
              )
              .join("\n"),
          );
          if (parsed.lead.company_name && parsed.lead.company_name !== context.company_name)
            context = {};
          for (const field of ["company_name", "city", "country", "industry"] as const) {
            if (parsed.lead[field]) context[field] = parsed.lead[field];
            else if (context[field]) parsed.lead[field] = context[field];
          }
          return parsed;
        });
      return {
        leads: results.slice(0, 20).map((item) => item.lead),
        warnings: [
          ...new Set([
            ...results.flatMap((item) => item.warnings),
            ...(results.length > 20
              ? ["Only the first 20 contacts are shown. Paste the remaining rows separately."]
              : []),
          ]),
        ],
      };
    }
    const groups = parseClientGroups(raw);
    if (groups.length) {
      const leads = groups.flatMap((group) =>
        group.contacts.map((contact) => ({
          company_name: group.name,
          city: group.city,
          contact_name: contact.name,
          designation: contact.title,
          ...single(`Phone: ${contact.phone}\nLandline: ${contact.landline}\n${contact.emails}`)
            .lead,
          ...(group.notes ? { notes: group.notes } : {}),
        })),
      );
      return {
        leads: leads.slice(0, 20),
        warnings: [
          ...groups.flatMap((group) => group.warnings),
          "Check each contact against its source row before saving.",
          ...(leads.length > 20
            ? ["Only the first 20 contacts are shown. Paste the remaining contacts separately."]
            : []),
        ],
      };
    }
  }
  const names = [...raw.matchAll(/^(?:contact(?: name| person)?|name)\s*:/gim)];
  if (names.length > 1) {
    const prefix = raw.slice(0, names[0]!.index);
    const shared = single(prefix);
    const blocks = names.map((entry, i) => raw.slice(entry.index, names[i + 1]?.index));
    const sharedText = (["company_name", "city", "country", "industry"] as const)
      .filter((field) => shared.lead[field])
      .map((field) => `${field.replace(/_/g, " ")}: ${shared.lead[field]}`)
      .join("\n");
    const results = blocks.map((block) => single(sharedText + "\n" + block));
    return {
      leads: results.slice(0, 20).map((item) => item.lead),
      warnings: [
        ...new Set([
          ...results.flatMap((item) => item.warnings),
          ...shared.warnings,
          ...[
            shared.lead.phone,
            shared.lead.phone_2,
            shared.lead.landline,
            shared.lead.email,
            shared.lead.email_2,
            shared.lead.notes,
          ].flatMap((value) => (value ? [`Shared details to review: ${value}`] : [])),
          "Several contacts found. Choose one; contacts are never merged automatically.",
          ...(results.length > 20
            ? ["Only the first 20 contacts are shown. Paste the remaining contacts separately."]
            : []),
        ]),
      ],
    };
  }
  const result = single(raw);
  return { leads: [result.lead], warnings: result.warnings };
}
