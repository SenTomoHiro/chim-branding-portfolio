import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import content from "../../data/content.json";
import cues from "../../app/(portfolio)/motion/cues.json";
import { caseMotion } from "../../app/(portfolio)/motion/revision";
import type { ContentData } from "../../lib/types";

describe("portfolio motion", () => {
  it("keeps both legacy cues together independently of publication status", () => {
    const ids = new Set(Object.keys(cues).map(key => key.slice(0, -2)));
    expect(ids.size).toBeGreaterThan(0);
    for (const id of ids) {
      expect(content.cases.some(item => item.id === id), id).toBe(true);
      expect(cues).toHaveProperty(id + "-0");
      expect(cues).toHaveProperty(id + "-1");
    }
  });

  it("publishes only the delivered roles of each public work", () => {
    for (const item of (content as ContentData).cases.filter(item => item.published)) {
      for (const role of ["cover", "hero"] as const) {
        const motion = caseMotion(item, role);
        const active = item[`${role}Animated`];
        if (active !== undefined) expect(!!motion, item.id + "/" + role).toBe(active);
        if (motion) expect(existsSync(`public/motion/cases-r282/${item.id}-${role}.mp4`)).toBe(true);
      }
    }
  });

  it("keeps cutout coordinates inside the corresponding source", () => {
    for (const [key, cue] of Object.entries(cues)) {
      if (typeof cue === "number" || !cue[0]) continue;
      expect(existsSync("public/motion/v1/" + key + ".webp"), key).toBe(true);
      const [width, height, layers] = cue[0] as [number, number, [string, number, number, number, number][]];
      for (const [, x, y, w, h] of layers) {
        expect(x + w, key).toBeLessThanOrEqual(width);
        expect(y + h, key).toBeLessThanOrEqual(height);
      }
    }
  });
});
