import { currentHead, sha, privateGit, writeSnapshot } from "./portfolio-git";

type Upload = {
  name: string; type: string; size: number; sha256: string;
  width: number; height: number; uploadedAt: string;
};
type Draft = { uploads: Record<string, Upload>; [key: string]: any };
type Entry = { path: string; mode: string; type: string; size?: number; sha: string };
const imageTypes = new Set(["image/jpeg", "image/webp", "image/png", "image/avif"]);
const maxImage = 50 * 1024 * 1024;
const broken = "草稿的原图缺失或校验失败，请检查文件版本，未覆盖任何修改。";

function metadata(value: Draft) {
  const uploads = value?.uploads;
  if (!uploads || typeof uploads !== "object" || Array.isArray(uploads)) throw new Error("草稿缺少有效的上传清单。");
  for (const [id, item] of Object.entries(uploads)) {
    if (!/^U[a-zA-Z0-9]{1,200}$/.test(id) || !item || !imageTypes.has(item.type) ||
        typeof item.name !== "string" || !item.name.trim() || /[/\\\x00-\x1F]/.test(item.name) || item.name === "." || item.name === ".." ||
        !Number.isSafeInteger(item.size) || item.size <= 0 || item.size > maxImage ||
        !Number.isSafeInteger(item.width) || item.width <= 0 || !Number.isSafeInteger(item.height) || item.height <= 0 ||
        typeof item.uploadedAt !== "string" || !Number.isFinite(Date.parse(item.uploadedAt)) ||
        typeof item.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(item.sha256)) {
      throw new Error("原图编号、名称、类型、大小或校验信息无效，请重新选择图片。");
    }
  }
  return uploads;
}

async function verify(file: Blob, info: Upload) {
  if (file.size !== info.size) throw new Error(broken);
  const data = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const actual = Array.from(new Uint8Array(data), n => n.toString(16).padStart(2, "0")).join("");
  if (actual !== info.sha256) throw new Error(broken);
}

async function snapshot(token: string, expected?: string) {
  const request = await privateGit(token);
  const head = await currentHead(request, "main");
  if (expected !== undefined && head !== expected) throw new Error("云端草稿已有更新，未覆盖。请下载本机备份，再读取最新版本核对。");
  const commit = await request<{ tree: { sha: string } }>("/git/commits/" + head);
  const baseTree = sha(commit?.tree?.sha);
  const tree = await request<{ truncated: boolean; tree: Entry[] }>("/git/trees/" + baseTree + "?recursive=1");
  if (tree?.truncated !== false || !Array.isArray(tree.tree)) throw new Error("草稿目录读取不完整，请重新连接。");
  const entries = new Map(tree.tree.map(entry => [entry.path, entry]));
  // A 404 could also mean a missing grant. Only a complete tree can establish a first load.
  const desk = entries.get("workspace.json");
  if (desk && (desk.type !== "blob" || desk.mode !== "100644")) throw new Error("草稿文件路径无效。");
  const draft = desk ? await request<Draft>("/contents/workspace.json?ref=" + head) : null;
  if (desk && (draft?.version !== 1 || !draft.drafts)) throw new Error("草稿格式无法识别，已停止同步。");
  const uploads = desk ? metadata(draft as Draft) : {};
  const original = async (id: string, info: Upload) => {
    const entry = entries.get("originals/" + id);
    if (entry?.type !== "blob" || entry.mode !== "100644" || entry.size !== info.size) throw new Error(broken);
    const blob = await request<Blob>("/contents/originals/" + id + "?ref=" + head, "GET", undefined, true);
    await verify(blob, info);
    return new File([blob], info.name, { type: info.type, lastModified: Date.parse(info.uploadedAt) });
  };
  return { request, head, baseTree, entries, draft, uploads, original };
}

export async function draftRevision(token: string) {
  return currentHead(await privateGit(token), "main");
}

export async function openDrafts(token: string): Promise<{
  head: string; draft: Draft | null; files: Record<string, File>;
}> {
  const { head, draft, uploads, original } = await snapshot(token);
  const files: Record<string, File> = {};
  // Keep memory bounded while fetching an entire team's original artwork.
  const images = Object.entries(uploads);
  for (let i = 0; i < images.length; i += 3) {
    await Promise.all(images.slice(i, i + 3).map(async ([id, info]) => {
      files[id] = await original(id, info);
    }));
  }
  return { head, draft, files };
}

export async function commitDrafts(
  token: string, head: string, draft: Draft, files: Record<string, File>,
): Promise<string> {
  sha(head);
  const json = JSON.stringify(draft, null, 2) + "\n";
  const uploads = metadata(JSON.parse(json));
  const provided = new Map(Object.entries(files));
  for (const [id, file] of provided) {
    if (!Object.hasOwn(uploads, id) || !(file instanceof File) || file.type !== uploads[id].type || file.name !== uploads[id].name) {
      throw new Error("草稿上传清单与所选原图不一致。");
    }
  }
  const remote = await snapshot(token, head);
  const additions: [string, Blob][] = [];
  for (const [id, info] of Object.entries(uploads)) {
    const file = provided.get(id);
    const path = "originals/" + id;
    const prior = remote.uploads[id];
    const existing = remote.entries.get(path);
    if (file && !prior) await verify(file, info);
    if (existing) {
      if (existing.type !== "blob" || existing.mode !== "100644" || existing.size !== info.size) throw new Error(broken);
      if (prior) {
        if (prior.sha256 !== info.sha256 || prior.type !== info.type) throw new Error("原图编号与现有文件冲突，请重新上传。");
      } else {
        // Restored from history after removing a draft image. Verify the retained file before reuse.
        await remote.original(id, info);
      }
      continue;
    }
    if (!file || prior) throw new Error(broken);
    additions.push([path, file]);
  }
  return writeSnapshot(remote.request, head, remote.baseTree, additions, json, true);
}
