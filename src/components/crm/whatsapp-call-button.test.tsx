import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WhatsAppCallButton } from "./whatsapp-call-button";
describe("WhatsApp call button", () => {
  it("explicitly marks the call intent and links the lead without changing the international number", () => {
    const html = renderToStaticMarkup(
      <WhatsAppCallButton
        phone="+44 20 7946 0123"
        country="UK"
        recordId="lead-one"
        recordType="Lead"
      />,
    );
    expect(html).toContain('href="https://wa.me/442079460123"');
    expect(html).toContain('data-crm-call-channel="whatsapp"');
    expect(html).toContain('data-crm-call-phone="+442079460123"');
    expect(html).toContain('data-call-record-id="lead-one"');
    expect(html).toContain('data-call-record-type="Lead"');
    expect(html).toContain("Call via WhatsApp");
    expect(html).toContain("tap the voice-call icon");
  });
  it("asks for the country code instead of allowing an incorrect international call", () => {
    const html = renderToStaticMarkup(
      <WhatsAppCallButton phone="4155550123" country="United States" />,
    );
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("data-crm-call-channel");
    expect(html).toContain("country code");
    expect(html).toContain("disabled");
  });
});
