import { randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import type { Timeline } from "../../lib/timeline";
import type { ContentData } from "../../lib/types";

const base = "/chim-branding-portfolio/admin/";
const content: ContentData = JSON.parse(readFileSync(new URL("../../data/content.json", import.meta.url), "utf8"));
const timeline: Timeline = JSON.parse(readFileSync(new URL("../../data/corridor.json", import.meta.url), "utf8"));
const id = () => randomUUID().replaceAll("-", "") + "00000000";
const sitePath = "/repos/SenTomoHiro/chim-branding-portfolio";
const json = (value: unknown) => Buffer.from(JSON.stringify(value));
const decode = (value: Buffer) => JSON.parse(value.toString("utf8"));
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const command = (page: Page, name: string) => page.locator('[data-cmd="' + name + '"]');
const cases = (page: Page) => page.locator("#chim-desk article[data-id]");
test.use({ serviceWorkers: "block" });

// Model immutable Git objects separately from the mutable branch. A blob or commit
// on its own must never change what a second editor reads.
function repository() {
  const files = new Map<string, Buffer>();
  files.set("data/content.json", json(content));
  return {
    head: id(), tree: id(), push: true, files, updates: 0,
    blobs: new Map<string, Buffer>(), trees: new Map<string, Map<string, Buffer>>(), commits: new Map<string, string>(),
  };
}

async function mockGitHub(page: Page) {
  const site = repository();
  const state = { site, unauthorized: false, writes: [] as string[] };
  const legacy = structuredClone(timeline);
  delete legacy.aboutStartYear;
  let corridor = { content: json(legacy).toString("base64"), sha: id() };
  const timelineWrites: Timeline[] = [];
  // Even malformed requests never leave the machine. All fixtures come from this checkout.
  await page.route(/^https?:\/\//, async route => {
    const request = route.request();
    const { hostname, pathname, searchParams } = new URL(request.url());
    if (["localhost", "127.0.0.1"].includes(hostname)) return route.continue();
    if (hostname !== "api.github.com") return route.abort("blockedbyclient");
    const method = request.method();
    const reply = (value: unknown, status = 200) => route.fulfill({ json: value, status });
    if (method !== "GET") state.writes.push(method + " " + pathname);
    if (state.unauthorized) return reply({}, 401);
    if (method === "GET" && pathname === "/user") return reply({ login: "fixture" });
    expect(pathname.startsWith(sitePath)).toBe(true);
    const repo = site;
    const path = pathname.slice(sitePath.length);
    if (method === "GET") {
      if (!path) return reply({ permissions: { push: repo.push } });
      if (path === "/git/ref/heads/main") return reply({ object: { sha: repo.head } });
      if (path === "/git/commits/" + repo.head) return reply({ tree: { sha: repo.tree } });
      if (path === "/git/trees/" + repo.tree && searchParams.get("recursive") === "1") {
        const tree = Array.from(repo.files, ([path, data]) => ({ path, mode: "100644", type: "blob", sha: id(), size: data.length }));
        return reply({ tree, truncated: false });
      }
      if (path === "/contents/data/corridor.json" && searchParams.get("ref") === "main") return reply(corridor);
      if (path.startsWith("/contents/") && searchParams.get("ref") === repo.head) {
        const file = repo.files.get(path.slice("/contents/".length));
        expect(request.headers().accept).toBe("application/vnd.github.raw+json");
        if (file) return route.fulfill({ body: file, contentType: "application/octet-stream" });
      }
      return reply({}, 404);
    }
    if (!repo.push) return reply({}, 403);
    const body = request.postDataJSON();
    if (method === "PUT" && path === "/contents/data/corridor.json") {
      expect(body.branch).toBe("main");
      expect(body.sha).toBe(corridor.sha);
      timelineWrites.push(decode(Buffer.from(body.content, "base64")));
      if (timelineWrites.length > 1) return reply({}, 409);
      corridor = { content: body.content, sha: id() };
      return reply({ content: { sha: corridor.sha } });
    }
    const sha = id();
    if (method === "POST" && path === "/git/blobs") {
      expect(body.encoding).toBe("base64");
      repo.blobs.set(sha, Buffer.from(body.content, "base64"));
      return reply({ sha }, 201);
    }
    if (method === "POST" && path === "/git/trees") {
      expect(body.base_tree).toBe(repo.tree);
      const next = new Map(repo.files);
      for (const entry of body.tree) {
        expect(entry).toMatchObject({ type: "blob", mode: "100644" });
        expect(repo.blobs.has(entry.sha)).toBe(true);
        next.set(entry.path, repo.blobs.get(entry.sha)!);
      }
      repo.trees.set(sha, next);
      return reply({ sha }, 201);
    }
    if (method === "POST" && path === "/git/commits") {
      expect(body.parents).toEqual([repo.head]);
      expect(repo.trees.has(body.tree)).toBe(true);
      repo.commits.set(sha, body.tree);
      return reply({ sha }, 201);
    }
    if (method === "PATCH" && path === "/git/refs/heads/main") {
      expect(body.force).toBe(false);
      expect(repo.commits.has(body.sha)).toBe(true);
      repo.head = body.sha;
      repo.tree = repo.commits.get(body.sha)!;
      repo.files = repo.trees.get(repo.tree)!;
      repo.updates++;
      return reply({ object: { sha: repo.head } });
    }
    return reply({}, 405);
  });
  return { state, timelineWrites };
}

