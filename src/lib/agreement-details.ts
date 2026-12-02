import { commercialTerms } from "./contract-terms";
import type { Json } from "@/integrations/supabase/types";
export const AGREEMENT_FIELDS = [
  { name: "agreement_date", label: "Agreement date", type: "date", group: "Agreement" },
  { name: "effective_date", label: "Effective date", type: "date", group: "Agreement" },
  {
    name: "signing_status",
    label: "Signing status",
    type: "select",
    options: ["Pending", "Signed"],
    group: "Agreement",
  },
  { name: "ctc_range", label: "CTC range", type: "text", group: "Recruitment fee" },
  { name: "recruitment_fee", label: "Recruitment fee (%)", type: "text", group: "Recruitment fee" },
  { name: "fee_basis", label: "Fee calculation basis", type: "text", group: "Recruitment fee" },
  { name: "payment_days", label: "Payment period (days)", type: "number", group: "Payment terms" },
  {
    name: "payment_starts_from",
    label: "Payment timeline starts from",
    type: "text",
    group: "Payment terms",
  },
  {
    name: "gst",
    label: "GST applicability",
    type: "select",
    options: ["Applicable", "Not applicable"],
    group: "Payment terms",
  },
  {
    name: "replacement_days",
    label: "Replacement guarantee (days)",
    type: "number",
    group: "Replacement terms",
  },
  {
    name: "replacement_starts_from",
    label: "Replacement period starts from",
    type: "text",
    group: "Replacement terms",
  },
  {
    name: "replacement_conditions",
    label: "Replacement conditions",
    type: "textarea",
    group: "Replacement terms",
  },
] as const;
export type AgreementField = (typeof AGREEMENT_FIELDS)[number]["name"];
export type AgreementDraft = Record<AgreementField, string>;
export function agreementDraft(
  value: Json | undefined,
  legacyTerms?: string | null,
): AgreementDraft {
  const stored = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const legacy = commercialTerms(legacyTerms ?? null);
  const inferred: Partial<AgreementDraft> = {
    payment_days: legacy.payment ?? "",
    replacement_days: legacy.replacement ?? "",
    recruitment_fee: /^\d+(?:\.\d+)?%$/.test(legacy.fee) ? legacy.fee : "",
  };
  return Object.fromEntries(
    AGREEMENT_FIELDS.map((f) => [
      f.name,
      typeof stored[f.name] === "string"
        ? stored[f.name]
        : f.type === "number" && typeof stored[f.name] === "number"
          ? String(stored[f.name])
          : (inferred[f.name] ?? ""),
    ]),
  ) as AgreementDraft;
}
export function validateAgreement(draft: AgreementDraft) {
  for (const field of AGREEMENT_FIELDS) {
    const value = draft[field.name].trim();
    if (!value) continue;
    if (
      field.type === "date" &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) ||
        new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value)
    )
      throw new Error(`Choose a valid ${field.label.toLowerCase()}.`);
    if (field.type === "number" && !/^\d+$/.test(value))
      throw new Error(`${field.label} must be a whole number of days.`);
    if ("options" in field && !(field.options as readonly string[]).includes(value))
      throw new Error(`Choose a valid ${field.label.toLowerCase()}.`);
  }
  return Object.fromEntries(
    AGREEMENT_FIELDS.map((f) => [f.name, draft[f.name].trim()]),
  ) as AgreementDraft;
}
export function parseAgreementPaste(text: string, current: AgreementDraft) {
  const draft = { ...current };
  const review: string[] = [];
  let recruiter: string | undefined;
  const aliases: Record<string, AgreementField> = {
    feepricing: "recruitment_fee",
    paymentperiod: "payment_days",
    replacementperiod: "replacement_days",
    guaranteeperiod: "replacement_days",
    gstapplicable: "gst",
  };
  for (const line of text
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean)) {
    const index = line.indexOf(":");
    if (index < 0) {
      review.push(line);
      continue;
    }
    const key = line
      .slice(0, index)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (["assignedrecruiter", "recruiter"].includes(key)) {
      recruiter = line.slice(index + 1).trim();
      continue;
    }
    const field = AGREEMENT_FIELDS.find(
      (f) =>
        aliases[key] === f.name ||
        [f.label, f.name.replace(/_/g, " ")].some(
          (label) => label.toLowerCase().replace(/[^a-z0-9]/g, "") === key,
        ),
    );
    if (!field) {
      review.push(line);
      continue;
    }
    let value = line.slice(index + 1).trim();
    if (field.type === "number") value = value.replace(/\s*days?$/i, "").trim();
    if ("options" in field)
      value = field.options.find((option) => option.toLowerCase() === value.toLowerCase()) ?? value;
    if (field.type === "date") value = value.replace(/^(\d{2})[./](\d{2})[./](\d{4})$/, "$3-$2-$1");
    if (draft[field.name] && draft[field.name] !== value)
      review.push(`${field.label}: ${value} (existing value kept; review manually)`);
    else draft[field.name] = value;
  }
  return { draft, review, recruiter };
}
