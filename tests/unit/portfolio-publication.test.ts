import { describe, expect, it } from "vitest";
import { caseMotion } from "../../app/(portfolio)/motion/revision";
import selection from "../../app/(portfolio)/selection.json";
import { featuredOrder, filters, matchesFilter, projectsForFilter } from "../../app/(portfolio)/works/filters";
import { getCaseBodyMedia, getCaseCover, getCaseHero, replaceCaseBodyMedia } from "../../lib/case-media";
import { getPublishedCases, libraryOrder, moveWithin, publicLibrary } from "../../lib/sort-cases";
import type { PortfolioCase } from "../../lib/types";
import { parseCase, parseFeaturedIds } from "../../lib/validation";

const makeCase = (id: string): PortfolioCase => ({
  id, brandName: id, projectName: "", business: "branding", primaryIndustry: "", intro: "",
  categories: ["drinks"], published: true, includeInPortfolioPdf: true,
  media: ["a", "b", "c", "d"].map(key => ({ id: key, src: "/media/" + key + ".webp", type: "image", layout: "full" })),
});

describe("publishing case edits", () => {
  it("allows independent role images, preserving their gallery placement and the body when sorted", () => {
    const original = makeCase("N012");
    const item = parseCase({
      ...original, coverMediaId: "c", heroMediaId: "c", libraryRank: 3, bodyExcludedMediaIds: ["a", "b"],
      coverAnimated: false, heroAnimated: true, keepCurrentCoverPoster: false, keepCurrentHeroPoster: true,
      media: [...original.media].reverse(),
    });
    expect(getCaseCover(item)?.id).toBe("c");
    expect(getCaseHero(item)?.id).toBe("c");
    expect(getCaseBodyMedia(item).map(asset => asset.id)).toEqual(["d", "c"]);
    expect(replaceCaseBodyMedia(item, getCaseBodyMedia(item).reverse()).map(asset => asset.id)).toEqual(["c", "d", "b", "a"]);
    expect(item.libraryRank).toBe(3);
    expect(caseMotion(item, "cover")).toBeUndefined();
    expect(caseMotion(item, "hero")?.poster).toContain("/N012-hero.webp");
    expect(getCaseBodyMedia({ ...original, coverMediaId: "d" })).toEqual(original.media.slice(2));
    expect(getCaseBodyMedia({ ...item, bodyExcludedMediaIds: [] })).toEqual(item.media);
    expect(parseCase(JSON.parse(JSON.stringify(item)))).toEqual(item);
  });

  it("never leaves the old poster over an explicit replacement or requests a missing video", () => {
    const base = makeCase("N012");
    expect(caseMotion(base, "cover")?.poster).toContain("/N012-cover.webp");
    expect(caseMotion({ ...base, coverAnimated: false }, "cover")).toBeUndefined();
    expect(caseMotion({ ...base, coverMediaId: "a" }, "cover")).toBeUndefined();
    expect(caseMotion({ ...base, coverMediaId: "d", coverAnimated: true }, "cover")?.poster).toBeUndefined();
    expect(caseMotion({ ...base, coverMediaId: "d", coverAnimated: true }, "cover")?.src).toContain("/N012-cover.mp4");
    expect(caseMotion({ ...base, coverMediaId: "a", keepCurrentCoverPoster: true }, "cover")?.poster).toContain("/N012-cover.webp");
    expect(caseMotion({ ...base, heroAnimated: false, keepCurrentHeroPoster: true }, "hero")).toBeUndefined();
    expect(caseMotion({ ...makeCase("NEW"), heroAnimated: true }, "hero")).toBeUndefined();
    expect(caseMotion(makeCase("L001"), "hero")).toBeUndefined();
  });

  it("admits new works and filters unpublished IDs without resetting an empty homepage selection", () => {
    const a = makeCase("N012"), b = makeCase("NEW"), hidden = { ...makeCase("HIDDEN"), published: false };
    const list = [a, hidden, b];
    const live = getPublishedCases(list, { defaultOrder: [a.id, hidden.id], photographyCaseOrder: [] }, { business: "branding" });
    expect(live).toEqual([a, b]);
    expect(featuredOrder(live)).toEqual([a]);
    expect(featuredOrder(live, [])).toEqual([]);
    expect(featuredOrder(live, [b.id, hidden.id, a.id, b.id])).toEqual([a, b]);
    expect(parseFeaturedIds(undefined, list)).toBeUndefined();
    expect(parseFeaturedIds([b.id, a.id], list)).toEqual([b.id, a.id]);
    expect(parseFeaturedIds([], list)).toEqual([]);
    for (const bad of [[hidden.id], [a.id, a.id], 1, ["absent"]]) {
      expect(() => parseFeaturedIds(bad, list)).toThrow(/首页精选/);
    }
  });

  it("uses the library sequence for every category and featured subset", () => {
    const projects = [...new Set(Object.values(selection).flat())].reverse().map(makeCase);
    for (const project of projects) {
      project.categories = ["food", "ip", "drinks", "other"];
      if (selection.photography.includes(project.id)) { project.business = "photography"; project.categories = []; }
    }
    for (const [filter] of filters) {
      const eligible = projects.filter(item => matchesFilter(item, filter));
      expect(projectsForFilter(projects, filter)).toEqual(eligible);
      expect(featuredOrder(eligible)).toEqual(eligible.filter(item => selection.featured.includes(item.id)));
    }
  });

  it("keeps nonmembers in place on a filtered move and interleaves both businesses", () => {
    const data = { defaultOrder: ["a", "hidden", "b"], photographyCaseOrder: ["p"],
      cases: [makeCase("b"), { ...makeCase("hidden"), published: false }, { ...makeCase("p"), business: "photography" as const, libraryRank: 1 }, makeCase("a")] };
    expect(libraryOrder(data)).toEqual(["p", "a", "hidden", "b"]);
    expect(publicLibrary(data).map(c => c.id)).toEqual(["p", "a", "b"]);
    const all = ["a", "b", "c", "d", "e", "f"];
    const subset = ["a", "d", "f"];
    expect(moveWithin(all, subset, 0, 2)).toEqual(["d", "b", "c", "f", "e", "a"]);
    expect(moveWithin(all, subset, 2, 0)).toEqual(["f", "b", "c", "a", "e", "d"]);
    expect(moveWithin(all, [], 0, 1)).toEqual(all);
  });

  it("validates display references without requiring PDF picks", () => {
    const base = makeCase("NEW");
    expect(parseCase(base).published).toBe(true);
    for (const bad of [
      { coverMediaId: "ghost" }, { heroMediaId: 5 }, { heroAnimated: 1 }, { keepCurrentCoverPoster: "yes" },
      { bodyExcludedMediaIds: ["ghost"] }, { bodyExcludedMediaIds: ["a", "a"] }, { libraryRank: 0 }, { libraryRank: 1.5 },
      { media: [base.media[0], base.media[0]] },
    ]) {
      expect(() => parseCase({ ...base, ...bad })).toThrow();
    }
  });
});
