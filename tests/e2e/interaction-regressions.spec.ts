import { expect, test, type Browser, type Page } from "@playwright/test";
import { casePath } from "../../lib/case-route";
import { caseFullTitle } from "../../lib/case-title";
import type { PortfolioCase } from "../../lib/types";
import { fetchOfficialContent } from "../helpers/official-content";

const content = await fetchOfficialContent();
const byId = (id: string) => content.cases.find((item) => item.id === id)!;
const longTitle = byId("SL001");
const shortTitle = byId("N003");
const mixedTitle = byId("N005");
const first = byId("N024");
const second = byId("N025");
const third = byId("N026");
test.setTimeout(180_000);
const waitForCase = (page: Page, id: string) => page.waitForURL((url) => url.pathname === "/legacy/work" && url.searchParams.get("id") === id);

async function titleMetrics(page: Page, item: PortfolioCase, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto("/legacy" + casePath(item.id));
  const metrics = await page.locator(".detailIntro h1").evaluate((element) => {
    const style = getComputedStyle(element);
    const fontSize = Number.parseFloat(style.fontSize);
    const lineHeight = Number.parseFloat(style.lineHeight);
    const tops: number[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      for (let index = 0; index < (node.textContent?.length || 0); index += 1) {
        if (!node.textContent?.[index].trim()) continue;
        const range = document.createRange();
        range.setStart(node, index); range.setEnd(node, index + 1);
        const top = range.getBoundingClientRect().top;
        if (!tops.some((value) => Math.abs(value - top) < 1)) tops.push(top);
      }
      node = walker.nextNode();
    }
    tops.sort((left, right) => left - right);
    const box = element.getBoundingClientRect();
    return {
      fontSize, lineHeight, lines: tops.length,
      minimumLineStep: tops.length > 1 ? Math.min(...tops.slice(1).map((top, index) => top - tops[index])) : lineHeight,
      clipped: (style.overflowX !== "visible" && element.scrollWidth > element.clientWidth + 1)
        || (style.overflowY !== "visible" && element.scrollHeight > element.clientHeight + 1),
      outsideViewport: box.left < -1 || box.right > innerWidth + 1,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  expect(metrics.clipped, `${caseFullTitle(item)} at ${viewport.width}`).toBe(false);
  expect(metrics.outsideViewport, `${caseFullTitle(item)} at ${viewport.width}`).toBe(false);
  expect(metrics.overflow, `${caseFullTitle(item)} at ${viewport.width}`).toBe(false);
  expect(metrics.minimumLineStep, `${caseFullTitle(item)} at ${viewport.width}`).toBeGreaterThanOrEqual(metrics.fontSize * (viewport.width < 768 ? 0.95 : 0.84));
  if (item.id === longTitle.id && viewport.width < 768) expect(metrics.lines).toBeGreaterThanOrEqual(2);
}

test("detail titles keep readable line boxes at 390, 430 and desktop widths", async ({ page }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 430, height: 932 }, { width: 1440, height: 900 }]) {
    for (const item of [longTitle, shortTitle, mixedTitle]) await titleMetrics(page, item, viewport);
  }
});

async function openFromDrinks(page: Page, item: PortfolioCase) {
  await page.goto("/legacy/drinks");
  const card = page.locator(`[data-case-id="${item.id}"]`);
  await card.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy({top:-Math.min(120, innerHeight / 6),behavior:"instant"}));
  const anchorTop = await card.evaluate((element) => element.getBoundingClientRect().top);
  // Click the visible cover as a person would. Locator.click() scrolls the whole
  // larger desktop image into view first, invalidating the pre-click anchor.
  const cover = (await card.locator(".previewCover img").boundingBox())!;
  const height = await page.evaluate(() => innerHeight);
  const visibleTop = Math.max(0,cover.y), visibleBottom = Math.min(height,cover.y + cover.height);
  expect(visibleBottom).toBeGreaterThan(visibleTop);
  await page.mouse.click(cover.x + cover.width / 2,(visibleTop + visibleBottom) / 2);
  await waitForCase(page, item.id);
  return anchorTop;
}

