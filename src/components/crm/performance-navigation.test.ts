import { describe, expect, it } from "vitest";
import { navGroups } from "./nav-data";
describe("performance navigation", () => {
  it("replaces the three old reporting items with two accessible performance pages", () => {
    const items = navGroups.flatMap((g) => g.items);
    expect(
      items.filter((i) => ["/daily-performance", "/team-performance"].includes(i.to)),
    ).toHaveLength(2);
    expect(items.some((i) => ["/poa", "/eod", "/eod-review"].includes(i.to))).toBe(false);
    expect(items.find((i) => i.to === "/team-performance")?.adminOnly).not.toBe(true);
    expect(new Set(items.map((i) => i.to)).size).toBe(items.length);
  });
});
