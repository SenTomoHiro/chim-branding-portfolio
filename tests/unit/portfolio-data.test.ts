import { describe, expect, it } from "vitest";
import selection from "../../app/(portfolio)/selection.json";
import { caseMotion } from "../../app/(portfolio)/motion/revision";
import { publishedContent, type DeskCase, type DeskState } from "../../components/admin/portfolio-data";
import { getCaseBodyMedia, getCaseCover, getCaseHero } from "../../lib/case-media";
import type { ContentData, PortfolioCase } from "../../lib/types";
import { readFileSync } from "node:fs";

const data: ContentData = JSON.parse(readFileSync("data/content.json", "utf8"));
const order = [...data.defaultOrder, ...data.photographyCaseOrder];
const fixture = (id: string, source = data) => source.cases.find(c => c.id === id)!;
const draft = (): DeskState => ({
  version: 4, base: "base", changes: {}, removed: [], order: [...order], groups: structuredClone(selection),
  picks: {}, uploads: {},
});
function edit(old: PortfolioCase, animated = true): DeskCase {
  return {
    b: old.brandName, p: old.projectName, d: old.intro, h: old.primaryIndustry, v: (old.deliverables || []).join("\n"),
    t: old.business, c: [...old.categories], photos: old.media.filter(m => m.type === "image").map(m => m.id),
    cover: getCaseCover(old)!.id, hero: getCaseHero(old)!.id, pub: old.published, dyn: { cover: animated, hero: animated },
  };
}
function addCase(state: DeskState, pub: boolean) {
  state.changes.Ctest = {
    ...edit(fixture("N013")), b: "试用新案例", pub, photos: ["U1","U2","U3"], cover: "U3", hero: "U3",
  };
  state.order.unshift("Ctest");
  state.groups.featured.unshift("Ctest");
  for (const id of ["U1","U2","U3"]) {
    state.uploads[id] = {
      type: id === "U1" ? "image/jpeg" : "image/webp", width: 800, height: 1200, size: 1800, sha256: "a".repeat(64),
      uploadedAt: "2026-12-24T09:00:00.000Z", name: "私有文件名_" + id + ".jpg",
    };
  }
}

