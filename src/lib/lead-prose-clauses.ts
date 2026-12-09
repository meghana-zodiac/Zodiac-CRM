import type { ExtractedLead } from "./lead-ai-parser";

const person = "([\\p{Lu}][\\p{L}.'-]+(?:[ \\t]+[\\p{Lu}][\\p{L}.'-]+){1,3})";
const title =
  /\b(?:vp|vice president|manager|director|officer|head|executive|recruiter|president|founder|ceo|chro|hr)\b/i;
const sector =
  /\b(?:healthcare|pharma|manufacturing|software|IT|finance|banking|retail|hospitality|engineering|logistics|education|automotive|construction|real estate|FMCG)\b/i;

/** Contextual clauses, independent of their sentence order. No external inference. */
export function extractLeadProseClauses(raw: string) {
  const values: ExtractedLead = {};
  const people: string[] = [];
  const warnings: string[] = [];
  const nameContexts = [
    "\\b(?:the )?person (?:we|I) (?:spoke (?:with|to)|met|contacted) (?:was|is)\\s+",
    "\\b(?:our |the |his |her |their )?contact(?: person| name)? (?:is|was|named)\\s+",
    "\\b(?:his|her|their) name is\\s+",
    "\\b(?:spoke (?:with|to)|met with|contacted)\\s+",
  ];
  for (const context of nameContexts) {
    for (const contextMatch of raw.matchAll(new RegExp(context, "giu"))) {
      const tail = raw.slice(contextMatch.index! + contextMatch[0].length);
      const match = new RegExp(
        "^" + person + "(?=[,.;!?\\n]|[ \\t]+(?:who|and|at|from)\\b|$)",
        "u",
      ).exec(tail);
      if (!match) continue;
      const candidate = match[1]!.replace(/[.,;:!?]+$/, "").trim();
      if (
        !/^(?:not |unknown|unavailable|not available|not known)/i.test(candidate) &&
        !people.includes(candidate)
      )
        people.push(candidate);
    }
  }
  if (people.length === 1) values.contact_name = people[0]!;
  const company =
    /\b(?:his|her|their|the|our)\s+company\s+(?:is|was)\s+([^,;!?\n]+?)(?=,|[.!?](?:\s|$)|$)/i.exec(
      raw,
    )?.[1];
  if (company) values.company_name = company.trim();
  const businessSector =
    /\bcompany\s+(?:is|was)\s+[^,;!?\n]+,\s*(?:operating\s+)?in\s+([^.!?;\n]+)/i.exec(raw)?.[1];
  if (businessSector && sector.test(businessSector)) values.industry = businessSector.trim();
  const departmentRole =
    /\b(?:heads|leads|runs|oversees|manages)\s+(?:the\s+)?([^.!?;\n]+?)\s+as\s+(?:the\s+|a\s+|an\s+)?([^.!?;\n]+)/i.exec(
      raw,
    );
  if (departmentRole && title.test(departmentRole[2]!)) {
    values.designation = `${departmentRole[2]!.trim()} - ${departmentRole[1]!.trim()}`;
    warnings.push(
      "Designation was combined from the role and department in the text. Please verify it.",
    );
  }
  const explicitRole =
    /\b(?:his|her|their)\s+(?:role|designation|job title|position)\s+is\s+(?:the\s+|a\s+|an\s+)?([^.!?;\n]+)/i.exec(
      raw,
    )?.[1];
  if (explicitRole && title.test(explicitRole)) values.designation = explicitRole.trim();
  return { values, people, warnings };
}
