import type { ContentData } from "../../lib/types";
import { adminBranch, base64, repositoryApi } from "./repository-file";

// Set only when compiling the single-file loopback launcher.
declare const CHIM_TEAM_BRIDGE: boolean;
const bridge = typeof CHIM_TEAM_BRIDGE !== "undefined" && CHIM_TEAM_BRIDGE;
const contentPath = "data/content.json";
export const teamRepositoryApi = "https://api.github.com/repos/SenTomoHiro/chim-portfolio-drafts";
const branch = adminBranch.split("/").map(encodeURIComponent).join("/");
export const stale = "仓库已有更新，未覆盖。请先导出交接包，再重新连接并核对差异。";
const unknownResult = "GitHub 尚未确认发布结果。请重新连接核对最新版本，避免重复提交。";
const teamResult = "GitHub 尚未确认草稿同步结果，请重新连接核对团队版本，避免重复提交。";

export function sha(value: unknown): string {
  if (typeof value !== "string" || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(value)) {
    throw new Error("缺少有效的 GitHub 版本号，请重新连接。");
  }
  return value;
}

function checkContent(data: ContentData) {
  if (!Array.isArray(data?.cases) || !data.cases.length ||
      !Array.isArray(data.defaultOrder) || !Array.isArray(data.photographyCaseOrder) ||
      data.cases.some(item => !item?.id || !Array.isArray(item.media))) {
    throw new Error("案例文件格式不完整，请检查仓库中的 data/content.json。");
  }
}

export function github(token: string, repoApi = repositoryApi) {
  if (repoApi !== repositoryApi && repoApi !== teamRepositoryApi) throw new Error("未授权的仓库地址。");
  const team = repoApi === teamRepositoryApi;
  const uncertain = team ? teamResult : unknownResult;
  const value = token.trim();
  if (!bridge && (!value || /[^\x21-\x7e]/.test(value))) throw new Error("请输入完整的 GitHub Token，去掉中间的空格或换行。");
  if (typeof window !== "undefined" && !window.isSecureContext) {
    throw new Error("请从 HTTPS 管理页登录，避免在不安全的页面输入凭据。");
  }

  return async function request<T>(path: string, method: "GET" | "POST" | "PATCH" = "GET", data?: unknown, asBlob = false): Promise<T> {
    if (path && (!path.startsWith("/") || path.includes("..") || path.includes("\\"))) throw new Error("未授权的仓库路径。");
    const url = path === "/user" ? "https://api.github.com/user" : repoApi + path;
    const raw = path.startsWith("/contents/");
    const updating = method === "PATCH";
    let response: Response;
    try {
      const accept = raw ? "application/vnd.github.raw+json" : "application/vnd.github+json";
      const body = data ? JSON.stringify(data) : undefined;
      const signal = AbortSignal.timeout(method === "POST" || asBlob ? 120_000 : 35_000);
      response = (typeof CHIM_TEAM_BRIDGE !== "undefined" && CHIM_TEAM_BRIDGE) ? await fetch("/bridge", {
        method: "POST", cache: "no-store", credentials: "omit", redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, method, accept, body }), signal,
      }) : await fetch(url, {
        method, cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
        headers: {
          Accept: accept,
          "X-GitHub-Api-Version": "2022-11-28",
          Authorization: "Bearer " + value,
          ...(data ? { "Content-Type": "application/json" } : {}),
        },
        body, signal,
      });
    } catch {
      throw new Error(updating ? uncertain : "GitHub 连接失败或超时。请检查网络后重试。");
    }
    const { status, headers } = response;
    if (status === 401 && bridge) throw new Error("当前 GitHub 登录已失效，请在本机运行 gh auth login -h github.com 后重试。");
    if (status === 401) throw new Error("GitHub Token 无效、已过期或已撤销，请更新后重新连接。");
    if (status === 429 || status === 403 && (headers.get("x-ratelimit-remaining") === "0" || headers.has("retry-after"))) {
      throw new Error("GitHub 暂时限制请求频率，请稍后重试。");
    }
    if (team && (status === 403 || status === 404)) throw new Error("无法访问团队草稿。请检查私有仓库邀请、Contents 读写权限和草稿文件。");
    if (status === 403) throw new Error("GitHub 拒绝访问，请检查此仓库的 Contents 读写授权和分支规则。");
    if (status === 404) throw new Error("未找到仓库、分支或文件，请检查 Token 授权的仓库和 Contents 权限。");
    if (status === 409 || updating && status === 422) throw new Error(stale);
    if (status === 413) throw new Error("提交的文件过大，请压缩图片后再试。");
    if (!response.ok) {
      throw new Error(updating && status >= 500 ? uncertain : "GitHub 请求失败（HTTP " + status + "）。");
    }
    try {
      return (asBlob ? await response.blob() : await response.json()) as T;
    } catch {
      throw new Error(updating ? uncertain : "GitHub 返回了无法读取的数据，请检查网络与案例文件。");
    }
  };
}

