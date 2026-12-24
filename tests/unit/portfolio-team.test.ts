import { createHash, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { teamRepositoryApi } from "../../components/admin/portfolio-git";
import { commitTeam, openTeam } from "../../components/admin/portfolio-team";

const project = { private: true, permissions: { push: true } };
const head = "a".repeat(40), base = "b".repeat(40), next = "c".repeat(40), revision = "d".repeat(40);
const ref = { object: { sha: head } }, commit = { tree: { sha: base } };
const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAwUBAScY42YAAAAASUVORK5CYII=", "base64");
const info = {
  name: "图 1.png", type: "image/png", size: image.length, width: 1, height: 1,
  uploadedAt: "2026-12-24T12:45:00.000Z", sha256: createHash("sha256").update(image).digest("hex"),
};
const asset = new File([image], info.name, { type: info.type });
const draft = { uploads: { U1: info }, order: ["C1"] };
const files = { U1: asset };
const entry = (path: string) => ({ path, mode: "100644", type: "blob", sha: "e".repeat(40), size: image.length });
const tree = { truncated: false, tree: [entry("README.md")] };
const fullTree = { truncated: false, tree: [entry("README.md"), entry("files/U1"), entry("desk.json")] };
const initial = [project, ref, commit, tree];
const existing = [project, ref, commit, fullTree, draft];
const fileBlob = { sha: "9".repeat(40) }, draftBlob = { sha: "8".repeat(40) };
const written = [draftBlob, { sha: next }, { sha: revision }, { object: { sha: revision } }];

function responses(...queue: unknown[]) {
  const calls: { url: string; method: string; data: any; raw: boolean }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    if (!headers.has("Authorization") || init.redirect !== "error" || init.credentials !== "omit" || init.cache !== "no-store") throw new Error();
    calls.push({
      url, method: init.method || "GET", data: init.body ? JSON.parse(String(init.body)) : null,
      raw: headers.get("accept") === "application/vnd.github.raw+json",
    });
    const result = queue.shift();
    return result instanceof Response ? result : Response.json(result);
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe("private team snapshots", () => {
  it("accepts a README-only repository as the initial draft", async () => {
    const calls = responses(...initial);
    await expect(openTeam(randomUUID())).resolves.toEqual({ head, draft: null, files: {} });
    expect(calls.every(c => c.url.startsWith(teamRepositoryApi) && c.method === "GET")).toBe(true);
  });

  it("reads the immutable JSON and authorized raw image bytes without download URLs", async () => {
    const calls = responses(...existing, new Response(image));
    const result = await openTeam(randomUUID());
    expect(result.head).toBe(head);
    expect(result.draft).toEqual(draft);
    expect(result.files.U1).toBeInstanceOf(File);
    expect(result.files.U1).toMatchObject({ size: image.length, type: info.type, name: info.name, lastModified: Date.parse(info.uploadedAt) });
    expect(Buffer.from(await result.files.U1.arrayBuffer())).toEqual(image);
    expect(calls.filter(c => c.raw).map(c => c.url)).toEqual([
      teamRepositoryApi + "/contents/desk.json?ref=" + head, teamRepositoryApi + "/contents/files/U1?ref=" + head,
    ]);
  });

  it("requires private visibility and team write access on both read and commit", async () => {
    const calls = responses({ ...project, private: false }, { private: true }, new Response("", { status: 404 }));
    await expect(openTeam(randomUUID())).rejects.toThrow(/必须为私有/);
    await expect(commitTeam(randomUUID(), head, draft, files)).rejects.toThrow(/写入权限/);
    await expect(openTeam(randomUUID())).rejects.toThrow(/团队草稿/);
    expect(calls.map(c => c.url)).toEqual(Array(3).fill(teamRepositoryApi));
  });

  it("never mistakes a missing grant, truncated result or invalid draft for a fresh repository", async () => {
    responses(project, ref, commit, { ...tree, truncated: true }, ...existing.slice(0, 4), new Response("", { status: 404 }),
      ...existing.slice(0, 4), null, ...existing.slice(0, 4), { uploads: { "../oops": info } });
    await expect(openTeam(randomUUID())).rejects.toThrow(/不完整/);
    await expect(openTeam(randomUUID())).rejects.toThrow(/团队草稿/);
    await expect(openTeam(randomUUID())).rejects.toThrow(/上传清单/);
    await expect(openTeam(randomUUID())).rejects.toThrow(/原图编号/);
  });

  it("rejects damaged and missing original files before passing them to the editor", async () => {
    responses(...existing, new Response(new Uint8Array(image.length)), project, ref, commit,
      { truncated: false, tree: [entry("desk.json")] }, draft);
    await expect(openTeam(randomUUID())).rejects.toThrow(/校验失败/);
    await expect(openTeam(randomUUID())).rejects.toThrow(/缺失/);
  });
});

describe("atomic team sync", () => {
  it("stores only desk.json and the original images under immutable IDs in one private commit", async () => {
    const calls = responses(...initial, fileBlob, ...written);
    await expect(commitTeam(randomUUID(), head, draft, files)).resolves.toBe(revision);
    expect(calls.every(c => c.url.startsWith(teamRepositoryApi))).toBe(true);
    expect(Buffer.from(calls[4].data.content, "base64")).toEqual(image);
    expect(JSON.parse(Buffer.from(calls[5].data.content, "base64").toString("utf8"))).toEqual(draft);
    expect(calls[6].data).toEqual({ base_tree: base, tree: [
      { path: "files/U1", mode: "100644", type: "blob", ...fileBlob },
      { path: "desk.json", mode: "100644", type: "blob", ...draftBlob },
    ] });
    expect(calls[7].data).toMatchObject({ parents: [head], tree: next });
    expect(calls[8]).toMatchObject({ url: teamRepositoryApi + "/git/refs/heads/main", method: "PATCH", data: { sha: revision, force: false } });
  });

  it("reuses verified remote originals for subsequent saves, including metadata-only edits", async () => {
    const calls = responses(...existing, ...written, ...existing, ...written);
    for (const provided of [files, {}]) {
      await expect(commitTeam(randomUUID(), head, { ...draft, notes: "换页" }, provided)).resolves.toBe(revision);
    }
    const patches = calls.filter(c => c.url.endsWith("/git/trees"));
    expect(patches.map(p => p.data.tree.map((i: {path: string}) => i.path))).toEqual([["desk.json"], ["desk.json"]]);
    expect(calls.filter(c => c.url.endsWith("/git/blobs"))).toHaveLength(2);
  });

  it("reuses the same head on unchanged drafts and never forces an update", async () => {
    const calls = responses(...existing, draftBlob, { sha: base }, ref);
    await expect(commitTeam(randomUUID(), head, draft, files)).resolves.toBe(head);
    expect(calls.every(c => c.method !== "PATCH")).toBe(true);
  });

  it("rejects missing files, unexpected IDs and changed bytes before writing", async () => {
    const calls = responses(...initial, ...initial);
    await expect(commitTeam(randomUUID(), head, draft, {})).rejects.toThrow(/缺失/);
    await expect(commitTeam(randomUUID(), head, draft, { U2: asset })).rejects.toThrow(/不一致/);
    await expect(commitTeam(randomUUID(), head, draft, { U1: new File([new Uint8Array(info.size)], info.name, { type: info.type }) })).rejects.toThrow(/校验失败/);
    for (const invalid of [{ name: "../../a" }, { type: "text/html" }, { width: -1 }, { size: 0 }, { sha256: "bad" }]) {
      await expect(commitTeam(randomUUID(), head, { uploads: { U1: { ...info, ...invalid } } }, files)).rejects.toThrow(/原图编号/);
    }
    expect(calls.every(c => c.method === "GET")).toBe(true);
  });

  it("stops on both early and late conflicts and never retries an unconfirmed ref update", async () => {
    const calls = responses(project, { object: { sha: revision } },
      ...existing, ...written.slice(0, 3), new Response("", { status: 422 }),
      ...existing, ...written.slice(0, 3), new Response("", { status: 503 }));
    await expect(commitTeam(randomUUID(), head, draft, files)).rejects.toThrow(/未覆盖/);
    await expect(commitTeam(randomUUID(), head, draft, files)).rejects.toThrow(/未覆盖/);
    await expect(commitTeam(randomUUID(), head, draft, files)).rejects.toThrow(/尚未确认草稿同步/);
    expect(calls.filter(c => c.method === "PATCH").map(c => c.data.force)).toEqual([false, false]);
  });
});
