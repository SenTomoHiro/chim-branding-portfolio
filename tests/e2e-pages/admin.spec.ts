import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { pdfSourceHash, type PdfCacheManifest, type PdfTarget } from "../../lib/pdf-cache";
import type { ContentData } from "../../lib/types";
import { fetchOfficialContent } from "../helpers/official-content";

// All mutation requests must be handled by an explicit fixture; never reach GitHub.
test.beforeEach(async ({ page }) => {
  await page.route("https://api.github.com/**", route =>
    ["GET", "HEAD"].includes(route.request().method()) ? route.fallback() : route.abort("blockedbyclient"));
});

const base = "/chim-branding-portfolio";
const repoApi = "https://api.github.com/repos/SenTomoHiro/chim-branding-portfolio";
const release = "https://github.com/SenTomoHiro/chim-branding-portfolio/releases/download/pdf-cache";
const content = await fetchOfficialContent();
const timeline = JSON.parse(readFileSync(new URL("../../data/corridor.json", import.meta.url), "utf8"));
const emptyCache: PdfCacheManifest = { version: 1, targets: {} };
const remote = (value: unknown, sha = "fixture-sha") => ({ content: Buffer.from(JSON.stringify(value)).toString("base64"), sha });

async function mockConnection(page: Page, cache: PdfCacheManifest = emptyCache) {
  await page.route(repoApi, (route) => route.fulfill({ json: { id: 1 } }));
  await page.route(new RegExp(`${repoApi}/git/ref/heads/main\\?v=`), (route) => route.fulfill({ json: { object: { sha: "main-revision" } } }));
  await page.route(`${repoApi}/contents/data/content.json?ref=main`, (route) => route.fulfill({ json: remote(content) }));
  await page.route(`${repoApi}/contents/data/corridor.json?ref=main`, (route) => route.fulfill({ json: remote(timeline) }));
  await page.route(`${repoApi}/contents/data/pdf-cache.json?ref=main`, (route) => route.fulfill({ json: remote(cache, "cache-sha") }));
}

async function connect(page: Page) {
  await page.getByLabel("Fine-grained personal access token").fill("fixture-token");
  await page.getByRole("button", { name: "连接 GitHub" }).click();
}

async function startDeterministicDrag(page: Page, source: Locator, target: Locator) {
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  await source.dispatchEvent("dragstart", { dataTransfer });
  await target.dispatchEvent("dragenter", { dataTransfer });
  return async () => {
    await target.dispatchEvent("drop", { dataTransfer });
    await source.dispatchEvent("dragend", { dataTransfer });
    await dataTransfer.dispose();
  };
}

test("Pages admin keeps Contents-only auth and uses one generic case editor", async ({ page }) => {
  await mockConnection(page);
  await page.goto(`${base}/admin/`);
  await expect(page.locator(".fieldHint")).toContainText("Contents: Read and write");
  await expect(page.locator(".fieldHint")).not.toContainText("Actions");
  await connect(page);
  await expect(page.locator(".adminCaseList article")).toHaveCount(content.cases.length);
  await page.getByRole("link", { name: "新建案例" }).click();
  await expect(page).toHaveURL(`${base}/admin/cases/?new=1`);
  await expect(page.getByRole("heading", { name: "新建案例" })).toBeVisible();
  await page.getByRole("link", { name: "返回后台" }).click();
  const item = content.cases.find((entry) => entry.id === "N014")!;
  await page.locator(".adminCaseList article").filter({ hasText: item.brandName }).getByRole("link", { name: "编辑" }).click();
  await expect(page.getByLabel("品牌名")).toHaveValue(item.brandName);
  expect(new URL(page.url()).pathname.replace(/\/$/, "")).toBe(`${base}/admin/cases`);
  expect(new URL(page.url()).searchParams.get("id")).toBe(item.id);
});

