import { expect, test } from "@playwright/test";
import { projectsForFilter } from "../../app/(portfolio)/works/filters";
import { getPublishedCases } from "../../lib/sort-cases";
import type { ContentData } from "../../lib/types";

const base = "/chim-branding-portfolio";

test("works filters, pagination and return from a detail keep the same project in view", async ({ page, request }) => {
  const feed: ContentData = await (await request.get(`${base}/data/content.json`)).json();
  const projects = (["branding", "photography"] as const).flatMap(business =>
    getPublishedCases(feed.cases, feed, { business }));
  await page.goto(`${base}/works/`);
  const cards = page.locator(".ed-project");
  await expect(cards).toHaveCount(24);
  await expect(cards.first()).toHaveAttribute("data-case-id", projectsForFilter(projects, "all")[0].id);
  const filterToggle = page.getByRole("button", { name: /筛选作品，当前分类/ });
  await filterToggle.click();
  await page.getByRole("button", { name: "茶饮", exact: true }).click();
  await expect(cards.first()).toHaveAttribute("data-case-id", projectsForFilter(projects, "drinks")[0].id);
  await page.getByRole("button", { name: "全部", exact: true }).click();
  await filterToggle.click();
  await page.getByRole("button", { name: "加载更多" }).click();
  await expect(cards).toHaveCount(48);
  await filterToggle.click();
  for (const label of ["茶饮", "餐饮", "IP", "摄影", "其他"]) {
    const filter = page.getByRole("button", { name: label, exact: true });
    await filter.click();
    await expect(filter).toHaveAttribute("aria-pressed", "true");
    await expect(cards.first()).toBeVisible();
  }

  const filter = page.getByRole("button", { name: "茶饮", exact: true });
  await filter.click();
  await page.keyboard.press("Escape");
  await expect(filterToggle).toBeFocused();
  const chosen = cards.nth(6);
  const id = await chosen.getAttribute("data-case-id");
  expect(id).toBeTruthy();
  const card = page.locator(`[data-case-id="${id}"]`);
  await card.scrollIntoViewIfNeeded();
  const top = await card.evaluate(element => element.getBoundingClientRect().top);
  await card.getByRole("link").click();
  await page.waitForURL(/\/work\/[^/]+\/\?from=works$/);
  await page.goBack();
  await expect(filterToggle).toHaveAccessibleName("筛选作品，当前分类茶饮");
  await expect.poll(() => card.evaluate((element, savedTop) => Math.abs(element.getBoundingClientRect().top - savedTop), top)).toBeLessThan(10);
  await card.getByRole("link").click();
  const returnLink = page.getByRole("link", { name: "作品索引" });
  await expect(returnLink).toHaveAttribute("href", /[?]return=1$/);
  await returnLink.click();
  await expect(filterToggle).toHaveAccessibleName("筛选作品，当前分类茶饮");
  await expect.poll(() => card.evaluate((element, savedTop) => Math.abs(element.getBoundingClientRect().top - savedTop), top)).toBeLessThan(10);
});