async function connect(page: Page) {
  await page.getByLabel("GitHub Token").fill(randomUUID());
  await button(page, "登录").click();
}

async function open(page: Page, path = "") {
  const fixtures = await mockGitHub(page);
  await page.goto(base + path);
  await connect(page);
  await expect(button(page, "退出")).toBeVisible();
  return fixtures.state;
}

async function save(page: Page) {
  await page.locator(".actionbar").getByRole("button", { name: "保存案例" }).click();
  await expect(page.locator("footer [role=status]")).toContainText("本页已保存");
}

async function dragFirstOverSecond(page: Page, mode: "cases" | "media" | "home") {
  const tiles = page.locator('[data-sort="' + mode + '"]');
  const from = tiles.first().locator(".media"), to = tiles.nth(1).locator(".media");
  await from.scrollIntoViewIfNeeded();
  const image = await from.locator("img").getAttribute("src");
  const a = (await from.boundingBox())!, b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  const preview = page.locator("#chim-desk .flying");
  for (const ratio of [0.3, 1]) {
    const left = a.x + (b.x - a.x) * ratio, top = a.y + (b.y - a.y) * ratio;
    await page.mouse.move(left + a.width / 2, top + a.height / 2, { steps: 5 });
    await expect(preview.locator("img")).toHaveAttribute("src", image!);
    const box = (await preview.boundingBox())!;
    expect(Math.abs(left - box.x)).toBeLessThan(2);
    expect(Math.abs(top - box.y)).toBeLessThan(2);
  }
  await expect(tiles.nth(1)).toHaveClass(/drop-target/);
  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  await expect(tiles.nth(1).locator(".media img")).toHaveAttribute("src", image!);
}

async function publish(page: Page) {
  page.once("dialog", dialog => dialog.accept());
  await button(page, "发布网站").click();
  await expect(page.getByText(/已提交 .*正在部署/)).toBeVisible();
}

test("a single masked token grants full management, invalid grants can retry without writes", async ({ page }) => {
  const { state } = await mockGitHub(page);
  state.unauthorized = true;
  await page.goto(base);
  await expect(page.locator("input")).toHaveCount(1);
  await expect(page.locator("input")).toHaveAttribute("type", "password");
  await expect(page.locator(".chim-login a, .chim-login details")).toHaveCount(0);
  await connect(page);
  await expect(page.locator("form").getByRole("alert")).toContainText("已过期");
  await expect(page.getByRole("link", {name:"创建新 Token"})).toHaveAttribute("href", /contents=write/);
  await expect(page.getByLabel("GitHub Token")).toHaveValue("");
  state.unauthorized = false;
  state.site.push = false;
  await connect(page);
  await expect(page.locator("form").getByRole("alert")).toContainText("写入权限");
  await expect(page.locator("#chim-desk")).toHaveCount(0);
  state.site.push = true;
  const field = page.getByLabel("GitHub Token");
  await field.fill(randomUUID());
  await field.press("Enter");
  await expect(button(page, "发布网站")).toBeVisible();
  await expect(button(page, "时间轴")).toBeVisible();
  await expect(page.getByText(/团队草稿|启动器|仅编辑|可发布/)).toHaveCount(0);
  await button(page, "发布网站").click();
  await expect(page.getByText(/没有需要发布的变更/)).toBeVisible();
  await button(page,"退出").click();
  await expect(field).toHaveValue("");
  expect(state.writes).toEqual([]);
});

