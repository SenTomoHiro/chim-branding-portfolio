import { publicLibrary } from "../../lib/sort-cases";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import selection from "../../app/(portfolio)/selection.json";
import content from "../../data/content.json";
import { parseCase, parseFeaturedIds } from "../../lib/validation";
import { featuredOrder } from "../../app/(portfolio)/works/filters";
import type { ContentData } from "../../lib/types";
import { formatCaseMetadata } from "../../lib/taxonomy";

const live = content.cases.filter(item => item.published);
const selected = new Set(Object.values(selection).flat());

describe("portfolio selection and case data", () => {
  it("keeps featured projects independent from category films", () => {
    for (const ids of Object.values(selection)) {
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(content.cases.some(item => item.id === id), id).toBe(true);
    }
    const data = content as ContentData;
    const featured = parseFeaturedIds(data.featuredIds, data.cases);
    const expected = publicLibrary(data).map(c => c.id).filter(id => (featured ?? selection.featured).includes(id));
    expect(featuredOrder(publicLibrary(data), featured).map(item => item.id)).toEqual(expected);
    expect(Object.entries(selection).filter(([, ids]) => ids.includes("N011")).map(([name]) => name)).toEqual(["drinks"]);
    expect(selected.has("N011")).toBe(true);
  });

  it("keeps the homepage category posters independent from the reel first frames", async () => {
    const frame = (name: "all" | "drinks") => execFileSync("ffmpeg", [
      "-v", "error", "-i", `public/films/chim-202612/${name}.mp4`,
      "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
    ], { maxBuffer: 8 * 1024 * 1024 });
    const allPoster = await sharp("public/films/chim-202612/all.webp").removeAlpha().raw().toBuffer();
    const drinksPoster = await sharp("public/films/chim-202612/drinks.webp").removeAlpha().raw().toBuffer();
    const allFrame = frame("all");
    const drinksFrame = frame("drinks");
    expect(allPoster).not.toEqual(drinksPoster);
    for (const [poster, firstFrame] of [[allPoster, allFrame], [drinksPoster, drinksFrame]]) {
      expect(poster.length).toBe(firstFrame.length);
      let difference = 0;
      for (let i = 0; i < poster.length; i++) difference += Math.abs(poster[i] - firstFrame[i]);
      expect(difference / poster.length).toBeGreaterThan(4);
    }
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
