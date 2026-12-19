import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({
  admin: false,
  owner: "all",
  error: false,
  idlePending: false,
  nk: false,
}));
vi.mock("./use-crm-identity", () => ({
  useCrmIdentity: () => ({
    isAdmin: state.admin,
    isLoading: false,
    member: state.nk
      ? { id: "16a4f554-2fa1-4f01-9302-f189b4d3f497", display_name: "Nuzhat K" }
      : {
          id: state.admin ? "admin" : "edward",
          display_name: state.admin ? "Meghana M" : "Edward D",
        },
  }),
}));
vi.mock("./owner-filter", () => ({ useOwnerScope: () => ({ owner: state.owner }) }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (q: unknown) => q,
  useQuery: (q: { queryKey: string[] }) => {
    const data: Record<string, unknown> = {
      bd_team_members: [
        {
          display_name: "Edward D",
          active: true,
          access_status: "approved",
          access_role: "bd_member",
        },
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
      ],
      "performance-daily": [
        {
          team_member: "Edward D",
          date: "2026-12-01",
          calls_made: 0,
          source_meta: { fields: ["calls_made"] },
        },
      ],
      "performance-auto": [
        {
          owner_name: "Edward D",
          event_date: "2026-12-01",
          metrics: {
            calls_made: 5,
            actual_leads: 2,
            proposals_shared: 1,
            vc_meetings: 1,
            f2f_meetings: 0,
            clients_onboarded: 2,
          },
        },
        {
          owner_name: "Nuzhat",
          event_date: "2026-12-01",
          metrics: { calls_made: 9999, actual_leads: 8888 },
        },
      ],
      "performance-monthly": [
        {
          team_member: "Edward D",
          month: "2026-12-01",
          clients_acquired_actual: 7,
          source_meta: { fields: ["clients_acquired_actual"] },
        },
      ],
      activities: [],
    };
    return {
      data: data[q.queryKey[0]!] ?? [],
      error: state.error && q.queryKey[0] === "performance-auto" ? new Error("test failure") : null,
      isPending: state.idlePending && q.queryKey[0] === "performance-daily",
      fetchStatus: "idle",
      refetch: vi.fn(),
    };
  },
}));
import { CrmDisplayNameProvider } from "./crm-display-name";
import { ReportsAnalyticsModule } from "./reports-analytics-module";
describe("Reports and Analytics screens", () => {
  beforeEach(() => {
    state.admin = false;
    state.nk = false;
    state.owner = "all";
    state.error = false;
    state.idlePending = false;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());
  it("shows only the executive’s reconciled performance and no retired commercial workflow", () => {
    const html = renderToStaticMarkup(<ReportsAnalyticsModule view="reports" />);
    expect(html).toContain("Edward D");
    expect(html).not.toContain("Nuzhat");
    expect(html).not.toContain("9999");
    expect(html).toContain("Clients onboarded");
    expect(html).toContain("Follow-up summary");
    expect(html).toContain("Custom range");
    for (const old of ["Signed SLAs", "Deals won", "Open pipeline", "Revenue / Target"])
      expect(html).not.toContain(old);
    expect(html).not.toContain('aria-label="Executive"');
  });
  it("lets admins review approved BD members while respecting the selected member", () => {
    state.admin = true;
    expect(renderToStaticMarkup(<ReportsAnalyticsModule view="reports" />)).toContain("Nuzhat K");
    state.owner = "Nuzhat K";
    const html = renderToStaticMarkup(<ReportsAnalyticsModule view="reports" />);
    expect(html).toContain("Nuzhat K");
    expect(html).not.toContain("Edward D");
    expect(html).not.toContain("Meghana M");
  });
  it("shows NK in her report while retaining the saved reporting identity", () => {
    state.nk = true;
    const html = renderToStaticMarkup(
      <CrmDisplayNameProvider>
        <ReportsAnalyticsModule view="reports" />
      </CrmDisplayNameProvider>,
    );
    expect(html).toContain(">NK<");
    expect(html).toContain("Your summary");
    expect(html).toContain("9,999");
    expect(html).not.toContain("Nuzhat K");
    expect(html).not.toContain("Edward D");
  });
  it("does not display successful-looking figures or enable export after a source failure", () => {
    state.error = true;
    const html = renderToStaticMarkup(<ReportsAnalyticsModule view="reports" />);
    expect(html).toContain("Performance data could not load");
    expect(html).not.toContain("Executive summary");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Export CSV/);
  });
  it("keeps Refresh available after a failure while dependent queries are disabled", () => {
    state.error = true;
    state.idlePending = true;
    const html = renderToStaticMarkup(<ReportsAnalyticsModule view="reports" />);
    const refresh = html.match(/<button([^>]*)>[\s\S]*?Refresh<\/button>/)?.[1];
    expect(refresh).toBeDefined();
    expect(refresh).not.toContain(' disabled=""');
    expect(html).toContain("Performance data could not load");
  });
  it("keeps Analytics to two charts with an accessible data table and export", () => {
    const html = renderToStaticMarkup(<ReportsAnalyticsModule view="analytics" />);
    expect(html).toContain("Activity over time");
    expect(html).toContain("Your activity");
    expect(html).toContain("View trend data");
    expect(html).toContain("Export CSV");
    expect(html).not.toContain("Proposal pipeline value");
    expect(html).not.toContain("Signed SLAs");
  });
});
