import { expect, test } from "@playwright/test";

const base = "/chim-branding-portfolio";

test("works filters, pagination and return from a detail keep the same project in view", async ({ page }) => {
  await page.goto(`${base}/works/`);
  const cards = page.locator(".ed-project");
  await expect(cards).toHaveCount(24);
  await page.getByRole("button", { name: "加载更多" }).click();
  await expect(cards).toHaveCount(48);
  for (const label of ["茶饮", "餐饮", "IP", "摄影", "其他"]) {
    const filter = page.getByRole("button", { name: label, exact: true });
    await filter.click();
    await expect(filter).toHaveAttribute("aria-pressed", "true");
    await expect(cards.first()).toBeVisible();
  }

  const filter = page.getByRole("button", { name: "茶饮", exact: true });
  await filter.click();
  const chosen = cards.nth(6);
  const id = await chosen.getAttribute("data-case-id");
  expect(id).toBeTruthy();
  const card = page.locator(`[data-case-id="${id}"]`);
  await card.scrollIntoViewIfNeeded();
  const top = await card.evaluate(element => element.getBoundingClientRect().top);
  await card.getByRole("link").click();
  await page.waitForURL(/\/work\/[^/]+\/\?from=works$/);
  await page.goBack();
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => card.evaluate((element, savedTop) => Math.abs(element.getBoundingClientRect().top - savedTop), top)).toBeLessThan(10);
  await card.getByRole("link").click();
  await page.getByRole("link", { name: "作品索引" }).click();
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => card.evaluate((element, savedTop) => Math.abs(element.getBoundingClientRect().top - savedTop), top)).toBeLessThan(10);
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