test("edit, remove and restore an existing case without changing the live repository", async ({ page }) => {
  const state = await open(page);
  const search = page.getByLabel("搜索案例");
  const target = content.cases.find(item => item.id === "N014")!;
  await expect(page.getByText(/PDF/)).toHaveCount(0);
  await search.fill(target.brandName);
  await expect(cases(page).first()).toContainText(target.brandName);
  await search.fill("n014");
  await expect(cases(page)).toHaveCount(1);
  await expect(page.locator("[data-sort]")).toHaveCount(0);
  await cases(page).locator(".media").click();
  await expect(page.getByLabel("品牌名")).toHaveValue(target.brandName);
  await page.getByLabel("项目名").fill("修订项目");
  await save(page);
  const card = page.locator('[data-id="N014"]');
  await expect(card).toContainText("修订项目");
  await card.locator(".media").click();
  await button(page, "删除案例").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "移入回收站" }).click();
  await expect(card).toHaveCount(0);
  await command(page, "filter:trash").click();
  await card.getByRole("button", { name: "恢复", exact: true }).click();
  await expect(card).toContainText("修订项目");
  await command(page, "filter:archived").click();
  const archived = page.locator('[data-id="SL005"]');
  await expect(archived.getByRole("button", { name: "编辑", exact: true })).toHaveCount(0);
  await archived.locator(".media").click();
  await expect(page.getByRole("heading", { name: /已归档/ })).toBeVisible();
  await expect(page.locator(".photos img").first()).toBeVisible();
  expect(state.writes).toEqual([]);
});

test("thumbnail movement follows the pointer, preserves unrelated order and supports undo", async ({ page }) => {
  const state = await open(page);
  const order = () => cases(page).evaluateAll(rows => rows.map(row => row.getAttribute("data-id")));
  const before = await order();
  expect(before.length).toBeGreaterThan(2);
  await dragFirstOverSecond(page, "cases");
  expect(await order()).toEqual([before[1], before[0], ...before.slice(2)]);
  await button(page, "撤销").click();
  expect(await order()).toEqual(before);
  await button(page, "首页编排").click();
  await command(page, "zone:featured").click();
  const featured = await order();
  await dragFirstOverSecond(page, "home");
  expect(await order()).toEqual([featured[1], featured[0], ...featured.slice(2)]);
  await button(page, "案例管理").click();
  expect(await order()).toEqual(before);
  await publish(page);
  expect(decode(state.site.files.get("data/content.json")!).featuredIds.slice(0, featured.length)).toEqual([featured[1], featured[0], ...featured.slice(2)]);
  expect(state.site.updates).toBe(1);
});