describe("website projection of private case edits", () => {
  it("keeps private drafts, desired films, shot picks and pending motion requests out of production", () => {
    const state = draft();
    state.changes.N013 = edit(fixture("N013")); // No delivered movies.
    state.changes.L005 = { ...edit(fixture("L005")), b: "未公开" };
    state.groups.drinks.unshift("N013");
    state.picks.N013 = { drinks: [state.changes.N013.cover] };
    addCase(state, false);
    const before = JSON.stringify(state);
    const next = publishedContent(data, state, order);
    expect(JSON.stringify(next.content)).toBe(JSON.stringify(data));
    expect(next.paths).toEqual({});
    expect(JSON.stringify(state)).toBe(before);
  });

  it("publishes new artwork by ID with provenance, including independent shared roles but no pending movie", () => {
    const state = draft();
    addCase(state, true);
    const { content, paths } = publishedContent(data, state, order);
    const created = fixture("Ctest", content);
    expect(created.coverAnimated).toBe(false);
    expect(created.heroAnimated).toBe(false);
    expect(getCaseCover(created)?.id).toBe("U3");
    expect(getCaseHero(created)?.id).toBe("U3");
    expect(getCaseBodyMedia(created).map(m => m.id)).toEqual(["U1", "U2"]);
    expect(paths).toEqual({ U1: "public/media/cases/Ctest/U1.jpg", U2: "public/media/cases/Ctest/U2.webp", U3: "public/media/cases/Ctest/U3.webp" });
    expect(created.media[0].provenance).toMatchObject({ sourceType: "admin-upload", sha256: "a".repeat(64), width: 800 });
    expect(JSON.stringify(created)).not.toContain("私有文件名");
    expect(content.cases.slice(0, data.cases.length)).toEqual(data.cases);
    expect(content.defaultOrder[0]).toBe("Ctest");
    expect(content.featuredIds?.[0]).toBe("Ctest");
    expect(publishedContent(content, state, state.order)).toEqual({ content, paths: {} });
  });

  it("preserves unrelated fields, chapters and image layout for a title-only edit", () => {
    const state = draft();
    const old = fixture("N012");
    state.changes.N012 = { ...edit(old), b: "新名称" };
    const next = publishedContent(data, state, order).content;
    expect(fixture("N012", next)).toEqual({ ...old, brandName: "新名称" });
    expect(next.featuredIds).toBeUndefined();
    expect(next.cases.some(c => c.libraryRank)).toBe(false);
  });

  it("falls back to a still on a single image change, and retains the other role's movie and poster", () => {
    const state = draft();
    const old = fixture("N012"), c = edit(old);
    state.changes.N012 = { ...c, hero: c.photos[4] };
    const next = fixture("N012", publishedContent(data, state, order).content);
    expect(next.heroAnimated).toBe(false);
    expect(caseMotion(next, "hero")).toBeUndefined();
    expect(caseMotion(next, "cover")).toEqual(caseMotion(old, "cover"));
    expect(getCaseHero(next)?.id).toBe(c.photos[4]);
    expect(getCaseBodyMedia(next)).toEqual(getCaseBodyMedia(old));
    state.changes.N012 = { ...c, dyn: { cover: false, hero: true } };
    expect(fixture("N012", publishedContent(data, state, order).content)).toEqual({ ...old, coverAnimated: false });
    state.changes.N012 = { ...c, explicit: { cover: true } };
    const first = fixture("N012", publishedContent(data, state, order).content);
    expect(caseMotion(first, "cover")).toBeUndefined();
    expect(first.keepCurrentCoverPoster).toBe(false);
  });

  it("keeps new photography cases at the same global position after reload", () => {
    const state = draft();
    state.orderEdited = false;
    addCase(state, true);
    state.changes.Ctest.t = "photography";
    state.changes.Ctest.c = [];
    const published = publishedContent(data, state, order).content;
    expect(fixture("Ctest",published).libraryRank).toBe(1);
    expect(published.photographyCaseOrder[0]).toBe("Ctest");
    const nextOrder = [...published.defaultOrder, ...published.photographyCaseOrder];
    expect(publishedContent(published, state, nextOrder)).toEqual({ content: published, paths: {} });
    state.orderEdited = true;
    const sorted = publishedContent(published, state, nextOrder).content;
    expect(fixture("Ctest",sorted).libraryRank).toBe(1);
    expect(sorted.featuredIds).toEqual(published.featuredIds);
  });

  it("retains original poster and body roles across a gallery reorder and drops removed IDs from exclusions", () => {
    const state = draft(), old = fixture("N012"), c = edit(old);
    state.changes.N012 = { ...c, photos: [...c.photos].reverse() };
    const next = fixture("N012", publishedContent(data, state, order).content);
    expect(getCaseCover(next)?.id).toBe(c.cover);
    expect(getCaseHero(next)?.id).toBe(c.hero);
    expect(caseMotion(next, "cover")).toEqual(caseMotion(old, "cover"));
    expect(caseMotion(next, "hero")).toEqual(caseMotion(old, "hero"));
    expect(getCaseBodyMedia(next).map(m => m.id)).toEqual(c.photos.slice(2).reverse());
    state.changes.N012 = { ...c, photos: c.photos.slice(1), cover: c.photos[2] };
    const after = fixture("N012", publishedContent(data, state, order).content);
    expect(after.bodyExcludedMediaIds).toEqual([c.hero]);
    expect(getCaseBodyMedia(after).map(m => m.id)).toEqual(c.photos.slice(2));
  });

  it("unpublishes and removes a featured case without leaking discarded edits, changing ranks or losing originals", () => {
    const state = draft(), old = fixture("N012");
    state.removed.push(old.id);
    state.changes[old.id] = { ...edit(old), b: "不公开的编辑", photos: [] };
    const next = publishedContent(data, state, order);
    expect(fixture(old.id, next.content)).toEqual({ ...old, published: false });
    expect(next.paths).toEqual({});
    expect(next.content.featuredIds).toEqual(selection.featured.filter(i => i !== old.id));
    expect(next.content.defaultOrder).toEqual(data.defaultOrder);
    expect(next.content.cases.some(c => c.libraryRank)).toBe(false);
  });

  it("projects an intentional order onto featured members and updates business membership", () => {
    const state = draft();
    const id = data.photographyCaseOrder.find(i => fixture(i).published)!;
    state.order.splice(state.order.indexOf(id), 1);
    state.order.unshift(id);
    state.changes.N013 = { ...edit(fixture("N013"), false), t: "photography", c: [] };
    const next = publishedContent(data, state, order).content;
    expect(fixture(id, next).libraryRank).toBe(1);
    expect(fixture("N013", next).libraryRank).toBe(2);
    expect(next.featuredIds).toBeUndefined();
    expect(next.defaultOrder).not.toContain("N013");
    expect(next.photographyCaseOrder).toContain("N013");
    expect(next.cases.filter(c => !c.published).every(c => !c.libraryRank)).toBe(true);
  });

  it("rejects incomplete, unsafe or duplicate media instead of submitting a broken public version", () => {
    const state = draft();
    addCase(state, true);
    for (const bad of ["/file", "U../1", "U404", state.changes.Ctest.photos[1]]) {
      state.changes.Ctest.photos[0] = bad;
      expect(() => publishedContent(data, state, order)).toThrow();
    }
    state.changes.Ctest.photos[0] = "U1";
    state.uploads.U1.sha256 = "";
    expect(() => publishedContent(data, state, order)).toThrow();
    const missingRole = draft();
    missingRole.changes.N013 = { ...edit(fixture("N013")), hero: "absent" };
    expect(() => publishedContent(data, missingRole, order)).toThrow();
  });
});
