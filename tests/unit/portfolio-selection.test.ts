import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import selection from "../../app/(portfolio)/selection.json";
import content from "../../data/content.json";
import { parseCase } from "../../lib/validation";
import { formatCaseMetadata } from "../../lib/taxonomy";
import { matchesFilter, moveSharedFirstToEnd } from "../../app/(portfolio)/works/filters";
import type { ProjectSummary } from "../../app/(portfolio)/project-row";

const live = content.cases.filter(item => item.published);
const selected = new Set(Object.values(selection).flat());

describe("portfolio selection and case data", () => {
  it("keeps featured projects independent from category films", () => {
    for (const ids of Object.values(selection)) {
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(live.some(item => item.id === id), id).toBe(true);
    }
    expect(Object.entries(selection).filter(([, ids]) => ids.includes("N011")).map(([name]) => name)).toEqual(["drinks"]);
    expect(selected.has("N011")).toBe(true);
  });

  it("starts the drinks filter on a different static project from the all view", () => {
    const projects = live as ProjectSummary[];
    const order = new Map([...new Set([...selection.all, ...selection.featured])].map((id, index) => [id, index]));
    const all = projects.filter(project => matchesFilter(project, "all"))
      .sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size));
    const drinks = projects.filter(project => matchesFilter(project, "drinks"))
      .sort((a, b) => {
        const drinksOrder = new Map([...new Set([...selection.drinks, ...selection.featured])].map((id, index) => [id, index]));
        return (drinksOrder.get(a.id) ?? drinksOrder.size) - (drinksOrder.get(b.id) ?? drinksOrder.size);
      });
    expect(all[0]?.id).toBe("N012");
    expect(drinks[0]?.id).toBe("N012");
    expect(moveSharedFirstToEnd(drinks, all[0]?.id)[0]?.id).toBe("N006");
    expect(moveSharedFirstToEnd(drinks, all[0]?.id)).toHaveLength(drinks.length);
  });

  it("round-trips all published records through the admin parser", () => {
    for (const item of live) {
      const parsed = parseCase(item);
      expect(JSON.parse(JSON.stringify(parsed)), item.id).toEqual(item);
      expect(new Set(item.media.map(m => m.id)).size, item.id).toBe(item.media.length);
      for (const media of item.media) expect(existsSync("public" + media.src), media.src).toBe(true);
    }
  });

  it("shows each industry label only once", () => {
    expect(formatCaseMetadata({ business: "branding", categories: ["food"], primaryIndustry: "餐饮" })).toBe("餐饮");
    expect(formatCaseMetadata({ business: "branding", categories: ["drinks", "ip"], primaryIndustry: "茶饮" })).toBe("饮品 / IP · 茶饮");
  });
});
