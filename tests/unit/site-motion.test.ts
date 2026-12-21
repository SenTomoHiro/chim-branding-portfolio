import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import content from "../../data/content.json";
import cues from "../../app/(portfolio)/motion/cues.json";

describe("portfolio motion", () => {
  it("covers both slots of each live work and excludes retired cases", () => {
    const expected = content.cases.filter(item => item.published).flatMap(({ id }) => [id + "-0", id + "-1"]);
    expect(Object.keys(cues).sort()).toEqual(expected.sort());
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