test("one token publishes originals and preserves animation requests across logins", async ({ page }) => {
  const state = await open(page);
  const { site } = state;
  await command(page, "new").click();
  const brand = "团队试验案例";
  await page.getByLabel("品牌名").fill(brand);
  await page.getByLabel("行业").fill("茶饮");
  await page.getByLabel("案例简介").fill("手动上传两张原图并分别指定动效");
  await page.getByLabel("茶饮", { exact: true }).check();
  await page.getByLabel("发布时在网站展示此案例").check();
  await command(page, "assign:featured").click();
  await command(page, "assign:showreel").click();
  const images = await Promise.all(["#339955", "#585399"].map(async (background, index) => ({
    name: index === 0 ? "封面.webp" : "详情.webp", mimeType: "image/webp",
    buffer: await sharp({ create: { width: 144, height: 96, channels: 3, background } }).webp().toBuffer(),
  })));
  await page.locator("#cm-files").setInputFiles(images);
  await expect(page.locator('[data-sort="media"]')).toHaveCount(2);
  await page.getByLabel("动态封面").check();
  await page.getByLabel("动态 Hero").check();
  await dragFirstOverSecond(page, "media");
  await expect(command(page, "source:cover")).toContainText("图 2");
  await expect(command(page, "source:hero")).toContainText("图 1");
  await save(page);
  const caseId = (await cases(page).first().getAttribute("data-id"))!;
  await expect(cases(page).first()).toContainText(brand);
  await page.getByRole("button", { name: /^Agent 清单/ }).click();
  const jobs = page.locator(".task").filter({ hasText: brand });
  await expect(jobs.filter({ hasText: "制作动态封面" })).toContainText("封面.webp");
  await expect(jobs.filter({ hasText: "制作动态Hero" })).toContainText("详情.webp");
  await expect(jobs.filter({ hasText: "首屏电脑 · 新增入镜" })).toHaveCount(1);
  await expect(jobs.filter({ hasText: "首屏手机 · 新增入镜" })).toHaveCount(1);
  await command(page, "jump:" + caseId + ":showreel").first().click();
  await command(page, "picker").click();
  await button(page, "指定必用图 1").click();
  await page.getByRole("button", { name: /^Agent 清单/ }).click();
  await expect(jobs.filter({ hasText: "必用 详情.webp" })).toHaveCount(2);
  const download = page.waitForEvent("download");
  await button(page, "导出交接包").click();
  const zip = readFileSync(await (await download).path());
  for (const entry of ["Agent清单.md", "manifest.json", "uploads.json"]) expect(zip.includes(entry)).toBe(true);
  for (const file of images) expect(zip.includes(file.buffer)).toBe(true);
  expect(state.writes).toEqual([]);
  page.once("dialog", dialog => dialog.dismiss());
  await button(page, "发布网站").click();
  expect(site.updates).toBe(0);
  let confirmation = "";
  page.once("dialog", async dialog => { confirmation = dialog.message(); await dialog.accept(); });
  await button(page, "发布网站").click();
  await expect(page.getByText(/已提交 .*正在部署/)).toBeVisible();
  expect(confirmation).toContain("GitHub Pages 和阿里云");
  expect(confirmation).toContain(brand);
  expect(confirmation).toContain("成片漏镜");
  expect(confirmation).toContain("本次发布不会生成视频");
  expect(site.updates).toBe(1);
  const published: ContentData = decode(site.files.get("data/content.json")!);
  const item = published.cases.find(c => c.id === caseId)!;
  const [hero, cover] = item.media.map(m => m.id);
  expect(item).toMatchObject({ brandName: brand, published: true, coverMediaId: cover, heroMediaId: hero });
  const saved = decode(site.files.get("data/content.json")!).curation;
  expect(saved.motion[caseId]).toEqual({ hero, cover });
  expect(saved.picks[caseId].showreel).toEqual([hero]);
  expect(published.featuredIds).toContain(caseId);
  for (const [index, mid] of [cover, hero].entries()) {
    const media = item.media.find(m => m.id === mid)!;
    expect(site.files.get("public" + media.src)).toEqual(images[index].buffer);
    expect(media.provenance).toMatchObject({
      sourceType: "admin-upload", width: 144, height: 96,
      sha256: createHash("sha256").update(images[index].buffer).digest("hex"),
    });
  }
  await expect(button(page, "发布网站")).toHaveCount(0);
  await button(page, "退出").click();
  await expect(page.getByLabel("GitHub Token")).toHaveValue("");
  await page.reload();
  await connect(page);
  await expect(button(page, "发布网站")).toBeVisible();
  await page.getByRole("button", { name: /^Agent 清单/ }).click();
  await expect(jobs.filter({ hasText: "制作动态" })).toHaveCount(2);
  await expect(jobs.filter({ hasText: "新增入镜" })).toHaveCount(2);
  await command(page,"cases").click();
  await cases(page).first().locator(".media").click();
  await expect(page.getByLabel("动态封面")).toBeChecked();
  await page.getByLabel("动态封面").uncheck();
  await save(page);
  await publish(page);
  expect(decode(site.files.get("data/content.json")!).curation.motion[caseId]).toEqual({ hero });
});

test("a missing case and required image survive publication of the checklist alone", async ({ page }) => {
  const state = await open(page);
  await command(page, "home").click();
  await command(page, "zone:drinks").click();
  await command(page, "pick:N011").click();
  await expect(page.locator("#cm-aside")).toContainText("茶饮片缺少此案");
  await command(page, "picker").click();
  await button(page, "指定必用图 3").click();
  await page.getByRole("button", { name: /^Agent 清单/ }).click();
  const task = page.locator(".task").filter({ hasText: "N011" }).filter({ hasText: "成片漏镜" });
  await expect(task).toContainText("必用 #3");
  await publish(page);
  await command(page, "reload").click();
  await expect(button(page, "发布网站")).toBeVisible();
  await command(page,"sheet").first().click();
  await expect(task).toContainText("必用 #3");
  await button(page,"发布网站").click();
  await expect(page.getByText(/没有需要发布的变更/)).toBeVisible();
  expect(state.site.updates).toBe(1);
});

