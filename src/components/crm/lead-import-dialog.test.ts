import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseLeadWorkbook } from "./lead-import-dialog";
function workbook(rows: unknown[][]): ArrayBuffer {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Leads");
  return XLSX.write(book, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
}
describe("Bulk leads from any source", () => {
  it.each([
    "Company",
    "Company Name",
    "Organisation",
    "Organization",
    "Client",
    "Client Name",
    "Current Company",
    "Current Employer",
  ])("accepts %s headers from different exports", (header) => {
    const [row] = parseLeadWorkbook(
      workbook([
        ["Exported leads"],
        [],
        [header, "Contact Name", "Email", "Lead Source"],
        ["Example Ltd", "HR Person", "hr@example.com", "Trade directory / local event"],
      ]),
      [],
    );
    expect(row?.error).toBeUndefined();
    expect(row?.company_name).toBe("Example Ltd");
    expect(row?.contact_name).toBe("HR Person");
    expect(row?.source).toBe("Trade directory / local event");
    expect(row?.rowNumber).toBe(4);
  });
  it("preserves mixed sources, leaves blanks unset and retains existing Naukri recognition", () => {
    const rows = parseLeadWorkbook(
      workbook([
        ["Company Name", "Source"],
        ["A", "LinkedIn"],
        ["B", "Customer referral - Expo 2026"],
        ["C", ""],
        ["D", "Naukri"],
        ["E", "referral"],
      ]),
      [],
    );
    expect(rows.map((r) => r.source)).toEqual([
      "LinkedIn",
      "Customer referral - Expo 2026",
      null,
      "Naukri Resdex",
      "Referral",
    ]);
    expect(rows.every((r) => !r.error)).toBe(true);
  });
  it("accepts a generic CSV with no source column", () => {
    const buffer = new TextEncoder().encode(
      "Company,Contact Name,Phone,Email\nExample Ltd,HR Person,9876543210,hr@example.com\n",
    ).buffer;
    const [row] = parseLeadWorkbook(buffer, []);
    expect(row?.error).toBeUndefined();
    expect(row?.source).toBeNull();
    expect(row?.phone).toBe("9876543210");
  });
  it("keeps company and other existing field validation", () => {
    const rows = parseLeadWorkbook(
      workbook([
        ["Company", "Priority", "Owner", "Source"],
        ["", "Hot", "Edward", "Custom"],
        ["Example", "Boiling", "Unknown", "Custom"],
      ]),
      ["Edward D"],
    );
    expect(rows[0]?.error).toContain("Company name is required");
    expect(rows[0]?.owner_name).toBe("Edward D");
    expect(rows[1]?.error).toContain("Unknown priority");
    expect(rows[1]?.error).toContain("Unknown owner");
    expect(rows[1]?.error).not.toContain("source");
  });
});

describe("LinkedIn URL import", () => {
  it("imports the dedicated column without requiring a profile on other rows", () => {
    const rows = parseLeadWorkbook(
      workbook([
        ["Company Name", "Contact Name", "LinkedIn URL"],
        ["Aurora", "Priya", "www.linkedin.com/in/priya-hr"],
        ["Nova", "Rohan", ""],
      ]),
      [],
    );
    expect(rows[0]?.linkedin_url).toBe("https://www.linkedin.com/in/priya-hr");
    expect(rows[0]?.error).toBeUndefined();
    expect(rows[1]?.linkedin_url).toBeNull();
    expect(rows[1]?.error).toBeUndefined();
  });
  it("flags a non-LinkedIn address instead of silently importing it", () => {
    const [row] = parseLeadWorkbook(
      workbook([
        ["Company Name", "LinkedIn URL"],
        ["Aurora", "https://example.com"],
      ]),
      [],
    );
    expect(row?.error).toContain("Invalid LinkedIn URL");
  });
});
