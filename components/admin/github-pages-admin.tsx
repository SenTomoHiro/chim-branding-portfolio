"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { prepareUpload, readVideoDimensions } from "./prepare-upload";
import { AdminDashboard } from "./admin-dashboard";
import { AdminHeader } from "./admin-header";
import { TimelineAdmin } from "./timeline-admin";
import { TimelineRepository } from "./timeline-repository";
import { CaseForm } from "./case-form";
import { PdfAdmin } from "./pdf-admin";
import type { PdfGenerator } from "./pdf-generation-panel";
import type { AdminPersistence, UploadedMedia } from "./persistence";
import { caseFullTitle } from "@/lib/case-title";
import { EMPTY_PDF_CACHE, type PdfCacheManifest, type PdfTarget } from "@/lib/pdf-cache";
import { pdfUrl } from "@/lib/pdf-path";
import { clearPdfPending, getPdfPending, isPdfPendingExpired, PDF_PENDING_TIMEOUT_MS, savePdfPending, type PdfPendingRequest } from "@/lib/pdf-pending";
import type { ContentData } from "@/lib/types";

import { repositoryApi as api, adminBranch, writeRepositoryFile } from "./repository-file";

const contentPath = "data/content.json";
const cachePath = "data/pdf-cache.json";
type RemoteFile = { content: string; sha: string };
type RemoteRef = { object: { sha: string } };
type AdminSession = { token: string; data?: ContentData; cache: PdfCacheManifest; sha: string };
let moduleSession: AdminSession = { token: "", cache: EMPTY_PDF_CACHE, sha: "" };
const session = () => typeof window === "undefined" ? moduleSession : ((window as typeof window & { __chimAdminSession?: AdminSession }).__chimAdminSession ||= moduleSession);
const setSession = (next: AdminSession) => { moduleSession = next; if (typeof window !== "undefined") (window as typeof window & { __chimAdminSession?: AdminSession }).__chimAdminSession = next; };

const decode = <T,>(value: string) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\n/g, "")), (character) => character.charCodeAt(0)))) as T;
const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const responseError = async (response: Response, fallback: string) => { const body = await response.json().catch(() => ({})) as { message?: string }; return `${fallback}（HTTP ${response.status}${body.message ? `：${body.message}` : ""}）`; };

