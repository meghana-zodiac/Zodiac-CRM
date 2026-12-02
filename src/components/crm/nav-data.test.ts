import { describe, expect, it } from "vitest";

import { mobileNavItems, navGroups } from "./nav-data";

describe("CRM navigation", () => {
  it("keeps the current core pages with unique destinations", () => {
    const destinations = navGroups.flatMap((group) => group.items.map((item) => item.to));
    expect(new Set(destinations).size).toBe(destinations.length);
    expect(destinations).toEqual(
      expect.arrayContaining([
        "/",
        "/leads",
        "/accounts",
        "/daily-performance",
        "/team-performance",
        "/training-requests",
        "/training-batches",
        "/trainers",
        "/meetings",
        "/calls",
        "/tasks",
      ]),
    );
    expect(destinations).not.toContain("/deals");
  });

  it("keeps CRM Usage administrator-only", () => {
    const usage = navGroups.flatMap((group) => group.items).find((item) => item.to === "/usage");
    expect(usage?.adminOnly).toBe(true);
  });

  it("keeps mobile shortcuts without the retired Deals page", () => {
    expect(mobileNavItems.map((item) => item.to)).toEqual(["/", "/leads", "/accounts"]);
  });
});