test("Pages admin uploads case media without calling the Pages or Actions API", async ({ page }) => {
  const uploads: Buffer[] = [];
  const uploadedAt = "2026-11-29T07:00:00.000Z";
  const image = await sharp({ create: { width: 32, height: 24, channels: 3, background: "#b0662f" } }).webp().toBuffer();
  let saved: ContentData | undefined;
  let actionsCalls = 0;
  page.on("request", (request) => { if (new URL(request.url()).pathname.includes("/actions/")) actionsCalls += 1; });
  await mockConnection(page);
  await page.route(new RegExp(`${repoApi}/contents/public/media/cases/`), async (route) => {
    uploads.push(Buffer.from((route.request().postDataJSON() as { content: string }).content, "base64"));
    await route.fulfill({ json: { content: { sha: `upload-${uploads.length}` }, commit: { committer: { date: uploadedAt } } } });
  });
  await page.route(`${repoApi}/contents/data/content.json`, async route => {
    saved = JSON.parse(Buffer.from(route.request().postDataJSON().content, "base64").toString("utf8")) as ContentData;
    await route.fulfill({ json: { content: { sha: "saved-content" } } });
  });
  await page.goto(`${base}/admin/cases/?new=1`);
  await connect(page);
  const videoBase64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 32;
    const ink = canvas.getContext("2d")!;
    const stream = canvas.captureStream(20);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = event => chunks.push(event.data);
    const done = new Promise<void>(resolve => { recorder.onstop = () => resolve(); });
    recorder.start();
    for (let i = 0; i < 4; i++) {
      ink.fillStyle = i % 2 ? "#b0662f" : "#12203a";
      ink.fillRect(0, 0, 48, 32);
      await new Promise(resolve => setTimeout(resolve, 60));
    }
    recorder.stop();
    await done;
    stream.getTracks().forEach(track => track.stop());
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
    return btoa(String.fromCharCode(...bytes));
  });
  const video = Buffer.from(videoBase64, "base64");
  await page.locator('.bodyMediaActions input[type="file"]').setInputFiles([
    { name: "first.webp", mimeType: "image/webp", buffer: image },
    { name: "second.webp", mimeType: "image/webp", buffer: image },
    { name: "clip.webm", mimeType: "video/webm", buffer: video },
  ]);
  await expect(page.locator(".caseEditor [data-media-id]")).toHaveCount(3);
  expect(uploads).toEqual([image, image, video]);
  await expect(page.locator('[data-media-role="cover"]')).toContainText("封面");
  await expect(page.locator('[data-media-role="hero"]')).toContainText("详情页首图");
  await page.getByLabel("品牌名").fill("Provenance fixture");
  await page.getByRole("checkbox", { name: "饮品", exact: true }).check();
  await page.getByRole("button", { name: "保存案例" }).click();
  await expect(page.getByText("保存成功", { exact: true })).toBeVisible();
  expect(saved?.cases.at(-1)?.media.map(asset => asset.provenance)).toEqual(
    uploads.map((bytes, index) => ({
      sourceType: "admin-upload", uploadedAt, sha256: createHash("sha256").update(bytes).digest("hex"),
      width: index === 2 ? 48 : 32, height: index === 2 ? 32 : 24,
    })),
  );
  expect(actionsCalls).toBe(0);
});

test("Pages admin detects fresh and stale PDF cache entries before generation", async ({ page }) => {
  const cache: PdfCacheManifest = { version: 1, targets: {
    design: { sourceHash: pdfSourceHash(content, "design"), filename: "portfolio-design.pdf", generatedAt: "2026-09-20T00:00:00.000Z" },
    photography: { sourceHash: "stale", filename: "portfolio-photography.pdf", generatedAt: "2026-09-20T00:00:00.000Z" },
  } };
  await mockConnection(page, cache);
  await page.goto(`${base}/admin/pdf/`); await connect(page);
  const design = page.locator(".pdfAdminActions .pdfGenerateAction").nth(0);
  await expect(design.getByRole("button", { name: "重新生成", exact: true })).toBeVisible();
  await expect(design.getByRole("link", { name: "打开 PDF" })).toHaveAttribute("href", `${release}/portfolio-design.pdf`);
  const photography = page.locator(".pdfAdminActions .pdfGenerateAction").nth(1);
  await expect(photography.getByText("PDF 已过期")).toBeVisible();
  await expect(photography.getByRole("button", { name: "重新生成 PDF" })).toBeVisible();
  await expect(photography.getByRole("link", { name: "打开 PDF" })).toHaveCount(0);
});

