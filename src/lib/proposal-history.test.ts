import { describe, it, expect } from "vitest";
import { proposalDates, proposalNeedsReview } from "./proposal-history";
describe("dated proposal history", () => {
  it.each([
    "Proposal sent as on 09.11.2026",
    "Proposal shared on 9/11/2026",
    "PROPOSAL HAS BEEN SENT dated 09-11-2026",
  ])("accepts an affirmative dated entry: %s", (text) =>
    expect(proposalDates(text)).toEqual(["2026-11-09"]),
  );
  it.each([
    "Proposal to be sent on 09.11.2026",
    "Proposal not sent on 09.11.2026",
    "No proposal sent on 09.11.2026",
    "Proposal will be shared on 09.11.2026",
    "Proposal sent on 31.02.2026",
    "Called on 09.11.2026; send proposal",
  ])("does not invent a sent proposal: %s", (text) => expect(proposalDates(text)).toEqual([]));
  it("keeps separate dates and deduplicates repeated text", () =>
    expect(
      proposalDates(
        "Proposal sent on 09.11.2026; Proposal shared on 09.11.2026\nProposal shared on 10.11.2026",
      ),
    ).toEqual(["2026-11-09", "2026-11-10"]));
  it("flags ambiguous history for review", () =>
    expect(proposalNeedsReview("Proposal sent on Monday")).toBe(true));
});
