import { publicLibrary } from "../../lib/sort-cases";
import { test, expect } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import { featuredOrder } from "../../app/(portfolio)/works/filters";
import { caseMotion } from "../../app/(portfolio)/motion/revision";
import type { ContentData } from "../../lib/types";

const base = "/chim-branding-portfolio";
const data: ContentData = JSON.parse(readFileSync("data/content.json", "utf8"));
const featured = featuredOrder(publicLibrary(data), data.featuredIds);
const first = featured[0];

test("both project lists and the About film use the published homepage selection", async ({page}) => {
  for (const route of ["/","/about/"]) {
    await page.goto(base + route);
    const ids = await page.locator("[data-featured-id]").evaluateAll(rows => rows.map(el => el.getAttribute("data-featured-id")));
    expect(ids).toEqual(featured.map(c => c.id));
    await expect(page.locator(".ed-archive time")).toHaveCount(featured.filter(c => c.year).length);
    await expect(page.locator("link[rel=icon]").first()).toHaveAttribute("href", /favicon\.svg\?v=chim-c/);
    await expect(page.locator(".bl-home-mark .chim-wordmark")).toHaveCount(first ? 1 : route === "/" ? 1 : 0);
    await expect(page.locator(".bl-footer .chim-wordmark")).toBeVisible();
  }
  await expect(page.locator("#craft")).toHaveCount(0);
  if (!first) return;
  await expect(page.locator(".about-case")).toHaveAttribute("href", base + "/work/" + first.id + "/");
  const motion = caseMotion(first,"hero") || caseMotion(first,"cover");
  if (!motion) return;
  const video = page.locator(".bl-about-hero video");
  await expect(video).toHaveAttribute("src", base + motion.src);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await page.locator(".bl-about-hero .sn-play").click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(video).not.toHaveAttribute("src");
  await expect(page.locator(".bl-hero-film img")).toBeVisible();
});

test("unavailable video sticks to the same case and the theme follows the OS without reload", async ({page}) => {
  test.skip(!first);
  await page.route("**/*.mp4*", r => r.abort());
  await page.emulateMedia({colorScheme:"light"});
  await page.goto(base + "/about/");
  const stage = page.locator(".bl-hero-stage");
  await expect(stage).toHaveCSS("background-color","rgb(255, 255, 255)");
  await page.emulateMedia({colorScheme:"dark"});
  await expect(stage).toHaveCSS("background-color","rgb(20, 20, 19)");
  await expect(page.locator(".about-case")).toHaveAttribute("data-about-id",first.id);
  await expect.poll(()=>page.locator(".bl-hero-film img").evaluate((img: HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator(".bl-about-hero .sn-play")).toHaveCount(0);
  await expect(page.locator(".bl-hero-film[data-video-frame]")).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});

test("retired management pages are absent from the export", () => {
  for (const file of ["admin/pdf/index.html","admin/timeline/index.html","CHIM-team.mjs"]) {
    expect(existsSync("out/"+file)).toBe(false);
  }
});
