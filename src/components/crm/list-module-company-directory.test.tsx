import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ListModule } from "./list-module";

vi.mock("./owner-filter", () => ({
  useOwnerScope: () => ({ owner: "Edward" }),
  ownerMatches: (scope: string, owner: string) => scope === owner,
}));
vi.mock("./use-linked-crm-record", () => ({ useLinkedCrmRecord: () => {} }));
vi.mock("./record-dialog", () => ({ RecordDialog: () => null }));
vi.mock("./record-details-sheet", () => ({ RecordDetailsSheet: () => null }));
vi.mock("./row-actions", () => ({ RowActions: () => null }));

type LeadRow = { id: string; company: string; owner: string };

function renderDirectory(rows: LeadRow[]) {
  return renderToStaticMarkup(
    <ListModule
      title="Corporate Leads"
      createLabel="Add Lead"
      recordLabel="Lead"
      table="leads"
      fields={[]}
      columns={[]}
      rows={rows}
      isLoading={false}
      groupBy={(row) => row.company.toLowerCase()}
      ownerOf={(row) => row.owner}
      searchValues={(row) => [row.company]}
      companyDirectory={{
        card: (contacts) => ({
          name: contacts[0].company,
          industry: "Staffing",
          metadata: `${contacts.length} visible contacts`,
        }),
        details: () => null,
      }}
    />,
  );
}

describe("Corporate Leads company directory", () => {
  it("groups contacts into one company card after the owner filter", () => {
    const html = renderDirectory([
      { id: "1", company: "Acme", owner: "Edward" },
      { id: "2", company: "ACME", owner: "Edward" },
      { id: "3", company: "Acme", owner: "Debarati" },
      { id: "4", company: "Hidden Company", owner: "Debarati" },
    ]);

    expect(html.match(/<article/g)).toHaveLength(1);
    expect(html).toContain("2 visible contacts");
    expect(html).not.toContain("Hidden Company");
    expect(html).not.toContain("<table");
  });

  it("paginates whole companies without splitting their contacts", () => {
    const rows = Array.from({ length: 26 }, (_, index) => ({
      id: String(index),
      company: `Company ${index + 1}`,
      owner: "Edward",
    }));
    const html = renderDirectory([
      ...rows,
      { id: "last-contact", company: "Company 25", owner: "Edward" },
    ]);

    expect(html.match(/<article/g)).toHaveLength(25);
    expect(html).toContain("Company 25");
    expect(html).toContain("2 visible contacts");
    expect(html).not.toContain("Company 26");
    expect(html).toContain('aria-label="Lead companies pages"');
  });
});
