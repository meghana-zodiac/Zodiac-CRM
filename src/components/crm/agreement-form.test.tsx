import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { AgreementForm } from "./agreement-form";
import { agreementDraft } from "@/lib/agreement-details";
describe("agreement form", () => {
  it("shows the selected agreement inputs without client tracking or attachments", () => {
    const html = renderToStaticMarkup(
      <AgreementForm value={agreementDraft(undefined)} onChange={() => {}} />,
    );
    expect(html.match(/<label/g)).toHaveLength(6);
    for (const label of [
      "Agreement date",
      "Effective date",
      "Signing status",
      "Recruitment fee (%)",
      "Payment period (days)",
      "Replacement guarantee (days)",
    ])
      expect(html).toContain(label);
    for (const label of [
      "Payment timeline starts from",
      "Replacement conditions",
      "CTC range",
      "Fee calculation basis",
      "GST applicability",
      "Replacement period starts from",
      "Visit date",
      "Approach date",
      "Mandate received",
      "attachment",
      "Client activity status",
    ])
      expect(html).not.toContain(label);
  });
});
