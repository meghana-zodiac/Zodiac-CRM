import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  admin: false,
  owner: "all",
  queries: [] as { queryKey: string[]; enabled?: boolean }[],
}));
vi.mock("./use-crm-identity", () => ({
  useCrmIdentity: () => ({
    isAdmin: state.admin,
    isLoading: false,
    member: { id: "verified-user", display_name: state.admin ? "Meghana M" : "Edward D" },
  }),
}));
vi.mock("./owner-filter", () => ({ useOwnerScope: () => ({ owner: state.owner }) }));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (q: unknown) => q,
  useQuery: (q: { queryKey: string[]; enabled?: boolean }) => {
    state.queries.push(q);
    return { data: [], isPending: false, isFetching: false, error: null };
  },
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    children,
  }: {
    to: string;
    search: { record: string; lookup: string };
    children: React.ReactNode;
  }) => <a href={`${to}?record=${search.record}&lookup=${search.lookup}`}>{children}</a>,
}));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));
import { GlobalSearch, SearchResults } from "./global-search";
beforeEach(() => {
  state.admin = false;
  state.owner = "all";
  state.queries = [];
});
describe("Global search interface", () => {
  it("forces executives to their own member scope even with a different global filter", () => {
    state.owner = "Nuzhat K";
    const html = renderToStaticMarkup(<GlobalSearch open onOpenChange={() => {}} />);
    expect(state.queries[0]?.queryKey[2]).toBe("Edward D");
    expect(html).toContain("Searching your records");
    expect(html).toContain("Type at least 2 characters");
  });
  it("uses the administrator member filter", () => {
    state.admin = true;
    state.owner = "Nuzhat K";
    const html = renderToStaticMarkup(<GlobalSearch open onOpenChange={() => {}} />);
    expect(state.queries[0]?.queryKey[2]).toBe("Nuzhat K");
    expect(html).toContain("Searching Nuzhat K");
  });
  it("groups and links each result directly to its exact record with a fresh lookup token", () => {
    const html = renderToStaticMarkup(
      <SearchResults
        rows={[
          {
            id: "lead-id",
            kind: "Lead",
            title: "Lead Company",
            subtitle: "HR",
            owner_name: "Edward D",
            total_count: 24,
          },
          {
            id: "client-id",
            kind: "Client",
            title: "Client Company",
            subtitle: "Mumbai",
            owner_name: "Edward D",
            total_count: 1,
          },
          {
            id: "contact-id",
            kind: "Contact",
            title: "HR Person",
            subtitle: "Client Company",
            owner_name: "Edward D",
            total_count: 1,
          },
        ]}
        requestId="lookup-one"
        close={() => {}}
      />,
    );
    expect(html).toContain("/leads?record=lead-id&amp;lookup=lookup-one");
    expect(html).toContain("/accounts?record=client-id");
    expect(html).toContain("/contacts?record=contact-id");
    expect(html).toContain("24 matches");
    expect(html).not.toContain("1 matches");
  });
});
