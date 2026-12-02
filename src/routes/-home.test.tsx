import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  admin: false,
  owner: "all",
  error: false,
  queries: [] as { queryKey: string[]; enabled?: boolean }[],
}));
vi.mock("@/components/crm/use-crm-identity", () => ({
  useCrmIdentity: () => ({
    isAdmin: state.admin,
    isLoading: false,
    member: { display_name: state.admin ? "Meghana M" : "Edward D" },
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
beforeEach(() => {
  state.admin = false;
  state.owner = "all";
  state.error = false;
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
  it("shows a failed read clearly instead of presenting zero work", () => {
    state.error = true;
    const html = renderToStaticMarkup(<HomePage />);
    expect(html).toContain("Today’s work could not load.");
    expect(html).not.toContain("No items need attention");
    expect(html).toContain("Retry");
  });
});
