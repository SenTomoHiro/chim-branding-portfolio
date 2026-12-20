import { describe, expect, it } from "vitest";
import content from "../../data/content.json";
import timeline from "../../data/corridor.json";
import craft from "../../data/craft.json";
import { getCaseBodyMedia } from "../../lib/case-media";
import { groupBodyAssets } from "../../lib/chapters";
import { pairedHalfIds } from "../../lib/media-layout";
import { pdfEditorialHeight, planPdfEditorial } from "../../lib/pdf-editorial";
import { pdfSourceValue } from "../../lib/pdf-cache";
import { getPortfolioPdfCases } from "../../lib/pdf-portfolio";
import { retiredWorkPath, workRedirects } from "../../lib/retired-works";
import { getPublishedCases } from "../../lib/sort-cases";
import type { ContentData } from "../../lib/types";
import { parseCase } from "../../lib/validation";

const data = content as ContentData;
const byId = new Map(data.cases.map(item => [item.id, item]));
const live = getPublishedCases(data.cases, data, { business: "branding" });
const spring = ["N065", "SL001", "N043", "SL002", "SL004"];
const groups = [
  ["/works/", "N045 N046 N047 N048 N052 N053 N055 N056 N057 N058 N059 N060 N061 N062 N064 N067 N074 N076 N077 N078 N080 N083 N085 N086 N087 N090 SL006"],
  ["/work/N065/", "N069 N071 N072 N075"],
  ["/work/N043/", "N041 N042 N088"],
  ["/work/SL002/", "SL003 N063 N082 N089 N073 N066 N084"],
  ["/work/SL004/", "SL005 SL007 N070"],
  ["/work/N024/", "N025 N051 N054 N068"],
];