export function GitHubAdmin() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [token, setToken] = useState(() => session().token);
  const [data, setData] = useState<ContentData | undefined>(() => session().data);
  const [cache, setCache] = useState<PdfCacheManifest>(() => session().cache);
  const [sha, setSha] = useState(() => session().sha);
  const [status, setStatus] = useState("");
  const isCaseEditor = /\/admin\/cases\/?$/.test(pathname);
  const id = isCaseEditor ? search.get("id") || undefined : undefined;
  const isNew = isCaseEditor && search.get("new") === "1";
  const headers = () => ({ Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" });

  async function save(next: ContentData, message: string) {
    const { sha: nextSha } = await writeRepositoryFile({
      path: contentPath, branch: adminBranch, headers: headers(), message, sha,
      bytes: new TextEncoder().encode(JSON.stringify(next, null, 2) + "\n"),
    });
    setSession({ token, data: next, cache, sha: nextSha }); setData(next); setSha(nextSha);
  }

  async function upload(file: File, caseId: string): Promise<UploadedMedia> {
    if (!file.size) throw new Error("文件为空");
    const type = file.type.startsWith("video/") ? "video" : file.type.startsWith("image/") ? "image" : undefined;
    if (!type) throw new Error("仅支持图片、MP4 或 WebM");
    if (type === "video" && file.size > 25 * 1024 * 1024) throw new Error("视频必须在 25MiB 以内");
    const prepared = type === "image" ? await prepareUpload(file) : { file, ...await readVideoDimensions(file), note: undefined };
    const { width, height, note } = prepared;
    if (!width || !height) throw new Error("无法读取媒体宽高，请检查文件格式");
    file = prepared.file;
    const bytes = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    const safeId = caseId.replace(/[^a-zA-Z0-9_-]/g, "-") || "new-case";
    const ext = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || (type === "video" ? "mp4" : "webp");
    const path = `public/media/cases/${safeId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const { committedAt } = await writeRepositoryFile({ path, branch: adminBranch, headers: headers(),
      bytes: new Uint8Array(bytes), message: `Upload media for ${safeId}` });
    return {
      type, src: `/${path.replace("public/", "")}`, note,
      provenance: { sourceType: "admin-upload", uploadedAt: new Date(committedAt || Date.now()).toISOString(), sha256, width, height },
    };
  }

  const persistence = useMemo<AdminPersistence>(() => ({
    saveCase: async (item, isEdit) => { if (!data) throw new Error("内容未加载"); const exists = data.cases.some((entry) => entry.id !== item.id && entry.brandName === item.brandName && entry.projectName === item.projectName); if (exists) throw new Error("品牌名与项目名组合已存在，请使用唯一标题。"); const previous = data.cases.find((entry) => entry.id === item.id); const cases = isEdit ? data.cases.map((entry) => entry.id === item.id ? item : entry) : [...data.cases, item]; let defaultOrder = data.defaultOrder.filter((entry) => entry !== item.id); let photographyCaseOrder = data.photographyCaseOrder.filter((entry) => entry !== item.id); if (item.business === "photography") photographyCaseOrder = [...photographyCaseOrder, item.id]; else defaultOrder = [...defaultOrder, item.id]; if (previous?.business === item.business) { defaultOrder = item.business === "branding" ? data.defaultOrder : defaultOrder; photographyCaseOrder = item.business === "photography" ? data.photographyCaseOrder : photographyCaseOrder; } await save({ ...data, cases, defaultOrder, photographyCaseOrder }, `${isEdit ? "Update" : "Add"} portfolio case: ${caseFullTitle(item)}`); },
    deleteCase: async (item) => { if (!data) throw new Error("内容未加载"); await save({ ...data, cases: data.cases.filter((entry) => entry.id !== item.id), defaultOrder: data.defaultOrder.filter((entry) => entry !== item.id), photographyCaseOrder: data.photographyCaseOrder.filter((entry) => entry !== item.id) }, `Delete portfolio case: ${caseFullTitle(item)}`); },
    saveOrder: async (order, type) => { if (!data) throw new Error("内容未加载"); const valid = new Set(data.cases.filter((item) => type === "photography" ? item.business === "photography" : item.business === "branding").map((item) => item.id)); const complete = [...new Set(order.filter((item) => valid.has(item)))].concat([...valid].filter((item) => !order.includes(item))); await save(type === "photography" ? { ...data, photographyCaseOrder: complete } : { ...data, defaultOrder: complete }, `Reorder ${type} portfolio cases`); },
    upload,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [data, sha, token, cache]);

  const generatePdf = useMemo<PdfGenerator>(() => async (target: PdfTarget, sourceHash: string, restored, onPending) => {
    let pending = restored || getPdfPending(target);
    if (pending && isPdfPendingExpired(pending)) { clearPdfPending(target); throw new Error("PDF 生成请求已超时，请重新生成。"); }
    if (!pending) {
      const requestId = crypto.randomUUID();
      const dispatch = await fetch(`${api}/dispatches`, { method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify({ event_type: "admin_pdf_generate", client_payload: { request_id: requestId, target } }) });
      if (!dispatch.ok) throw new Error(await responseError(dispatch, "无法启动 PDF 生成"));
      pending = { target, requestId, sourceHash, startedAt: Date.now() };
      savePdfPending(pending);
      onPending?.(pending);
    }
    const remaining = () => pending.startedAt + PDF_PENDING_TIMEOUT_MS - Date.now();
    for (let attempt = 0; remaining() >= 0; attempt += 1) {
      try {
        // Resolve main first, then read the manifest at that immutable revision. Polling
        // Contents with ref=main can continue serving a cached, pre-workflow revision.
        const refResponse = await fetch(`${api}/git/ref/heads/main?v=${Date.now()}-${attempt}`, { headers: headers(), cache: "no-store" });
        if (refResponse.ok) {
          const revision = ((await refResponse.json()) as RemoteRef).object.sha;
          const response = await fetch(`${api}/contents/${cachePath}?ref=${encodeURIComponent(revision)}`, { headers: headers(), cache: "no-store" });
          if (response.ok) {
            const file = await response.json() as RemoteFile;
            const next = decode<PdfCacheManifest>(file.content);
            const entry = next.targets[target];
            if (entry?.requestId === pending.requestId && entry.sourceHash === pending.sourceHash) {
              setSession({ ...session(), cache: next }); setCache(next);
              clearPdfPending(target);
              return { target, filename: entry.filename, url: pdfUrl(target) };
            }
          }
        }
      } catch { /* A transient network failure must not turn a successful workflow into a UI failure. */ }
      if (remaining() > 0) await wait(Math.min(7500, remaining()));
    }
    clearPdfPending(target);
    throw new Error("PDF 生成超时，请检查 GitHub Actions。");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, cache]);

  async function connect() {
    setStatus("正在验证 Token 与仓库权限…");
    const access = await fetch(api, { headers: headers() });
    if (!access.ok) { setStatus(access.status === 401 ? "Token 无效" : "无权访问此仓库；请检查 Contents 权限。"); return; }
    const [contentResponse, cacheResponse] = await Promise.all([
      fetch(`${api}/contents/${contentPath}?ref=${encodeURIComponent(adminBranch)}`, { headers: headers(), cache: "no-store" }),
      fetch(`${api}/contents/${cachePath}?ref=${encodeURIComponent(adminBranch)}`, { headers: headers(), cache: "no-store" }),
    ]);
    if (!contentResponse.ok) { setStatus("无法读取正式内容文件。"); return; }
    const file = await contentResponse.json() as RemoteFile;
    const nextData = decode<ContentData>(file.content);
    const nextCache = cacheResponse.ok ? decode<PdfCacheManifest>(((await cacheResponse.json()) as RemoteFile).content) : EMPTY_PDF_CACHE;
    setSession({ token, data: nextData, cache: nextCache, sha: file.sha });
    setData(nextData); setCache(nextCache); setSha(file.sha); setStatus("");
  }
  function logout() { setSession({ token: "", cache: EMPTY_PDF_CACHE, sha: "" }); setToken(""); setData(undefined); setCache(EMPTY_PDF_CACHE); setSha(""); setStatus(""); }

  if (!data) return <main className="loginPage"><form onSubmit={(event) => { event.preventDefault(); void connect(); }}><p>CHIM 晴和 / Admin</p><h1>案例管理</h1><label>Fine-grained personal access token<input type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" required /></label><p className="fieldHint">仅限此仓库；权限只需 Contents: Read and write。Token 仅保存在当前页面内存中。</p><button disabled={!token}>{status.includes("正在") ? "连接中…" : "连接 GitHub"}</button>{status && <p className="formError">{status}</p>}</form></main>;

  let content: React.ReactNode;
  if (/\/admin\/pdf\/?$/.test(pathname)) content = <PdfAdmin token={token} initial={data} cache={cache} persistence={persistence} generatePdf={generatePdf} />;
  else if (/\/admin\/timeline\/?$/.test(pathname)) content = <TimelineRepository token={token} cases={data.cases}>{(initial, save) => <TimelineAdmin initial={initial} cases={data.cases} save={save} />}</TimelineRepository>;
  else if (isCaseEditor) { const item = id ? data.cases.find((entry) => entry.id === id) : undefined; content = <CaseForm key={id || "new"} initial={isNew ? undefined : item} persistence={persistence} generatePdf={generatePdf} pdfCacheEntry={id ? cache.targets[`case:${id}`] : undefined} />; }
  else content = <AdminDashboard initial={data} persistence={persistence} />;
  return <><AdminHeader onLogout={logout} />{content}</>;
}