test("a new website revision stops publication before a single upload", async ({ page }) => {
  const state = await open(page, "cases/?id=N014");
  await expect(page.getByRole("heading", { name: "编辑案例" })).toBeVisible();
  await page.getByLabel("案例简介").fill("避免覆盖同事的修改");
  await save(page);
  state.site.head = id();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "发布网站").click();
  await expect(page.getByText(/仓库已有更新，未覆盖/)).toBeVisible();
  expect(state.writes).toEqual([]);
});

test("timeline filters, legacy defaults, view switching, optimistic saves and conflict handling", async ({ page }) => {
  const { timelineWrites } = await mockGitHub(page);
  await page.goto(base);
  await connect(page);
  await button(page, "时间轴").click();
  const search = page.getByPlaceholder("搜索品牌名、项目名或案例编号");
  const preview = page.locator(".timelinePreview[data-view]");
  const row = page.locator('.timelineRow[data-case="L016"]');
  await expect(page.getByLabel("关于页起始年份")).toHaveValue("2018");
  await expect(page.locator('.timelineRow[data-case="SL005"]')).toHaveCount(0);
  await search.fill("n003");
  await expect(page.locator('.timelineRow[data-case="N003"]').getByLabel("首页显示")).toBeDisabled();
  await search.fill("l016");
  await page.getByLabel("时间轴状态").selectOption("out");
  await expect(row).toHaveCount(0);
  await page.getByLabel("时间轴状态").selectOption("in");
  const home = row.getByLabel("首页显示");
  await expect(home).toBeChecked();
  await home.uncheck();
  await expect(preview.locator('[data-year="2020"]')).toHaveCount(0);
  await expect(preview.locator('[data-year="2021"]')).toBeVisible();
  await button(page, "关于页视图").click();
  await expect(preview.locator('[data-year="2020"] [data-member="L016"]')).toBeVisible();
  await expect(preview.locator('[data-year="2018"]')).toBeVisible();
  await page.getByLabel("关于页起始年份").fill("2019");
  await expect(preview.locator('[data-year="2018"]')).toHaveCount(0);
  await button(page, "保存时间轴").click();
  await expect(page.getByText("保存成功", { exact: true })).toBeVisible();
  expect(timelineWrites[0].aboutStartYear).toBe(2019);
  expect(timelineWrites[0].years.find(y => y.year === 2020)?.groups[0].cases[0].home).toBe(false);

  await page.goto(base + "timeline/");
  await connect(page);
  await search.fill("l016");
  await expect(home).not.toBeChecked();
  await expect(page.getByLabel("关于页起始年份")).toHaveValue("2019");
  await expect(preview.locator('[data-year="2020"]')).toHaveCount(0);
  await home.check();
  await button(page, "保存时间轴").click();
  await expect(page.getByText(/内容已发生变化，未覆盖/)).toBeVisible();
  expect(timelineWrites).toHaveLength(2);
});

test("published removal and restoration preserve the featured position across sessions", async ({ page }) => {
  const state = await open(page, "cases/?id=N014");
  await button(page, "删除案例").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "移入回收站" }).click();
  await publish(page);
  const live = () => decode(state.site.files.get("data/content.json")!);
  expect(live().featuredIds).not.toContain("N014");
  const position = live().curation.restore.N014.idx.featured;
  await command(page,"reload").click();
  await expect(button(page,"发布网站")).toBeVisible();
  await command(page,"filter:trash").click();
  await command(page,"restore:N014").first().click();
  await publish(page);
  expect(live().featuredIds[position]).toBe("N014");
  expect(live().curation).toBeUndefined();
});

test("unpublished case text and picks stay local even when publishing other changes", async ({ page }) => {
  const state = await open(page);
  await command(page,"new").click();
  await page.getByLabel("品牌名").fill("本地未公开案例");
  await page.getByLabel("茶饮", { exact: true }).check();
  await save(page);
  await expect(page.locator("footer")).toContainText("仅留在本页");
  await button(page,"首页编排").click();
  await command(page,"zone:featured").click();
  await dragFirstOverSecond(page,"home");
  await publish(page);
  expect(state.site.files.get("data/content.json")!.toString()).not.toContain("本地未公开案例");
  await expect(page.getByText(/已提交 .*离开前请导出/)).toBeVisible();
  page.once("dialog", dialog => dialog.dismiss());
  await button(page,"退出").click();
  await expect(button(page,"退出")).toBeVisible();
});