test("Pages admin correlates each dispatch to an immutable-revision manifest and updates the current UI", async ({ page }) => {
  const dispatches: Array<{ event_type: string; client_payload: { request_id: string; target: PdfTarget } }> = [];
  const attempts = new Map<PdfTarget, number>();
  let actionsCalls = 0;
  page.on("request", (request) => { if (new URL(request.url()).pathname.includes("/actions/")) actionsCalls += 1; });
  await mockConnection(page);
  await page.route(`${repoApi}/dispatches`, async (route) => { dispatches.push(route.request().postDataJSON() as typeof dispatches[number]); await route.fulfill({ status: 204 }); });
  await page.route(`${repoApi}/contents/data/pdf-cache.json?ref=main-revision`, async (route) => {
    const target = dispatches.at(-1)!.client_payload.target;
    const attempt = (attempts.get(target) || 0) + 1; attempts.set(target, attempt);
    if (attempt === 1) return route.abort("connectionreset");
    const requestId = attempt < 4 ? "older-request" : dispatches.at(-1)!.client_payload.request_id;
    await route.fulfill({ json: remote({ version: 1, targets: { [target]: { sourceHash: attempt === 2 ? "old-source" : pdfSourceHash(content, target), requestId, filename: target.startsWith("case:") ? `${target.slice(5).toLowerCase()}.pdf` : target.startsWith("category:") ? `portfolio-design-${target.slice(9)}.pdf` : `portfolio-${target}.pdf`, generatedAt: "2026-09-21T00:00:00.000Z" } } }) });
  });
  await page.clock.install();
  await page.goto(`${base}/admin/pdf/`); await connect(page);
  const actions = [
    { locator: page.locator(".pdfAdminActions .pdfGenerateAction").nth(0), target: "design" as PdfTarget, href: `${release}/portfolio-design.pdf` },
    { locator: page.locator(".pdfAdminActions .pdfGenerateAction").nth(1), target: "photography" as PdfTarget, href: `${release}/portfolio-photography.pdf` },
    { locator: page.locator(".pdfCategoryGrid article").filter({ hasText: "餐饮" }).locator(".pdfGenerateAction"), target: "category:food" as PdfTarget, href: `${release}/portfolio-design-food.pdf` },
    { locator: page.locator(".pdfCaseManagement article").filter({ hasText: content.cases.find((item) => item.id === "N014")!.brandName }).locator(".pdfGenerateAction"), target: "case:N014" as PdfTarget, href: `${release}/n014.pdf` },
  ];
  for (const action of actions) {
    await action.locator.getByRole("button").click();
    await expect.poll(() => attempts.get(action.target)).toBe(1);
    await expect(action.locator.getByRole("status")).toHaveText("正在生成…");
    for (let attempt = 2; attempt <= 4; attempt += 1) { await page.clock.fastForward(7500); await expect.poll(() => attempts.get(action.target)).toBe(attempt); }
    await expect(action.locator.getByRole("status")).toHaveText("生成成功");
    await expect(action.locator.getByRole("link", { name: "打开 PDF" })).toHaveAttribute("href", action.href);
  }
  expect(dispatches.map((entry) => entry.event_type)).toEqual(actions.map(() => "admin_pdf_generate"));
  expect(dispatches.map((entry) => entry.client_payload.target)).toEqual(actions.map((entry) => entry.target));
  expect(new Set(dispatches.map((entry) => entry.client_payload.request_id)).size).toBe(actions.length);
  expect(actionsCalls).toBe(0);
});

test("N011 fresh cache is reused and both admin surfaces show links without a refresh", async ({ page }) => {
  const target = "case:N011" as const;
  const fresh: PdfCacheManifest = { version: 1, targets: { [target]: { sourceHash: pdfSourceHash(content, target), filename: "n011.pdf", generatedAt: "2026-09-21T09:27:49.436Z" } } };
  await mockConnection(page, fresh);
  await page.goto(`${base}/admin/cases/?id=N011`); await connect(page);
  await expect(page.getByRole("button", { name: "重新生成", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "打开 PDF" })).toHaveAttribute("href", `${release}/n011.pdf`);
  await page.getByRole("link", { name: "PDF 生成" }).click();
  const row = page.locator(".pdfCaseManagement article").filter({ has: page.getByRole("button", { name: "重新生成", exact: true }) }).filter({ hasText: content.cases.find((item) => item.id === "N011")!.brandName });
  await expect(row.getByRole("link", { name: "下载" })).toBeVisible();
});

