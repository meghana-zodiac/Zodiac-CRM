import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  admin: false,
  owner: "all",
  error: false,
  member: { id: "edward", display_name: "Edward D" },
  queries: [] as { queryKey: string[]; enabled?: boolean }[],
}));
vi.mock("@/components/crm/use-crm-identity", () => ({
  useCrmIdentity: () => ({
    isAdmin: state.admin,
    isLoading: false,
    member: state.admin ? { id: "admin", display_name: "Meghana M" } : state.member,
  }),
}));
vi.mock("@/components/crm/owner-filter", () => ({
  useOwnerScope: () => ({ owner: state.owner }),
  ownerMatches: (scope: string, name: string) => scope === "all" || scope === name,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({}),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (q: unknown) => q,
  useQuery: (q: { queryKey: string[]; enabled?: boolean }) => {
    state.queries.push(q);
    const key = q.queryKey;
    let data: unknown = [];
    if (key[1] === "home-counts") data = { leads: 12, clients: 3, contacts: 5, trainers: 1 };
    if (key[0] === "bd_team_members")
      data = [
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
      ];
    if (key[0] === "activities")
      data = [
        {
          id: "one",
          title: "Edward follow-up",
          activity_type: "Task",
          status: "Pending",
          owner_name: "Edward D",
          due_date: null,
        },
        {
          id: "two",
          title: "Nuzhat follow-up",
          activity_type: "Task",
          status: "Pending",
          owner_name: "Nuzhat K",
          due_date: null,
        },
      ];
    return {
      data,
      error: state.error && key[0] === "activities" ? new Error("timeout") : null,
      isError: state.error && key[0] === "activities",
      isPending: false,
      refetch: vi.fn(),
    };
  },
}));
import { HomePage } from "./index";
import { CrmDisplayNameProvider, CrmName } from "@/components/crm/crm-display-name";
beforeEach(() => {
  state.admin = false;
  state.owner = "all";
  state.error = false;
  state.member = { id: "edward", display_name: "Edward D" };
  state.queries = [];
});
describe("Simplified Home", () => {
  it("keeps executives in their own scope and defers expandable sections", () => {
    state.owner = "Nuzhat K";
    const html = renderToStaticMarkup(<HomePage />);
    expect(html).toContain("Edward follow-up");
    expect(html).not.toContain("Nuzhat follow-up");
    expect(html).not.toContain("Team today");
    expect(state.queries.find((q) => q.queryKey[1] === "home-counts")?.queryKey[2]).toBe(
      "Edward D",
    );
    expect(state.queries.find((q) => q.queryKey[1] === "home-recent")?.enabled).toBe(false);
    expect(state.queries.find((q) => q.queryKey[0] === "training_requests")?.enabled).toBe(false);
    for (const route of ["/leads", "/accounts", "/tasks", "/meetings"])
      expect(html).toContain(`href="${route}"`);
  });
  it("uses the admin member filter for action rows and counters", () => {
    state.admin = true;
    state.owner = "Nuzhat K";
    const html = renderToStaticMarkup(<HomePage />);
    expect(html).toContain("Nuzhat follow-up");
    expect(html).not.toContain("Edward follow-up");
    expect(html).toContain("Team today");
    expect(state.queries.find((q) => q.queryKey[1] === "home-counts")?.queryKey[2]).toBe(
      "Nuzhat K",
    );
  });
  it("uses NK in the signed-in account's greeting without changing query scope", () => {
    state.member = { id: "16a4f554-2fa1-4f01-9302-f189b4d3f497", display_name: "Nuzhat K" };
    const html = renderToStaticMarkup(
      <CrmDisplayNameProvider>
        <HomePage />
        <span>
          <CrmName name="Nuzhat Khan" />
        </span>
        <span>
          <CrmName name="Edward D" />
        </span>
      </CrmDisplayNameProvider>,
    );
    expect(html).toMatch(/Good (morning|afternoon|evening), NK/);
    expect(html).toContain("<span>NK</span>");
    expect(html).toContain("<span>Edward D</span>");
    expect(state.queries.find((q) => q.queryKey[1] === "home-counts")?.queryKey[2]).toBe(
      "Nuzhat K",
    );
  });

  it("shows the original names to a different viewer even on the Nuzhat filter", () => {
    state.admin = true;
    state.owner = "Nuzhat K";
    const html = renderToStaticMarkup(
      <CrmDisplayNameProvider>
        <HomePage />
        <span>
          <CrmName name="Nuzhat Khan" />
        </span>
      </CrmDisplayNameProvider>,
    );
    expect(html).toContain("<span>Nuzhat Khan</span>");
    expect(html).toContain("Nuzhat K");
    expect(html).not.toContain(">NK<");
  });

  it("shows a failed read clearly instead of presenting zero work", () => {
    state.error = true;
    const html = renderToStaticMarkup(<HomePage />);
    expect(html).toContain("Today’s work could not load.");
    expect(html).not.toContain("No items need attention");
    expect(html).toContain("Retry");
  });
});
