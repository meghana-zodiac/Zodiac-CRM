import { describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  result: { data: null as unknown, error: null as { message: string } | null },
  predicates: [] as unknown[][],
  payload: null as unknown,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      update: (payload: unknown) => ({
        eq: (key: string, value: string) => {
          mock.payload = payload;
          mock.predicates.push([key, value]);
          return {
            eq: (key: string, value: string) => {
              mock.predicates.push([key, value]);
              return { select: () => ({ maybeSingle: async () => mock.result }) };
            },
          };
        },
      }),
    }),
  },
}));
import {
  commercialTerms,
  contractMatchesStatus,
  saveClientContract,
  saveClientActivityStatus,
  type ClientContract,
} from "./client-contracts";

describe("Client contract behavior", () => {
  it("keeps clients without contract status in All without treating them as non-active", () => {
    expect(contractMatchesStatus(undefined, "all")).toBe(true);
    expect(contractMatchesStatus(undefined, "Active")).toBe(false);
    expect(contractMatchesStatus(undefined, "Non-active")).toBe(false);
  });
  it("preserves tiered pricing while extracting payment and replacement periods", () => {
    expect(
      commercialTerms(
        "Up to 15 Lakhs=8.33% I 15 Lakhs to 40 Lakhs=12.50% I Pay 30 Days I Replace 60 Days",
      ),
    ).toEqual({
      fee: "Up to 15 Lakhs=8.33% I 15 Lakhs to 40 Lakhs=12.50%",
      payment: "30",
      replacement: "60",
    });
  });
  it("does not invent recruitment terms for BGV or training prices", () => {
    expect(commercialTerms("BGV = Rs. 3,445/- per candidature")).toEqual({
      fee: "BGV = Rs. 3,445/- per candidature",
      payment: undefined,
      replacement: undefined,
    });
    expect(commercialTerms("GST Training = Rs. 50,000/- + GST").fee).toBe(
      "GST Training = Rs. 50,000/- + GST",
    );
  });
  it("rejects a stale save rather than overwriting another user's contract update", async () => {
    const contract = { id: "contract-1", updated_at: "2026-11-18T07:00:00Z" } as ClientContract;
    await expect(
      saveClientContract(contract, "account-1", "Edward D", {
        activity_status: "Active",
        recruiter: "Preeti",
        approach_date: null,
        visit_date: null,
        mandate_received_date: null,
        terms: "8.33%",
        notes: null,
      }),
    ).rejects.toThrow("changed while you were editing");
    expect(mock.predicates).toEqual([
      ["id", "contract-1"],
      ["updated_at", "2026-11-18T07:00:00Z"],
    ]);
  });
});

it("updates only the chosen status with concurrent-edit protection", async () => {
  mock.predicates = [];
  mock.result = {
    data: { id: "contract-1", activity_status: "On hold", recruiter: "Preeti" },
    error: null,
  };
  const contract = {
    id: "contract-1",
    account_id: "account-1",
    updated_at: "original-version",
    recruiter: "Preeti",
    terms: "existing agreement",
  } as ClientContract;
  const saved = await saveClientActivityStatus(contract, "account-1", "Edward D", "On hold");
  expect(mock.payload).toEqual({ activity_status: "On hold" });
  expect(mock.predicates).toEqual([
    ["id", "contract-1"],
    ["updated_at", "original-version"],
  ]);
  expect(saved.recruiter).toBe("Preeti");
  expect(contract.terms).toBe("existing agreement");
});
it("filters On hold separately and keeps unset clients in All", () => {
  expect(contractMatchesStatus({ activity_status: "On hold" } as ClientContract, "On hold")).toBe(
    true,
  );
  expect(contractMatchesStatus({ activity_status: "Active" } as ClientContract, "On hold")).toBe(
    false,
  );
  expect(contractMatchesStatus(undefined, "On hold")).toBe(false);
});
it("rejects status changes for a mismatched client", () => {
  expect(() =>
    saveClientActivityStatus(
      { account_id: "other" } as ClientContract,
      "account-1",
      "Edward D",
      "Active",
    ),
  ).toThrow("another client");
});