async function followNext(page: Page, item: PortfolioCase) {
  await page.locator(".nextCase").click();
  await waitForCase(page, item.id);
  await expect(page.getByRole("heading", { name: caseFullTitle(item), exact: true })).toBeVisible();
}

async function closeToCase(page: Page, route: string, item: PortfolioCase, anchorTop: number) {
  await page.getByRole("button", { name: "返回案例列表" }).click();
  await page.waitForURL(new RegExp(`${route.replace("/", "\\/")}$`));
  const card = page.locator(`[data-case-id="${item.id}"]`);
  await expect(card).toBeInViewport();
  const top = await card.evaluate((element) => element.getBoundingClientRect().top);
  expect(Math.abs(top - anchorTop)).toBeLessThanOrEqual(49);
}

test("Next Case preserves the first entry for A to B and A to B to C", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let anchorTop = await openFromDrinks(page, first);
  await followNext(page, second);
  await closeToCase(page, "/legacy/drinks", first, anchorTop);

  anchorTop = await openFromDrinks(page, first);
  await followNext(page, second);
  await followNext(page, third);
  await closeToCase(page, "/legacy/drinks", first, anchorTop);
  await expect(page.locator(`[data-case-id="${first.id}"]`)).toHaveCount(1);
});

test("browser Back traverses Next Case history once and then restores the list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const anchorTop = await openFromDrinks(page, first);
  await followNext(page, second);
  await page.goBack();
  await waitForCase(page, first.id);
  await page.goBack();
  await page.waitForURL(/\/legacy\/drinks$/);
  const card = page.locator(`[data-case-id="${first.id}"]`);
  await expect(card).toBeInViewport();
  expect(Math.abs(await card.evaluate((element) => element.getBoundingClientRect().top) - anchorTop)).toBeLessThanOrEqual(48);
});

async function mobilePage(browser: Browser) {
  const context = await browser.newContext({ baseURL: "http://localhost:3100", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  return { context, page: await context.newPage() };
}

test("mobile quick tap enters once, follows Next and closes to the first entry", async ({ browser }) => {
  const { context, page } = await mobilePage(browser);
  await page.goto("/legacy/drinks");
  const card = page.locator(`[data-case-id="${first.id}"]`);
  await card.scrollIntoViewIfNeeded();
  const anchorTop = await card.evaluate((element) => element.getBoundingClientRect().top);
  await card.locator(".previewCover img").tap();
  await waitForCase(page, first.id);
  await expect(page.locator(`[data-case-id="${first.id}"]`)).toHaveCount(0);
  await followNext(page, second);
  await closeToCase(page, "/legacy/drinks", first, anchorTop);
  await context.close();
});

test("mobile longer tap enters while a drag gesture stays on the list", async ({ browser }) => {
  const { context, page } = await mobilePage(browser);
  const session = await context.newCDPSession(page);
  await page.goto("/legacy/drinks");
  const link = page.locator(`[data-case-id="${first.id}"] a`);
  await link.scrollIntoViewIfNeeded();
  let box = (await link.boundingBox())!;
  let x = box.x + box.width / 2; let y = box.y + Math.min(box.height / 2, 160);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await page.waitForTimeout(360);
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await waitForCase(page, first.id);

  await page.goto("/legacy/drinks");
  await link.scrollIntoViewIfNeeded();
  box = (await link.boundingBox())!; x = box.x + box.width / 2; y = box.y + Math.min(box.height / 2, 220);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 130 }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/legacy\/drinks$/);
  await context.close();
});

test("desktop feed cover and title remain clickable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/legacy/drinks");
  const card = page.locator(`[data-case-id="${first.id}"]`);
  await card.scrollIntoViewIfNeeded();
  await card.hover();
  await expect(card.locator(".previewCover img")).toBeVisible();
  await expect(card.locator(".previewTitle")).toBeVisible();
  await card.locator(".previewCover img").click();
  await waitForCase(page, first.id);
});
