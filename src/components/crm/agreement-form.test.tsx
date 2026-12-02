import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { AgreementForm } from "./agreement-form";
import { agreementDraft } from "@/lib/agreement-details";
describe("agreement form", () => {
  it("shows the selected agreement inputs without client tracking or attachments", () => {
    const html = renderToStaticMarkup(
      <AgreementForm value={agreementDraft(undefined)} onChange={() => {}} />,
    );
    for (const label of [
      "Agreement date",
      "Effective date",
      "Signing status",
      "CTC range",
      "Recruitment fee (%)",
      "Fee calculation basis",
      "Payment period (days)",
      "Payment timeline starts from",
      "GST applicability",
      "Replacement guarantee (days)",
      "Replacement period starts from",
      "Replacement conditions",
    ])
      expect(html).toContain(label);
    for (const label of [
      "Visit date",
      "Approach date",
      "Mandate received",
      "attachment",
      "Client activity status",
    ])
      expect(html).not.toContain(label);
  });
});
