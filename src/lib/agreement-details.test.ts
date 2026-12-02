import { describe, expect, it } from "vitest";
import {
  agreementDraft,
  parseAgreementPaste,
  validateAgreement,
  mergeAgreementDetails,
} from "./agreement-details";
describe("agreement fields", () => {
  it("carries over only explicit historical fee and periods, without guessing dates or conditions", () => {
    const draft = agreementDraft(undefined, "8.33% I Pay 30 Days I Replace 90 Days");
    expect(draft.recruitment_fee).toBe("8.33%");
    expect(draft.payment_days).toBe("30");
    expect(draft.replacement_days).toBe("90");
    for (const field of ["agreement_date", "effective_date", "signing_status"] as const)
      expect(draft[field]).toBe("");
  });
  it("does not flatten tiered recruitment fees into one guessed rate", () => {
    expect(
      agreementDraft(undefined, "Up to 15 Lakhs=8.33% I Above 15 Lakhs=12.50% I Pay 30 Days")
        .recruitment_fee,
    ).toBe("");
  });
  it("keeps deliberately cleared fields empty instead of restoring older terms", () => {
    expect(
      agreementDraft(
        { recruitment_fee: "", payment_days: "", replacement_days: "" },
        "8.33% I Pay 30 Days I Replace 90 Days",
      ).payment_days,
    ).toBe("");
  });
  it("parses labelled day-first dates while preserving existing conflicting values", () => {
    const result = parseAgreementPaste(
      "Agreement date: 25.11.2026\nPayment period (days): 30\nUnknown: keep for review",
      { ...agreementDraft(undefined), payment_days: "45" },
    );
    expect(result.draft.agreement_date).toBe("2026-11-25");
    expect(result.draft.payment_days).toBe("45");
    expect(result.review).toHaveLength(2);
  });
  it("retains hidden saved fields without putting them back in the visible draft", () => {
    const stored = {
      ctc_range: "Historic range",
      fee_basis: "Historic basis",
      gst: "Applicable",
      replacement_starts_from: "Joining",
      payment_starts_from: "Invoice date",
      replacement_conditions: "Previous condition",
      payment_days: "30",
    };
    const draft = agreementDraft(stored);
    for (const key of [
      "ctc_range",
      "fee_basis",
      "gst",
      "replacement_starts_from",
      "payment_starts_from",
      "replacement_conditions",
    ])
      expect(draft).not.toHaveProperty(key);
    expect(mergeAgreementDetails(stored, { ...draft, payment_days: "45" })).toMatchObject({
      ...stored,
      payment_days: "45",
    });
  });
  it("rejects invalid dates, negative/fractional periods and invalid statuses", () => {
    for (const patch of [
      { agreement_date: "2026-02-30" },
      { payment_days: "-30" },
      { replacement_days: "1.5" },
      { signing_status: "Non-active" },
    ])
      expect(() => validateAgreement({ ...agreementDraft(undefined), ...patch })).toThrow();
    expect(validateAgreement(agreementDraft(undefined)).payment_days).toBe("");
  });
});
