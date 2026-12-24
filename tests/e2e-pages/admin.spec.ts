import { randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import type { ContentData } from "../../lib/types";

const base = "/chim-branding-portfolio/admin/";
const content: ContentData = JSON.parse(readFileSync(new URL("../../data/content.json", import.meta.url), "utf8"));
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

const draftPath = "/repos/SenTomoHiro/chim-portfolio-drafts";
function fixture() {
  const drafts = repository();
  drafts.files.clear();
  drafts.files.set("desk.json", json({ legacy: true }));
  return { site: repository(), drafts, private: true, unauthorized: false, writes: [] as string[] };
}
async function mockGitHub(page: Page, state = fixture()) {
  // Even malformed requests never leave the machine. All fixtures come from this checkout.
  await page.route(/^https?:\/\//, async route => {
    const request = route.request();
    const { hostname, pathname, searchParams } = new URL(request.url());
    if (["localhost", "127.0.0.1"].includes(hostname)) return route.continue();
    if (hostname !== "api.github.com") return route.abort("blockedbyclient");
    const method = request.method();
    const reply = (value: unknown, status = 200) => route.fulfill({ json: value, status });
    const privateRepo = pathname.startsWith(draftPath);
    if (!privateRepo && method !== "GET") state.writes.push(method + " " + pathname);
    if (state.unauthorized) return reply({}, 401);
    if (method === "GET" && pathname === "/user") return reply({ login: "fixture" });
    const prefix = privateRepo ? draftPath : sitePath;
    expect(pathname.startsWith(prefix)).toBe(true);
    const repo = privateRepo ? state.drafts : state.site;
    const path = pathname.slice(prefix.length);
    if (method === "GET") {
      if (!path) return reply({ private: privateRepo && state.private, permissions: { push: repo.push } });
      if (path === "/git/ref/heads/main") return reply({ object: { sha: repo.head } });
      if (path === "/git/commits/" + repo.head) return reply({ tree: { sha: repo.tree } });
      if (path === "/git/trees/" + repo.tree && searchParams.get("recursive") === "1") {
        const tree = Array.from(repo.files, ([path, data]) => ({ path, mode: "100644", type: "blob", sha: id(), size: data.length }));
        return reply({ tree, truncated: false });
      }
      if (path.startsWith("/contents/") && searchParams.get("ref") === repo.head) {
        const file = repo.files.get(path.slice("/contents/".length));
        expect(request.headers().accept).toBe("application/vnd.github.raw+json");
        if (file) return route.fulfill({ body: file, contentType: "application/octet-stream" });
      }
      return reply({}, 404);
    }
    if (!repo.push) return reply({}, 403);
    const body = request.postDataJSON();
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
  return { state };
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
  await page.locator(".actionbar").getByRole("button", { name: "加入待发布" }).click();
  await expect(page.locator("footer [role=status]")).toContainText("已加入待发布");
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
  await expect(button(page, "时间轴")).toHaveCount(0);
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
  const swapped = before.map(id => id === featured[0] ? featured[1] : id === featured[1] ? featured[0] : id);
  expect(await order()).toEqual(swapped);
  await publish(page);
  await command(page, "reload").click();
  await expect(cases(page).first()).toBeVisible();
  expect(await order()).toEqual(swapped);
  await button(page, "发布网站").click();
  await expect(page.getByText(/没有需要发布的变更/)).toBeVisible();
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
  await command(page, "assign:featured").click();
  await command(page, "assign:showreel").click();
  const images = await Promise.all(["#339955", "#585399"].map(async (background, index) => ({
    name: index === 0 ? "封面.webp" : "详情.webp", mimeType: "image/webp",
    buffer: await sharp({ create: { width: 144, height: 96, channels: 3, background } }).webp().toBuffer(),
  })));
  await page.locator("#cm-files").setInputFiles(images);
  await expect(page.locator('[data-sort="media"]')).toHaveCount(2);
  for (const name of ["动态封面", "动态 Hero"]) {
    await expect(page.getByLabel(name)).toBeChecked();
    await expect(page.getByLabel(name)).toBeDisabled();
  }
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
  await expect(page.getByLabel("动态封面")).toBeDisabled();
  await command(page, "assign:featured").click();
  await expect(page.getByLabel("动态 Hero")).toBeDisabled();
  await command(page, "assign:showreel").click();
  await expect(page.getByLabel("动态封面")).not.toBeChecked();
  await page.getByLabel("动态 Hero").check();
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

test("project year is optional and managed directly in a case", async ({ page }) => {
  const state = await open(page, "cases/?id=N012");
  const year = page.getByLabel("项目年份");
  await expect(year).toHaveValue("2026");
  await year.fill("20");
  await page.locator(".actionbar").getByRole("button", { name: "加入待发布" }).click();
  await expect(page.locator("#chim-desk").getByRole("alert")).toContainText("四位数字");
  await year.fill("2025");
  await save(page);
  await publish(page);
  const saved: ContentData = decode(state.site.files.get("data/content.json")!);
  expect(saved.cases.find(c => c.id === "N012")?.year).toBe(2025);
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

test("private drafts survive batch publication, reload and a different browser without leaking text", async ({ page, browser }) => {
  const state = await open(page);
  await command(page,"new").click();
  await expect(page.locator("[data-storage]")).toHaveText("未保存");
  await page.getByLabel("品牌名").fill("未公开案例");
  await expect(page.locator("[data-storage]")).toContainText("未保存");
  await command(page,"save").first().click();
  await expect(page.locator("[data-storage]")).toContainText("云端已保存");
  await expect(cases(page).first()).toContainText("未公开案例");
  await button(page,"首页编排").click();
  await command(page,"zone:featured").click();
  await dragFirstOverSecond(page,"home");
  await publish(page);
  expect(state.site.files.get("data/content.json")!.toString()).not.toContain("未公开案例");
  expect(state.drafts.files.get("desk.json")).toEqual(json({ legacy: true }));
  await button(page,"退出").click();
  const other = await browser.newPage();
  await mockGitHub(other, state);
  await other.goto(base);
  await connect(other);
  await command(other,"filter:draft").click();
  await expect(cases(other).first()).toContainText("未公开案例");
  await other.close();
});

test("first featured case without motion prompts an about film check and follows system appearance", async ({page}) => {
  const { state } = await mockGitHub(page);
  const live = structuredClone(content);
  live.featuredIds = ["N013", "N012"];
  state.site.files.set("data/content.json", json(live));
  await page.emulateMedia({colorScheme:"dark"});
  await page.goto(base);
  await expect(page.locator(".chim-login")).toHaveCSS("background-color","rgb(30, 32, 31)");
  await connect(page);
  await expect(page.locator("#chim-desk")).toHaveCSS("background-color","rgb(30, 32, 31)");
  await command(page, "sheet").first().click();
  await expect(page.locator(".task").filter({hasText:"关于页首屏"})).toContainText("N013");
  await page.emulateMedia({colorScheme:"light"});
  await expect(page.locator("#chim-desk")).toHaveCSS("background-color","rgb(255, 255, 255)");
  await command(page, "home").click();
  await command(page, "zone:featured").click();
  await dragFirstOverSecond(page, "home");
  await command(page, "sheet").first().click();
  await expect(page.locator(".task").filter({hasText:"关于页首屏"})).toHaveCount(0);
  expect(state.writes).toEqual([]);
});

test("batch positions lock both roles, skip mismatches, preserve order and undo as a unit", async ({page}) => {
  const state = await open(page);
  const click = (name:string) => command(page,name).first().click();
  await click("batch");
  await expect(page.locator("[data-batch-id]")).toHaveCount(61);
  await expect(command(page,"cell:N011:cover")).toBeDisabled();
  await expect(command(page,"cell:N013:drinks")).toHaveCount(0);
  await click("choose:N013");
  await click("choose:N005");
  await click("target:featured");
  await click("target:drinks");
  await expect(command(page,"apply-batch")).toHaveText("应用到 2 案");
  await expect(page.locator(".batch-actions")).toContainText("跳过 1");
  await click("apply-batch");
  await expect(command(page,"cell:N013:featured")).toHaveText(/1$/);
  await expect(command(page,"cell:N005:featured")).toHaveText(/4$/);
  await expect(command(page,"cell:N005:drinks")).toHaveText(/2$/);
  for (const id of ["N013","N005"]) for (const role of ["cover","hero"]) {
    await expect(command(page,"cell:"+id+":"+role)).toBeDisabled();
    await expect(command(page,"cell:"+id+":"+role)).toHaveAttribute("aria-pressed","true");
  }
  await click("sheet");
  await expect(page.locator(".task").filter({hasText:"制作动态"}).filter({hasText:"N013"})).toHaveCount(2);
  await expect(page.locator(".task").filter({hasText:"制作动态"}).filter({hasText:"N005"})).toHaveCount(2);
  await click("back");
  await click("undo");
  for (const cmd of ["cell:N013:featured","cell:N005:featured","cell:N005:drinks","cell:N005:hero"])
    await expect(command(page,cmd)).toHaveAttribute("aria-pressed","false");
  expect(state.writes).toEqual([]);
});

test("manual role preferences survive adding and removing the last category across logins", async ({page}) => {
  const state = await open(page);
  const click = (c:string) => command(page,c).first().click();
  const live = () => decode(state.site.files.get("data/content.json")!);
  await click("batch");
  await click("cell:N013:hero");
  await click("cell:N013:food");
  await expect(command(page,"cell:N013:cover")).toBeDisabled();
  await publish(page);
  expect(Object.keys(live().curation.motion.N013).sort()).toEqual(["cover","hero"]);
  expect(live().curation.groups.food.at(0)).toBe("N013");
  expect(live().featuredIds).toBeUndefined();
  await click("reload");
  await click("home");
  await click("zone:food");
  await click("pick:N013");
  await expect(page.locator('[data-quick="cover"]')).toBeDisabled();
  await click("toggle:food");
  await expect(page.locator('[data-quick="cover"]')).not.toBeChecked();
  await expect(page.locator('[data-quick="hero"]')).toBeChecked();
  await publish(page);
  expect(Object.keys(live().curation.motion.N013)).toEqual(["hero"]);
  await click("reload");
  await click("batch");
  await click("open:N013");
  await expect(page.getByLabel("动态封面")).not.toBeChecked();
  await expect(page.getByLabel("动态 Hero")).toBeChecked();
  await page.getByLabel("动态封面").check();
  await page.getByLabel("动态 Hero").uncheck();
  await save(page);
  await expect(command(page, "cell:N013:cover")).toHaveAttribute("aria-pressed","true");
  await expect(command(page, "cell:N013:hero")).toHaveAttribute("aria-pressed","false");
});

test("mobile filters, selection and batch motion preserve locked roles and support undo", async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await open(page);
  const click = (c:string) => command(page,c).first().click();
  await click("batch");
  for (const key of ["category","filter"]) {
    expect((await page.locator("#batch-"+key).boundingBox())!.width).toBeGreaterThan(85);
  }
  await page.locator("#batch-category").selectOption("drinks");
  await page.locator("#batch-filter").selectOption("motion");
  await expect(page.locator("[data-batch-id]")).toHaveCount(0);
  await page.locator("#batch-filter").selectOption("");
  await page.locator("#batch-search").fill("N005");
  await click("choose-all");
  await page.locator("#batch-search").fill("N014");
  await click("choose:N014");
  await page.locator("#batch-mode").selectOption("on");
  await click("target:cover");
  await expect(command(page,"apply-batch")).toContainText("1 案");
  await click("apply-batch");
  await expect(command(page,"cell:N014:cover")).toBeDisabled();
  await page.locator("#batch-search").fill("N005");
  await expect(command(page,"cell:N005:cover")).toHaveAttribute("aria-pressed","true");
  await expect(command(page,"cell:N005:hero")).toHaveAttribute("aria-pressed","false");
  await click("undo");
  await expect(command(page,"cell:N005:cover")).toHaveAttribute("aria-pressed","false");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  expect(state.writes).toEqual([]);
});

test("a disabled film can resume across sessions but replacing its picture queues a remake", async ({page}) => {
  const state = await open(page);
  const click = (c:string) => command(page,c).first().click();
  const live = () => decode(state.site.files.get("data/content.json")!);
  const tone = () => live().cases.find((c:{id:string})=>c.id==="N011");
  await click("batch");
  await click("cell:N011:drinks");
  await click("cell:N011:cover");
  await publish(page);
  expect(tone().coverAnimated).toBe(false);
  await click("reload");
  await click("batch");
  await click("cell:N011:drinks");
  await click("sheet");
  const jobs = page.locator(".task").filter({hasText:"N011"});
  await expect(jobs.filter({hasText:"恢复动态封面"})).toHaveCount(1);
  await publish(page);
  expect(tone().coverAnimated).toBe(true);
  await click("reload");
  await click("batch");
  await click("open:N011");
  await click("source:cover");
  await click("photo:3");
  await save(page);
  await click("sheet");
  await expect(jobs.filter({hasText:"重做动态封面"})).toHaveCount(1);
  await publish(page);
  expect(tone().coverAnimated).toBe(false);
  expect(live().curation.motion.N011.cover).toBe(tone().coverMediaId);
  expect(live().curation.paused?.N011).toBeUndefined();
});

test("the public order, filters, featured membership and film targets share one sequence", async ({page}) => {
  const state = await open(page);
  const click = (key: string) => command(page,key).first().click();
  const rows = () => cases(page).evaluateAll(nodes => nodes.map(n => n.getAttribute("data-id")));
  const original = await rows();
  expect(original.slice(0,3)).toEqual(["N013","N014","N016"]);
  await page.locator("#cm-category").selectOption("drinks");
  expect((await rows()).slice(0,3)).toEqual(["N014","N005","N011"]);
  await dragFirstOverSecond(page,"cases");
  await page.locator("#cm-category").selectOption("all");
  expect(await rows()).toEqual(original.map(id => id === "N014" ? "N005" : id === "N005" ? "N014" : id));
  await click("home");
  await click("zone:featured");
  expect((await rows())[0]).toBe("N016");
  await click("zone:drinks");
  expect((await rows())[0]).toBe("N014");
  await click("undo");
  await click("zone:featured");
  expect((await rows())[0]).toBe("N014");
  await click("sheet");
  await expect(page.locator(".task").filter({hasText:"调整次序"})).toHaveCount(8);
  await expect(page.locator("#cm-text")).toHaveValue(/首屏影片目标名单 +N016 → N009/);
  expect(state.writes).toEqual([]);
});

test("shared picks sync across the editor and all categories, preserving a separate opening cut", async ({page}) => {
  const state = await open(page);
  const click = (key: string) => command(page,key).first().click();
  const wanted = content.cases.find(c => c.id === "N012")!.media.filter(m => m.type === "image");
  await click("open:N012");
  await click("photo:2");
  await click("use:shared");
  await click("photo:3");
  await click("use:showreel");
  await save(page);
  await click("home");
  for (const k of ["featured","drinks","all","showreel"]) {
    await click("zone:"+k);
    await click("pick:N012");
    await click("picker");
    await expect(command(page,"must:2")).toHaveAttribute("aria-pressed",String(k !== "showreel"));
    await expect(command(page,"must:3")).toHaveAttribute("aria-pressed",String(k === "showreel"));
  }
  await click("scope:shared");
  await click("must:4");
  await click("toggle:all");
  await click("toggle:all");
  await click("sheet");
  const tasks = page.locator(".task").filter({hasText:"补指定图"}).filter({hasText:"N012"});
  await expect(tasks.filter({hasText:"必用 #3、#5"})).toHaveCount(2);
  await expect(tasks.filter({hasText:"必用 #4"})).toHaveCount(2);
  await expect(page.locator(".task").filter({hasText:"首页精选 · 补指定图"})).toHaveCount(0);
  await publish(page);
  const updated = decode(state.site.files.get("data/content.json")!);
  expect(updated.curation.picks.N012).toEqual({shared:[wanted[2].id,wanted[4].id],showreel:[wanted[3].id]});
  const item = updated.cases.find((c: {id:string}) => c.id === "N012");
  expect(item.coverMediaId).toBe(wanted[2].id);
  expect(item.media).toEqual(content.cases.find(c => c.id === "N012")!.media);
  expect(updated.curation.motion.N012.cover).toBe(wanted[2].id);
  await click("reload");
  await click("open:N012");
  await expect(command(page,"use:shared")).toHaveAttribute("aria-pressed","true");
  await click("photo:3");
  await expect(command(page,"use:showreel")).toHaveAttribute("aria-pressed","true");
});

test("legacy per-film requests merge without turning historical shots into mandatory picks", async ({page}) => {
  const {state} = await mockGitHub(page);
  const [one,two,three] = content.cases.find(c => c.id === "N012")!.media.map(m=>m.id);
  const picks = {N012:{drinks:[one,two],all:[two,three],showreel:[two]}};
  state.site.files.set("data/content.json", json({...content, curation:{picks}}));
  await page.goto(base);
  await connect(page);
  await command(page,"home").click();
  await command(page,"pick:N012").click();
  await expect(command(page,"scope:shared")).toHaveText("共用图 3");
  await expect(command(page,"scope:showreel")).toHaveText("首屏图 1");
  await publish(page);
  expect(decode(state.site.files.get("data/content.json")!).curation.picks).toEqual({
    N012:{shared:[one,two,three],showreel:[two]},
  });
});

test("autosave keeps original images, picks and motion across browsers, then publishes only one case", async ({page, browser}) => {
  const state = await open(page, "cases/?id=N014");
  await page.getByLabel("项目名").fill("旧案例私密副本");
  await command(page,"save").first().click();
  await expect(page.locator("[data-storage]")).toContainText("云端已保存");
  await command(page,"batch").click();
  await command(page,"cell:N013:hero").click();
  await button(page,"案例管理").click();
  await command(page,"new").click();
  const images = await Promise.all(["#223344", "#aa7733"].map(async (background, index) => ({
    name: index ? "第二张.webp" : "第一张.webp", mimeType: "image/webp",
    buffer: await sharp({ create: { width: 120, height: 80, channels: 3, background } }).webp().toBuffer(),
  })));
  await page.getByLabel("品牌名").fill("自动保存新案例");
  await page.getByLabel("茶饮", {exact: true}).check();
  await page.locator("#cm-files").setInputFiles(images);
  await expect(page.locator('[data-sort="media"]')).toHaveCount(2);
  await command(page, "use:shared").click();
  await command(page, "photo:1").click();
  await command(page, "use:showreel").click();
  await page.getByLabel("动态 Hero").check();
  await expect(page.locator("[data-storage]")).toContainText("未保存");
  await expect(page.locator("[data-storage]")).toContainText("云端已保存", { timeout: 10000 });
  expect(state.writes).toEqual([]);
  const other = await browser.newPage();
  await mockGitHub(other, state);
  await other.goto(base);
  await connect(other);
  await command(other,"filter:draft").click();
  await cases(other).filter({hasText:"自动保存新案例"}).locator(".media").click();
  await expect(other.getByLabel("动态 Hero")).toBeChecked();
  await expect(other.locator("#cm-library")).toContainText("共用图 1 张 · 首屏图 1 张");
  await expect(other.locator('[data-sort="media"] img').first()).toHaveAttribute("src", /^blob:/);
  other.once("dialog", d => d.accept());
  await command(other,"publish-case").first().click();
  await expect(other.locator("[data-storage]")).toContainText("已发布");
  await expect(cases(other).first()).toContainText("自动保存新案例");
  await expect(cases(other).first()).toContainText("已发布");
  const site = decode(state.site.files.get("data/content.json")!);
  const item = site.cases.find((c: {brandName:string}) => c.brandName === "自动保存新案例");
  expect(item.published).toBe(true);
  expect(JSON.stringify(site)).not.toContain("旧案例私密副本");
  expect(site.curation.motion.N013?.hero).toBeUndefined();
  expect(site.curation.picks[item.id]).toEqual({shared:[item.media[0].id], showreel:[item.media[1].id]});
  for (const [j, f] of images.entries()) expect(state.site.files.get("public" + item.media[j].src)).toEqual(f.buffer);
  await command(other, "reload").click();
  await command(other, "filter:draft").click();
  await expect(cases(other).filter({hasText:"自动保存新案例"})).toHaveCount(0);
  await expect(cases(other).first()).toContainText("旧案例私密副本");
  await command(other, "batch").click();
  await expect(command(other,"cell:N013:hero")).toHaveAttribute("aria-pressed","true");
  await other.close();
});

test("refuses a non-private draft repository and recovers local changes after reload", async ({page}) => {
  const {state} = await mockGitHub(page);
  state.private = false;
  await page.goto(base);
  await connect(page);
  await expect(page.locator("[data-sync]")).toContainText("必须为私有");
  await command(page, "new").click();
  await page.getByLabel("项目名").fill("仅在此设备");
  await command(page,"save").first().click();
  await expect(page.locator("[data-storage]")).toContainText("仅本机已保存");
  await page.reload();
  await connect(page);
  await command(page,"filter:draft").click();
  await expect(cases(page).first()).toContainText("仅在此设备");
  expect(state.writes).toEqual([]);
  expect(state.drafts.updates).toBe(0);
});

test("a concurrent private edit blocks stale saves and publication without claiming success", async ({page}) => {
  const state = await open(page, "cases/?id=N014");
  state.drafts.head = id();
  await page.getByLabel("项目名").fill("暂存争议版本");
  await command(page, "save").first().click();
  await expect(page.locator("[data-sync]")).toContainText("未覆盖");
  await expect(page.locator("[data-storage]")).toContainText("未保存");
  expect(state.drafts.updates).toBe(0);
  expect(state.writes).toEqual([]);
});

test("a late save cannot mark newer edits saved and a failed write can retry", async ({ page }) => {
  const state = await open(page);
  const status = page.locator("[data-storage]");
  let release!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/chim-portfolio-drafts/git/refs/heads/main", async route => {
    await paused;
    await route.fallback();
  }, {times:1});
  await command(page, "new").click();
  const field = page.getByLabel("品牌名");
  await field.fill("第一版");
  await expect(status).toContainText("保存中");
  await field.fill("第二版");
  await expect(status).toContainText("未保存");
  release();
  await expect.poll(() => state.drafts.updates).toBe(1);
  await expect(status).toContainText("未保存");
  await page.route("**/chim-portfolio-drafts/git/blobs", route => route.fulfill({status:503, json:{}}), {times:1});
  await command(page,"save").first().click();
  await expect(page.locator("[data-sync]")).toContainText("尚未同步");
  await expect(status).toContainText("未保存");
  await command(page,"retry").click();
  await expect(status).toContainText("云端已保存");
  expect(state.drafts.files.get("workspace.json")!.toString()).toContain("第二版");
  expect(state.writes).toEqual([]);
});

test("a refresh before the cloud timer fires restores the browser journal", async ({page}) => {
  const state = await open(page);
  await command(page,"new").click();
  await page.getByLabel("品牌名").fill("提前刷新");
  await expect(page.locator("[data-storage]")).toContainText("未保存");
  await page.reload();
  await connect(page);
  await command(page,"filter:draft").click();
  await expect(cases(page).first()).toContainText("提前刷新");
  await expect(page.locator("[data-storage]")).toContainText("云端已保存", {timeout:9000});
  expect(state.writes).toEqual([]);
});
