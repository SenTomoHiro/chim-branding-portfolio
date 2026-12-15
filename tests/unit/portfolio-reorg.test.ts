import { describe, expect, it } from "vitest";
import content from "../../data/content.json";
import timeline from "../../data/corridor.json";
import craft from "../../data/craft.json";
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
    expect(byId.get("N065")!.media.flatMap(m => m.section ? [m.section.title] : []))
      .toEqual(["22年夏季VI更新", "22年冬季VI更新", "新品"]);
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

  it("sends all 48 historical addresses directly to a live destination, without reviving old listings or PDF sources", () => {
    const references = JSON.stringify([timeline, craft]);
    const book = getPortfolioPdfCases(data, "branding").map(item => item.id);
    expect(workRedirects.size).toBe(48);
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