test("case ordering is handle-only, moves one id, isolates sections and persists existing fields", async ({ page }) => {
  let saved: ContentData | undefined;
  await mockConnection(page);
  await page.route(`${repoApi}/contents/data/content.json`, async (route) => { saved = JSON.parse(Buffer.from((route.request().postDataJSON() as { content: string }).content, "base64").toString()) as ContentData; await route.fulfill({ json: { content: { sha: "saved-sha" } } }); });
  await page.goto(`${base}/admin/`); await connect(page);
  const branding = page.locator('[data-order-type="branding"]');
  const rows = branding.locator("article");
  await expect(rows.first()).toBeVisible();
  const photographyBefore = await page.locator('[data-order-type="photography"] article').evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-case-id")));
  const initial = await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-case-id")!));
  expect(initial.length).toBeGreaterThan(4);
  await expect(rows.first()).not.toHaveAttribute("draggable", "true");
  await expect(rows.first().locator(".dragHandle")).toHaveAttribute("draggable", "true");
  for (const selector of [".adminThumb", ".adminCaseName", ".status", "a", ".dangerText"]) await rows.nth(1).locator(selector).dragTo(rows.nth(3));
  expect(await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-case-id")))).toEqual(initial);

  const activeId = initial[1];
  const targetId = initial[3];
  const finishDrag = await startDeterministicDrag(page, branding.locator(`[data-case-id="${activeId}"] .dragHandle`), branding.locator(`[data-case-id="${targetId}"]`));
  const expected = [initial[0], initial[2], initial[3], initial[1], ...initial.slice(4)];
  await expect.poll(() => rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-case-id")!))).toEqual(expected);
  await finishDrag();
  const moved = await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-case-id")!));
  expect(moved).toEqual(expected); expect(new Set(moved)).toEqual(new Set(initial)); expect(moved).toHaveLength(initial.length);
  const finalOrder = await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-case-id")!));
  await branding.getByRole("button", { name: "保存排序" }).click();
  await expect.poll(() => saved?.defaultOrder).toEqual(finalOrder);
  expect(saved?.photographyCaseOrder).toEqual(content.photographyCaseOrder);
  expect(await page.locator('[data-order-type="photography"] article').evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-case-id")))).toEqual(photographyBefore);
});

test("Pages admin reports the repository dispatch error", async ({ page }) => {
  await mockConnection(page);
  await page.route(`${repoApi}/dispatches`, (route) => route.fulfill({ status: 403, json: { message: "Resource not accessible by personal access token" } }));
  await page.goto(`${base}/admin/pdf/`); await connect(page);
  await page.getByRole("button", { name: "生成 Design Portfolio" }).click();
  await expect(page.locator(".pdfAdminActions").getByRole("status")).toContainText("HTTP 403：Resource not accessible by personal access token");
});

test("PDF generation resumes a persisted request after refresh without a second dispatch", async ({ page }) => {
  const target = "design" as const;
  let requestId = "";
  let complete = false;
  let dispatchCount = 0;
  await mockConnection(page);
  await page.route(`${repoApi}/dispatches`, async (route) => {
    dispatchCount += 1;
    requestId = (route.request().postDataJSON() as { client_payload: { request_id: string } }).client_payload.request_id;
    await route.fulfill({ status: 204 });
  });
  await page.route(`${repoApi}/contents/data/pdf-cache.json?ref=main-revision`, async (route) => {
    const cache: PdfCacheManifest = complete ? { version: 1, targets: { [target]: { requestId, sourceHash: pdfSourceHash(content, target), filename: "portfolio-design.pdf", generatedAt: "2026-10-06T00:00:00.000Z" } } } : emptyCache;
    await route.fulfill({ json: remote(cache) });
  });
  await page.goto(`${base}/admin/pdf/`); await connect(page);
  const action = page.locator(".pdfAdminActions .pdfGenerateAction").nth(0);
  await action.getByRole("button").click();
  await expect.poll(() => dispatchCount).toBe(1);
  // The status appears before the dispatch response has been persisted.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("chim.pdf.pending.v1") ?? "{}").design?.requestId)).toBe(requestId);
  await expect(action.getByRole("status")).toHaveText("正在生成…");
  await page.reload(); await connect(page);
  await expect(action.getByRole("status")).toHaveText("正在生成…");
  expect(dispatchCount).toBe(1);
  complete = true;
  await expect(action.getByRole("status")).toHaveText("生成成功", { timeout: 15_000 });
  await expect(action.getByRole("link", { name: "打开 PDF" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("chim.pdf.pending.v1"))).toBe("{}");
});

test("PDF generation prevents duplicate dispatch and unlocks an expired pending request", async ({ page }) => {
  const target = "design" as const;
  let dispatchCount = 0;
  await page.addInitScript(() => localStorage.setItem("chim.pdf.pending.v1", JSON.stringify({ design: { target: "design", requestId: "expired", sourceHash: "old", startedAt: Date.now() - 10 * 60 * 1000 } })));
  await mockConnection(page);
  await page.route(`${repoApi}/dispatches`, async (route) => { dispatchCount += 1; await route.fulfill({ status: 204 }); });
  await page.goto(`${base}/admin/pdf/`); await connect(page);
  const action = page.locator(".pdfAdminActions .pdfGenerateAction").nth(0);
  await expect(action.getByRole("status")).toContainText("已超时");
  await expect(action.getByRole("button")).toBeEnabled();
  expect(dispatchCount).toBe(0);
  await action.getByRole("button").dblclick();
  await expect.poll(() => dispatchCount).toBe(1);
});

test("case, timeline and PDF searches match names and IDs and combine with existing filters", async ({ page }) => {
  await mockConnection(page);
  const search = page.getByPlaceholder("搜索品牌名、项目名或案例编号");
  const emptyText = "没有符合条件的案例。";
  const sample = content.cases.find(item => item.id === "N003")!;
  await page.goto(`${base}/admin/`);
  await connect(page);
  await search.fill(sample.brandName);
  const caseRows = page.locator(".adminCaseList article");
  await expect(caseRows.filter({ hasText: sample.brandName }).first()).toBeVisible();
  await search.fill("n003");
  await expect(caseRows).toHaveCount(1);
  await expect(caseRows.locator(".dragHandle")).toBeDisabled();
  await expect(caseRows.locator("[draggable=true]")).toHaveCount(0);
  await expect(page.getByText("搜索中不可排序")).toBeVisible();
  await search.fill("没有这家品牌987");
  await expect(caseRows).toHaveCount(0);
  await expect(page.getByText(emptyText, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "清空搜索" }).click();
  await expect(caseRows).toHaveCount(content.cases.length);

  await page.getByRole("link", { name: "时间轴" }).click();
  const timelineRows = page.locator(".timelineRow");
  const member = content.cases.find(item => item.id === "L016")!;
  await search.fill(member.brandName);
  await expect(timelineRows.filter({ hasText: member.brandName }).first()).toBeVisible();
  await search.fill("l016");
  await expect(timelineRows).toHaveCount(1);
  await page.getByLabel("时间轴状态").selectOption("out");
  await expect(timelineRows).toHaveCount(0);
  await expect(page.getByText(emptyText, { exact: true })).toBeVisible();
  await page.getByLabel("时间轴状态").selectOption("in");
  await expect(timelineRows).toHaveCount(1);

  await page.getByRole("link", { name: "PDF 生成" }).click();
  const pdfRows = page.locator(".pdfCaseManagement article");
  await search.fill(sample.brandName);
  await expect(pdfRows.filter({ hasText: sample.brandName }).first()).toBeVisible();
  await search.fill("n003");
  await expect(pdfRows).toHaveCount(1);
  await page.getByLabel("业务", { exact: true }).selectOption("photography");
  await expect(pdfRows).toHaveCount(0);
  await expect(page.getByText(emptyText, { exact: true })).toBeVisible();
  await page.getByLabel("业务", { exact: true }).selectOption("branding");
  await expect(pdfRows).toHaveCount(1);
  const project = content.cases.find(item => item.id === "N016")!;
  await search.fill(project.projectName);
  await expect(pdfRows.filter({ hasText: project.projectName }).first()).toBeVisible();
});

test("legacy timeline defaults, empty-year filtering, view switch and SHA save survive reload", async ({ page }) => {
  await mockConnection(page);
  const legacy = structuredClone(timeline);
  delete legacy.aboutStartYear;
  let file = remote(legacy, "old-timeline-sha");
  let saveCount = 0;
  await page.route(`${repoApi}/contents/data/corridor.json?ref=main`, route => route.fulfill({ json: file }));
  await page.route(`${repoApi}/contents/data/corridor.json`, async route => {
    const request = route.request().postDataJSON();
    expect(request.sha).toBe(saveCount ? "edited-timeline-sha" : "old-timeline-sha");
    expect(request.branch).toBe("main");
    const data = JSON.parse(Buffer.from(request.content, "base64").toString("utf8"));
    expect(data.aboutStartYear).toBe(2019);
    expect(data.years.find((year: { year: number }) => year.year === 2020).groups[0].cases[0].home).toBe(saveCount > 0);
    if (saveCount++) return route.fulfill({ status: 409, json: { message: "SHA mismatch" } });
    file = remote(data, "edited-timeline-sha");
    await route.fulfill({ json: { content: { sha: file.sha } } });
  });
  await page.goto(`${base}/admin/timeline/`);
  await connect(page);
  const search = page.getByPlaceholder("搜索品牌名、项目名或案例编号");
  const preview = page.locator(".timelinePreview[data-view]");
  const row = page.locator('.timelineRow[data-case="L016"]');
  await expect(page.getByLabel("关于页起始年份")).toHaveValue("2018");
  await search.fill("n003");
  await expect(page.locator('.timelineRow[data-case="N003"]').getByLabel("首页显示")).toBeDisabled();
  await search.fill("l016");
  const home = row.getByLabel("首页显示");
  await expect(home).toBeChecked();
  await home.uncheck();
  await expect(preview.locator('[data-year="2020"]')).toHaveCount(0);
  await expect(preview.locator('[data-year="2021"]')).toBeVisible();
  await page.getByRole("button", { name: "关于页视图" }).click();
  await expect(preview.locator('[data-year="2020"] [data-member="L016"]')).toBeVisible();
  await expect(preview.locator('[data-year="2018"]')).toBeVisible();
  await page.getByLabel("关于页起始年份").fill("2019");
  await expect(preview.locator('[data-year="2018"]')).toHaveCount(0);
  await page.getByRole("button", { name: "保存时间轴" }).click();
  await expect(page.getByText("保存成功", { exact: true })).toBeVisible();

  await page.reload();
  await connect(page);
  await search.fill("l016");
  await expect(home).not.toBeChecked();
  await expect(page.getByLabel("关于页起始年份")).toHaveValue("2019");
  await expect(preview.locator('[data-year="2020"]')).toHaveCount(0);
  await home.check();
  await page.getByRole("button", { name: "保存时间轴" }).click();
  await expect(page.getByText(/内容已发生变化，未覆盖/)).toBeVisible();
  expect(saveCount).toBe(2);
});

test("archives retain media previews, not publishing, timeline or PDF actions", async ({ page }) => {
  await mockConnection(page);
  await page.goto(`${base}/admin/`);
  await connect(page);
  const archived = page.locator('article[data-case-id="SL005"]');
  await expect(archived.getByRole("button", { name: "已归档" })).toBeDisabled();
  await expect.poll(() => archived.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('article[data-case-id="L005"] .status')).toBeEnabled();
  await archived.getByRole("link", { name: "编辑" }).click();
  await expect(page.getByLabel(/已归档 · 旧址转至/)).toBeDisabled();
  await expect(page.getByLabel("加入合集 PDF")).toBeDisabled();
  await expect(page.getByRole("button", { name: "生成案例 PDF" })).toHaveCount(0);
  await page.getByRole("link", { name: "时间轴" }).click();
  await expect(page.locator('.timelineRow[data-case="SL004"]')).toBeAttached();
  await expect(page.locator('.timelineRow[data-case="SL005"]')).toHaveCount(0);
  await page.getByRole("link", { name: "PDF 生成" }).click();
  await page.getByPlaceholder("搜索品牌名、项目名或案例编号").fill("SL005");
  const row = page.locator(".pdfCaseManagement article");
  await expect(row).toContainText("已归档");
  await expect(row.getByRole("checkbox")).toBeDisabled();
  await expect(row.getByRole("button")).toHaveCount(0);
});