type RequestGit = ReturnType<typeof github>;
type GitRef = { object: { sha: string } };
type GitObject = { sha: string };
export async function currentHead(request: RequestGit, target = branch) {
  const ref = await request<GitRef>("/git/ref/heads/" + target + "?v=" + Date.now());
  return sha(ref?.object?.sha);
}

export async function teamGit(token: string) {
  const request = github(token, teamRepositoryApi);
  const repo = await request<{ private?: boolean; permissions?: { push?: boolean } }>("");
  if (repo?.private !== true) throw new Error("团队草稿仓库必须为私有，已停止同步。");
  if (repo.permissions?.push !== true) throw new Error("当前账号没有团队草稿仓库的写入权限，请确认已接受协作邀请。");
  return request;
}

export async function openPortfolio(token: string, allowEditor = false): Promise<{
  head: string; content: ContentData; login: string; canPublish: boolean;
}> {
  const request = github(token);
  // A public repo is readable without a valid identity. Verify the account separately.
  const user = await request<{ login: string }>("/user");
  if (!user?.login) throw new Error("GitHub 未确认登录账号，请重新连接。");
  const repo = await request<{ permissions?: { push?: boolean } }>("");
  const canPublish = repo?.permissions?.push === true;
  if (!canPublish) {
    if (!allowEditor) throw new Error("当前 GitHub 账号没有此仓库的写入权限，请切换账号或检查授权。");
    await teamGit(token);
  }
  const head = await currentHead(request);
  // Request raw JSON at an immutable revision. The default Contents envelope omits large files.
  const content = await request<ContentData>("/contents/" + contentPath + "?ref=" + head);
  checkContent(content);
  return { head, content, login: user.login, canPublish };
}

function validateUploads(content: ContentData, files: Record<string, Blob>) {
  const entries = Object.entries(files);
  const used = new Set<string>();
  for (const [path, file] of entries) {
    const match = /^public\/media\/cases\/([a-zA-Z0-9_-]+)\/[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp|avif)$/i.exec(path);
    if (!match || !path.startsWith("public/media/cases/") || used.has(path.toLowerCase()) ||
        !content.cases.find(item => item.id === match[1])?.media.some(m => m.type === "image" && "public" + m.src === path)) {
      throw new Error("存在未关联案例、重复或不合法的上传路径，已停止发布。");
    }
    used.add(path.toLowerCase());
    if (!(file instanceof Blob) || !file.size) throw new Error("上传图片为空或丢失，请重新添加。");
  }
  return entries;
}

export async function commitPortfolio(
  token: string, head: string, content: ContentData, files: Record<string, Blob>,
): Promise<string> {
  const request = github(token);
  sha(head);
  checkContent(content);
  const uploads = validateUploads(content, files);
  // Freeze the publication before the first await. Subsequent edits belong to a new draft.
  const json = JSON.stringify(content, null, 2) + "\n";
  if (await currentHead(request) !== head) throw new Error(stale);
  const parent = await request<{ tree: GitObject }>("/git/commits/" + head);
  const baseTree = sha(parent?.tree?.sha);
  return writeSnapshot(request, head, baseTree, uploads, contentPath, json);
}

export async function writeSnapshot(
  request: RequestGit, head: string, baseTree: string, uploads: [string, Blob][],
  path: "data/content.json" | "desk.json", json: string,
): Promise<string> {
  const team = path === "desk.json";
  const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  async function add(path: string, bytes: Uint8Array) {
    const blob = await request<GitObject>("/git/blobs", "POST", { encoding: "base64", content: base64(bytes) });
    tree.push({ path, mode: "100644", type: "blob", sha: sha(blob?.sha) });
  }

  // Do not expose a partial upload to either deployment. Only the final ref update publishes.
  for (const [path, file] of uploads) await add(path, new Uint8Array(await file.arrayBuffer()));
  await add(path, new TextEncoder().encode(json));
  const next = await request<GitObject>("/git/trees", "POST", { base_tree: baseTree, tree });
  const nextTree = sha(next?.sha);
  if (nextTree === baseTree) {
    if (team) {
      if (await currentHead(request, "main") !== head) throw new Error(stale);
      return head;
    }
    throw new Error("案例与仓库内容一致，无需重复发布。");
  }
  const commit = await request<GitObject>("/git/commits", "POST", {
    message: team ? "同步团队案例草稿和新增原图" : "更新作品网站案例和首页编排", tree: nextTree, parents: [head],
  });
  const revision = sha(commit?.sha);
  const result = await request<GitRef>("/git/refs/heads/" + (team ? "main" : branch), "PATCH", { sha: revision, force: false });
  if (result?.object?.sha !== revision) throw new Error(team ? teamResult : unknownResult);
  return revision;
}
