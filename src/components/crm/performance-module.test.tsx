import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ admin: false }));
vi.mock("./use-crm-identity", () => ({
  useCrmIdentity: () => ({
    isAdmin: state.admin,
    isLoading: false,
    member: { display_name: "Edward D", access_role: state.admin ? "primary_admin" : "bd_member" },
  }),
}));
vi.mock("./owner-filter", () => ({ useOwnerScope: () => ({ owner: "all", setOwner: vi.fn() }) }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("./calendar-performance", () => ({ CalendarPerformance: () => null }));
vi.mock("./record-dialog", () => ({ RecordDialog: () => null }));
vi.mock("./client-details", () => ({ ClientDetails: () => null }));
vi.mock("./eod-module", () => ({ EodModule: () => null }));
vi.mock("./eod-review-module", () => ({ EodReviewModule: () => null }));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (v: unknown) => v,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQuery: (q: { queryKey: string[] }) => {
    const owner = "Edward D";
    const other = "debarati d";
    const month =
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
      }).format(new Date()) + "-01";
    const data: Record<string, unknown> = {
      bd_team_members: [
        { display_name: owner, active: true, access_status: "approved", access_role: "bd_member" },
        { display_name: other, active: true, access_status: "approved", access_role: "bd_member" },
      ],
      "performance-monthly": [
        {
          id: "e",
          team_member: owner,
          month,
          bookings_actual: 1000000,
          bookings_target: 2000000,
          clients_acquired_actual: 4,
          clients_acquired_target: 5,
          total_revenue_actual: 200000,
          recruitment_revenue_target: 300000,
          source_meta: {},
        },
        { id: "d", team_member: other, month, bookings_actual: 900000, source_meta: {} },
        {
          id: "total",
          team_member: "Total CAG",
          month,
          bookings_actual: 999999999,
          source_meta: {},
        },
      ],
      "performance-daily": [],
      "performance-imported-history": null,
      "performance-activity": { leadsAdded: 2, callsStarted: 3, activities: [] },
      leads: [
        {
          id: "lead",
          company_name: "Own company",
          owner_name: owner,
          status: "New",
          industry: "IT",
        },
        { id: "other", company_name: "Secret other company", owner_name: other, status: "New" },
      ],
      accounts: [],
      "client-contracts": [],
      contacts: [],
    };
    return {
      data: data[q.queryKey[0]!] ?? [],
      error: null,
      isPending: false,
      isLoading: false,
      refetch: vi.fn(),
    };
  },
}));
import { DailyPerformanceModule, TeamPerformanceModule } from "./performance-module";
describe("performance screens", () => {
  beforeEach(() => {
    state.admin = false;
  });
  it("renders the daily screen without showing another executive's selector option", () => {
    const html = renderToStaticMarkup(<DailyPerformanceModule />);
    expect(html).toContain("Update performance");
    expect(html).toContain("No manual report");
    expect(html).not.toContain("debarati d");
  });
  it("scopes company rows to the executive even if a broader result is supplied", () => {
    const html = renderToStaticMarkup(<TeamPerformanceModule />);
    expect(html).toContain("Own company");
    expect(html).not.toContain("Secret other company");
  });
  it("allows admins to review all companies but excludes pre-totalled source rows", () => {
    state.admin = true;
    const html = renderToStaticMarkup(<TeamPerformanceModule />);
    expect(html).toContain("Secret other company");
    expect(html).toContain("All members");
    expect(html).not.toContain("Total CAG");
  });
});
