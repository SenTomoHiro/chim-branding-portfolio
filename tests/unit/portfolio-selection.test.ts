import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import selection from "../../app/(portfolio)/selection.json";
import content from "../../data/content.json";
import { parseCase } from "../../lib/validation";
import { formatCaseMetadata } from "../../lib/taxonomy";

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