describe("curated portfolio and retired URLs", () => {
  it("keeps all nine brands, separating the courtyard and ordering the five Springlai stories", () => {
    const ids = live.map(item => item.id);
    expect(live.filter(item => /^春莱(?!小院)/.test(item.brandName)).map(item => item.id)).toEqual(spring);
    expect(ids.slice(ids.indexOf(spring[0]), ids.indexOf(spring[0]) + spring.length)).toEqual(spring);
    expect(live.filter(item => item.brandName.includes("大胡子可可")).map(item => item.id)).toEqual(["N024"]);
    const curated = [...spring, "N024", "N021", "N022", "N023", "N028", "N029", "L012", "F-ITONJUICE"];
    expect(ids).toEqual(expect.arrayContaining(curated));
    expect(new Set(curated.map(id => byId.get(id)!.brandName)).size).toBe(9);
    expect(byId.get("N023")!.brandName).toBe("春莱小院");
  });

  it("opens both eras with VI and keeps complete launches together in the second chapter", () => {
    const eras = [
      { id: "N065", cover: "CL-223", hero: "CL-226", total: 60, campaigns: [
        "CL-024", "CL-015", "CL-016", "CL-039 补制-0628 CL-162 补制-0627",
        "CL-037 CL-158 补制-0601 补制-0602", "CL-017", "CL-028 补制-0582 CL-025 CL-154 补制-0580",
        "CL-030 CL-031 CL-156", "CL-018", "CL-032 补制-0595 补制-0592", "CL-035 CL-036 CL-033",
        "补制-0618 CL-038 补制-0616 CL-160 补制-0614", "CL-020 CL-021 CL-019 补制-0553 补制-0548 补制-0547", "CL-022 补制-0559",
      ] },
      { id: "N043", cover: "CL-046", hero: "CL-047", total: 32, campaigns: [
        "CL-048 CL-049 CL-050 补制-0702 补制-0712",
        "CL-051 CL-168 CL-209 CL-芭乐普通点单首页 CL-171 CL-172 CL-211 补制-0722",
        "CL-074 CL-070 CL-072 CL-杨梅点评起点",
      ] },
    ];
    for (const { id, cover, hero, total, campaigns } of eras) {
      const item = byId.get(id)!;
      expect(item.media).toHaveLength(total);
      expect(item.media.slice(0, 2).map(m => m.id)).toEqual([`${id}-${cover}`, `${id}-${hero}`]);
      const chapters = groupBodyAssets(getCaseBodyMedia(item));
      expect(chapters.map(c => c.section?.title)).toEqual(["整体 VI 更新", "新品"]);
      const launches = chapters[1].assets;
      const series = campaigns.map(group => group.split(" ").map(code => `${id}-${code}`));
      expect(launches.map(m => m.id)).toEqual(series.flat());

      const paired = pairedHalfIds(launches);
      const webPairs = launches.filter(m => paired.has(m.id)).map(m => m.id);
      const print = planPdfEditorial(launches.map(m => ({
        id: m.id, ratio: m.width! / m.height!, layout: m.layout,
      })), { chapter: true });
      const sameLaunch = (ids: string[]) => series.some(group => ids.every(code => group.includes(code)));
      for (let i = 0; i < webPairs.length; i += 2) expect(sameLaunch(webPairs.slice(i, i + 2))).toBe(true);
      for (const block of print) expect(sameLaunch(block.images.map(m => m.id))).toBe(true);
      // Leave room for chapter headings and page furniture within the PDF's 14,400 pt limit.
      expect(pdfEditorialHeight(print) * 72 / 25.4).toBeLessThan(14_000);
    }
  });

  it("uses the current covers and collaboration bag on the timeline", () => {
    const entries = timeline.years.flatMap(year => year.groups.flatMap(group => group.cases));
    for (const id of ["N065", "N028"]) {
      expect(entries.find(entry => entry.id === id)?.hero).toBe(byId.get(id)!.media[0].src.slice(1));
    }
    const bag = byId.get("SL004")!.media.find(m => m.id === "SL004-补制-1078")!;
    expect(entries.find(entry => entry.id === "SL004")?.thumbs).toContain(bag.src.slice(1));
  });

  it("restores the selected development and coffee assets and keeps one animation per envelope series", () => {
    const development = byId.get("SL001")!;
    expect(groupBodyAssets(getCaseBodyMedia(development)).map(c => c.section?.title)).toEqual(["2023年VI更新"]);
    expect(development.media.map(m => m.id)).toEqual(
      "CL-041 CL-239 CL-238 CL-231 CL-232 CL-234 CL-233 CL-042 补制-0632 CL-235 CL-236 CL-237 CL-补原点评".split(" ").map(code => `SL001-${code}`),
    );
    const kv = groupBodyAssets(getCaseBodyMedia(byId.get("SL002")!));
    expect(kv).toHaveLength(9);
    expect(kv[0].assets.map(m => m.id)).toEqual(expect.arrayContaining(["SL002-CL-240", "SL002-CL-241"]));
    expect(kv.find(c => c.section?.title === "春节海报与红包")!.assets.map(m => m.id)).toEqual(
      ["095", "096", "098", "137", "139", "129", "135"].map(code => `SL002-CL-${code}`),
    );
  });

  it("shows the bottle family in one full-width frame and preserves the three selected logo plates", () => {
    const bottles = byId.get("F-ITONJUICE")!.media;
    expect(bottles).toHaveLength(6);
    expect(bottles[5]).toMatchObject({ id: "F-ITONJUICE-ITON-008", layout: "full" });
    expect(byId.get("N028")!.media.slice(2, 5).filter(m => m.portfolioPdfSelected).map(m => m.id))
      .toEqual(["N028-AT-001", "N028-AT-002", "N028-AT-003"]);
  });

  it("keeps the four replacement designs in their chapters and excludes the archived Songkran set", () => {
    const assigned = new Map<string, string>();
    for (const id of ["SL002", "SL004"]) {
      let section = "";
      for (const asset of byId.get(id)!.media) {
        section = asset.section?.title ?? section;
        assigned.set(asset.id, section);
      }
    }
    expect(assigned.get("SL002-补制-0812")).toBe("古早咖啡");
    expect(assigned.get("SL002-补制-0840")).toBe("铁观音");
    expect(assigned.get("SL004-补制-0976")).toBe("龙眼 · 小蓝鸭联名");
    expect(assigned.get("SL004-补制-1058")).toBe("椰子 · TATAN 联名");
    const mature = JSON.stringify(byId.get("N043")!.media);
    expect(mature).not.toMatch(/泼水节|补制-07(?:69|7[012])|vi04-05\.jpg|songkran-(?:01-baa453de37|03-88a7c0c32d|04-d90c12228f)\.webp/i);
  });

  it("sends all 54 historical addresses directly to a live destination, without reviving old listings or PDF sources", () => {
    const references = JSON.stringify([timeline, craft]);
    const book = getPortfolioPdfCases(data, "branding").map(item => item.id);
    expect(workRedirects.size).toBe(54);
    for (const id of ["N031", "N033", "N035", "N036", "N038", "N039"]) {
      expect(retiredWorkPath(id)).toBe("/works/");
      expect(byId.has(id)).toBe(false);
    }
    for (const [target, ids] of groups) {
      if (target !== "/works/") {
        const to = target.split("/")[2];
        expect(retiredWorkPath(to)).toBeUndefined();
        expect(byId.get(to)?.published).toBe(true);
      }
      for (const id of ids.split(" ")) {
        expect(retiredWorkPath(id.toLowerCase()), id).toBe(target);
        expect(references).not.toContain(`"${id}"`);
        expect(references).not.toContain(`/work/${id}/`);
        expect(book).not.toContain(id);
        expect(() => pdfSourceValue(data, `case:${id}`)).toThrow(/已归档/);
        if (id === "N084") continue; // This entry was already folded into SL002 before the migration.
        const old = byId.get(id)!;
        expect(old.published, id).toBe(false);
        expect(() => parseCase({ ...old, published: true }, old)).toThrow(/旧址已跳转/);
      }
    }
  });

  it("does not lock ordinary drafts", () => {
    const draft = { ...byId.get("N065")!, id: "NEW-DRAFT", published: false };
    expect(parseCase({ ...draft, published: true }, draft).published).toBe(true);
    expect(() => pdfSourceValue({ ...data, cases: [draft] }, "case:NEW-DRAFT")).not.toThrow();
  });
});
