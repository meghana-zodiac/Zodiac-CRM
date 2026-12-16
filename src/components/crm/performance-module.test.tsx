import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ admin: false, globalOwner: "all" }));
vi.mock("./use-crm-identity", () => ({
  useCrmIdentity: () => ({
    isAdmin: state.admin,
    isLoading: false,
    member: {
      display_name: state.admin ? "Meghana M" : "Edward D",
      access_role: state.admin ? "primary_admin" : "bd_member",
    },
  }),
}));
vi.mock("./owner-filter", () => ({
  useOwnerScope: () => ({ owner: state.globalOwner, setOwner: vi.fn() }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("./calendar-performance", () => ({
  CalendarPerformance: () => <div>Calendar connection controls</div>,
}));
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
        {
          display_name: "Nuzhat K",
          active: true,
          access_status: "approved",
          access_role: "bd_member",
        },
        {
          display_name: "Meghana M",
          active: true,
          access_status: "approved",
          access_role: "primary_admin",
        },
        {
          display_name: "Preetam Sanil",
          active: true,
          access_status: "approved",
          access_role: "primary_admin",
        },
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
      "performance-daily": [
        {
          team_member: "Meghana M",
          date: month.slice(0, 7) + "-01",
          proposals_shared: 987654,
          source_meta: {},
        },
      ],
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
      accounts: [{ id: "admin-client", name: "Admin-only company", owner_name: "Meghana M" }],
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
    state.globalOwner = "all";
  });
  it("renders the daily screen without showing another executive's selector option", () => {
    const html = renderToStaticMarkup(<DailyPerformanceModule />);
    expect(html).toContain("Update performance");
    expect(html).toContain("No manual report");
    expect(html).not.toContain("debarati d");
  });
  it("offers all five date modes without another executive filter", () => {
    const html = renderToStaticMarkup(<DailyPerformanceModule />);
    for (const mode of ["Today", "Single date", "This month", "Choose month", "Custom range"])
      expect(html).toContain(mode);
    expect(html).toContain('value="today" selected=""');
    expect(html).not.toContain('aria-label="Executive"');
  });
  it("keeps admin All Members as a combined BD view with per-person editing disabled", () => {
    state.admin = true;
    const html = renderToStaticMarkup(<DailyPerformanceModule />);
    expect(html).toContain("All BD members");
    expect(html).toContain("Choose an executive in the top member tabs");
    expect(html).not.toContain("987654");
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
    expect(html).not.toContain('aria-label="Executive"');
    expect(html).not.toContain("Total CAG");
    expect(html).not.toContain("Meghana M");
    expect(html).not.toContain("Preetam Sanil");
    expect(html).not.toContain("Admin-only company");
    expect(html).not.toContain("987654");
    expect(html).toContain("Nuzhat K");
  });
  it("hides saved bookings figures while keeping revenue on Team Performance", () => {
    state.admin = true;
    const html = renderToStaticMarkup(<TeamPerformanceModule />);
    expect(html).not.toContain("Bookings");
    expect(html).not.toContain("₹10,00,000");
    expect(html).toContain("Revenue received");
  });
  it("ignores a previously saved admin filter on performance pages", () => {
    state.admin = true;
    state.globalOwner = "Meghana M";
    const html = renderToStaticMarkup(<TeamPerformanceModule />);
    expect(html).toContain("Own company");
    expect(html).toContain("Secret other company");
    expect(html).not.toContain("Admin-only company");
  });
  it("shows the admin's own calendar connection while reviewing a BD executive", () => {
    state.admin = true;
    state.globalOwner = "Nuzhat K";
    const html = renderToStaticMarkup(<DailyPerformanceModule />);
    expect(html).toContain("Calendar connection controls");
    expect(html).toContain("your signed-in account (Meghana M)");
    expect(html).toContain("independently of the executive selected above");
    expect(html).not.toContain("<option>Meghana M</option>");
  });
});