test("homepage all and drinks rows have distinct no-hover first frames", async ({ page, request }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`${base}/`);
  const rows = page.locator(".bl-service-row");
  await expect(rows).toHaveCount(6);
  await page.evaluate(() => {
    const section = document.querySelector("#services");
    if (section) window.scrollTo(0, section.getBoundingClientRect().top + window.scrollY);
  });
  const allPoster = rows.nth(0).locator("img");
  const drinksPoster = rows.nth(1).locator("img");
  await expect(allPoster).toHaveAttribute("src", /all\.webp\?v=r286/);
  await expect(drinksPoster).toHaveAttribute("src", /drinks\.webp\?v=r286/);
  await expect.poll(() => allPoster.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect.poll(() => drinksPoster.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.screenshot({ path: testInfo.outputPath("home-category-static.png"), fullPage: false });
  const [allResponse, drinksResponse] = await Promise.all([
    request.get(`${base}/films/chim-202612/all.webp?v=r286`),
    request.get(`${base}/films/chim-202612/drinks.webp?v=r286`),
  ]);
  expect(await allResponse.body()).not.toEqual(await drinksResponse.body());
  await expect.poll(() => rows.nth(0).locator("video").evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
  await expect.poll(() => rows.nth(1).locator("video").evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
});

test("mobile menu and image viewer restore focus and old N084 anchors resolve", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/`);
  const menu = page.getByRole("button", { name: "菜单" });
  await menu.click();
  await expect(page.getByRole("dialog", { name: "网站菜单" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole("dialog").getByRole("link", { name: "服务" }).click();
  await expect(page.getByRole("heading", { name: "设计服务", exact: true })).toBeVisible();

  await page.goto(`${base}/works/`);
  await page.locator(".ed-load").scrollIntoViewIfNeeded();
  await expect(page.locator(".ed-project")).toHaveCount(48);

  await page.goto(`${base}/work/?id=N084#CL-129`);
  await expect(page).toHaveURL(/\/work\/SL002\/#CL-129$/);
  await expect(page.locator("#CL-129")).toHaveCount(1);
  await expect(page.locator(".ed-media-heading")).toHaveCount(9);
  for (const [anchor, kept] of [["CL-130", "129"], ["SL002-CL-134", "129"], ["CL-136", "135"], ["SL002-CL-136", "135"]]) {
    await page.goto(`${base}/work/?id=N084#${anchor}`, { waitUntil: "commit" });
    await expect(page).toHaveURL(new RegExp(`/work/SL002/#${anchor}$`));
    await expect(page.locator(`figure#SL002-CL-${kept} #${anchor}`)).toHaveCount(1);
  }
  const hero = page.locator('[data-media-role="hero"] a');
  await expect(hero.locator("img")).toHaveAttribute("fetchpriority", "high");
  await hero.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "图片查看器" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hero).toBeFocused();

  await page.goto(`${base}/about/#contact`);
  await expect(page.locator("#contact")).toContainText("Sen_TomoHiro");
  await page.goto(`${base}/contact/`);
  await expect(page.getByRole("link", { name: "TomoHiro@foxmail.com" }).first()).toHaveAttribute("href", "mailto:TomoHiro@foxmail.com");
  await expect.poll(() => page.getByRole("img", { name: /二维码/ }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "复制微信号" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已复制微信号" })).toBeVisible();
});

test("retired cards are absent from the static feed; old links keep their query and fragment", async ({ page, request }) => {
  const feed = await (await request.get(`${base}/data/content.json`)).json();
  expect(feed.cases.every((item: { published: boolean }) => item.published)).toBe(true);
  const order = [...feed.defaultOrder, ...feed.photographyCaseOrder];
  expect(order).not.toContain("SL005");
  expect(order.slice(order.indexOf("N065"), order.indexOf("N065") + 5)).toEqual(["N065", "SL001", "N043", "SL002", "SL004"]);
  for (const [source, target] of [
    ["/work/SL005/", "/work/SL004/"], ["/site-next/work/N069/", "/work/N065/"],
    ["/work/?id=sl006", "/works/"], ["/legacy/work/?id=N025", "/work/N024/"],
  ]) {
    await page.goto(`${base}${source}${source.includes("?") ? "&" : "?"}from=works#detail`, { waitUntil: "commit" });
    await expect(page).toHaveURL(`${base}${target}?from=works#detail`);
  }
  await page.goto(`${base}/legacy/print/case/?id=SL005`);
  await expect(page.getByText("找不到 PDF 案例。")).toBeVisible();
});

test("home films respect reduced motion and each category opens its works filter", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(`${base}/`);
  const rows = page.locator(".bl-service-row");
  await expect(rows).toHaveCount(6);
  const links = await rows.evaluateAll(items => items.map(el => ({
    label: el.querySelector("h3")!.textContent!.replace("↗", ""), href: (el as HTMLAnchorElement).href,
  })));
  expect(links.map(link => link.label)).toEqual(["全部", "茶饮", "餐饮", "IP", "摄影", "其他"]);
  await rows.last().scrollIntoViewIfNeeded();
  await expect(page.locator(".bl-home video[src]")).toHaveCount(0);
  await expect(page.locator("footer a[href^='mailto:']")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  for (const { label, href } of links) {
    await page.goto(href);
    await expect(page.getByRole("button", { name: `筛选作品，当前分类${label}` })).toBeVisible();
    await expect(page.locator(".bl-works-count")).toContainText(`${label} ·`);
    await expect(page.locator(".ed-project").first()).toBeVisible();
  }
});
