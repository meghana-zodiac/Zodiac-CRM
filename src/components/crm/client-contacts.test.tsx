import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";
import type { Account, Contact } from "@/lib/crm";
import type { ClientContract } from "@/lib/client-contracts";
vi.mock("./record-dialog", () => ({ RecordDialog: () => null }));
import { ClientContacts } from "./client-contacts";
const account = {
  id: "one",
  name: "Panchshil Realty",
  owner_name: "Edward D",
  email_addresses: ["info@example.com"],
} as Account;
const contact = (id: string, name: string, accountId = "one") =>
  ({
    id,
    first_name: name,
    last_name: "HR",
    title: "HR Manager",
    account_id: accountId,
    phone: "9897100900",
    phone_2: "9999999999",
    landline: "020-66473200",
    email: `${id}@example.com`,
    email_addresses: [`${id}@example.com`, `${id}@other.com`],
  }) as Contact;
describe("company contact cards", () => {
  it("groups all company contacts, keeps each email/number and excludes other companies", () => {
    const html = renderToStaticMarkup(
      <ClientContacts
        account={account}
        contacts={[
          contact("j", "Jesmin"),
          contact("z", "Zarina"),
          contact("d", "Dattatrya"),
          contact("other", "Other company", "two"),
        ]}
        canEdit
      />,
    );
    for (const name of ["Jesmin", "Zarina", "Dattatrya"]) expect(html).toContain(name);
    expect(html).not.toContain("Other company");
    for (const number of ["9897100900", "9999999999", "020-66473200"])
      expect(html).toContain(`href="tel:${number}"`);
    expect(html).toContain("https://wa.me/919897100900");
    expect(html).toContain("https://mail.google.com/mail/?view=cm&amp;fs=1&amp;to=j%40other.com");
    expect(html).toContain('data-call-record-id="one"');
    expect(html).toContain("Add contact");
  });
  it("dials only numbers from labelled and multiple historical phone values", () => {
    const row = {
      ...contact("j", "Jesmin"),
      phone: "Sanjay=9897100900",
      landline: "Board: 020-66473200/ 080-49350000",
    };
    const html = renderToStaticMarkup(
      <ClientContacts account={account} contacts={[row]} canEdit />,
    );
    expect(html).toContain('href="tel:9897100900"');
    expect(html).toContain('href="tel:020-66473200"');
    expect(html).toContain('href="tel:080-49350000"');
    expect(html).not.toContain('href="tel:Board:');
    expect(html).not.toContain('href="tel:Sanjay=');
    expect(html).toContain("Board: 020-66473200/ 080-49350000");
  });
  it("keeps legacy tracker contact text visible without assigning emails to guessed people", () => {
    const contract = {
      contact_names: "Old HR / New HR",
      email_addresses: "legacy@example.com",
    } as ClientContract;
    const html = renderToStaticMarkup(
      <ClientContacts account={account} contacts={[]} contract={contract} canEdit={false} />,
    );
    expect(html).toContain("Old HR / New HR");
    expect(html).toContain("legacy@example.com");
    expect(html).not.toContain("Add contact");
    expect(html).not.toContain(">Edit<");
  });
});
