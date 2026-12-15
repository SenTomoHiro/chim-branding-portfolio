import { test } from "@playwright/test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import type { ContentData } from "../../lib/types";
import type { Timeline } from "../../lib/timeline";

type Manifest = Record<string, { recipe: string; variants: { webp: string; avif: string }[] }>;

test("Pages keeps full case and timeline images and a restorable preview for unused media", () => {
  const content: ContentData = JSON.parse(readFileSync("data/content.json", "utf8"));
  const timeline: Timeline = JSON.parse(readFileSync("data/corridor.json", "utf8"));
  const source: Manifest = JSON.parse(readFileSync("public/site-next/images/manifest.json", "utf8"));
  const output: Manifest = JSON.parse(readFileSync("out/assets/images/manifest.json", "utf8"));
  const required = new Set(content.cases.flatMap(c => c.media.map(m => m.src.replace(/^\//, ""))));
  for (const year of timeline.years) for (const group of year.groups) for (const item of group.cases) {
    for (const key of [item.hero, ...item.thumbs]) required.add(key);
  }
  assert.deepEqual(Object.keys(output), Object.keys(source));
  let previews = 0;
  for (const [key, original] of Object.entries(source)) {
    const image = output[key];
    const preview = image.variants.length < original.variants.length;
    if (preview) {
      previews++;
      assert(key.startsWith("media/") && !required.has(key), key);
      assert.deepEqual(image.variants, original.variants.slice(0, 1), key);
      assert.notEqual(image.recipe, original.recipe, key);
    } else {
      assert.deepEqual(image, original, key);
    }
    for (const [i, variant] of original.variants.entries()) {
      for (const src of [variant.webp, variant.avif]) {
        assert.equal(existsSync(src.replace(/^\/site-next\//, "out/assets/")), i < image.variants.length, src);
      }
    }
  }
  assert(previews > 0, "Expected unused variants to be omitted from the Pages package");
});
