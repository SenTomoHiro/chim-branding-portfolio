import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { commitPortfolio, github, openPortfolio, teamRepositoryApi } from "../../components/admin/portfolio-git";
import { adminBranch, repositoryApi } from "../../components/admin/repository-file";
import type { ContentData } from "../../lib/types";

const head = "a".repeat(40), tree = "b".repeat(40), next = "c".repeat(40), commit = "d".repeat(40);
const ref = { object: { sha: head } }, parent = { tree: { sha: tree } };
const person = { login: "editor" }, repo = { permissions: { push: true } };
const imagePath = "public/media/cases/C1/U2.jpg";
const file = new Blob([new Uint8Array([12, 255, 0, 173])], { type: "image/jpeg" });
const data = (): ContentData => ({
  cases: [{
    id: "C1", brandName: "新增案例", projectName: "", intro: "", categories: ["food"], primaryIndustry: "餐饮",
    business: "branding", published: true, includeInPortfolioPdf: false,
    media: [{ id: "U2", type: "image", src: imagePath.slice(6), layout: "full" }],
  }], defaultOrder: ["C1"], photographyCaseOrder: [],
});
const uploads = { [imagePath]: file };
const publish = () => commitPortfolio(randomUUID(), head, data(), uploads);
const writes = () => [ref, parent, { sha: "e".repeat(40) }, { sha: "f".repeat(40) }, { sha: next }, { sha: commit }];

function responses(...queue: unknown[]) {
  const calls: { url: string; method: string; payload: any; accept: string | null; secure: boolean }[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const headers = new Headers(options.headers);
    calls.push({
      url, method: options.method ?? "GET", accept: headers.get("accept"),
      payload: options.body ? JSON.parse(String(options.body)) : undefined,
      secure: headers.has("Authorization") && options.cache === "no-store" && options.redirect === "error" &&
        options.credentials === "omit" && options.referrerPolicy === "no-referrer",
    });
    const item = queue.shift();
    if (item instanceof Error) throw item;
    return item instanceof Response ? item : Response.json(item);
  });
  return calls;
}
const failure = (status: number) => Response.json({ message: "opaque upstream error" }, { status });
afterEach(() => vi.unstubAllGlobals());

describe("portfolio GitHub login", () => {
  it("reads raw JSON over 1 MiB at the immutable branch revision, never the moving branch", async () => {
    const content = data();
    content.cases[0].intro = "图".repeat(400000);
    const calls = responses(person, repo, ref, content);
    const snapshot = await openPortfolio(randomUUID());
    expect(snapshot.head).toBe(head);
    expect(snapshot.login).toBe(person.login);
    expect(snapshot.canPublish).toBe(true);
    expect(snapshot.content.cases[0].intro.length).toBe(400000);
    expect(calls.map(c => c.url.split("?v=")[0])).toEqual([
      "https://api.github.com/user", repositoryApi, repositoryApi + "/git/ref/heads/" + adminBranch,
      repositoryApi + "/contents/data/content.json?ref=" + head,
    ]);
    expect(calls.every(c => c.method === "GET" && c.secure)).toBe(true);
    expect(calls[3].accept).toBe("application/vnd.github.raw+json");
  });

  it("limits requests to the two configured repositories", () => {
    const calls = responses();
    expect(() => github(randomUUID(), "https://example.invalid")).toThrow(/未授权/);
    expect(calls).toHaveLength(0);
  });

  it("permits a verified team editor to open the public catalog without granting publication", async () => {
    const calls = responses(person, { permissions: { push: false } }, { ...repo, private: true }, ref, data());
    const result = await openPortfolio(randomUUID(), true);
    expect(calls[2].url).toBe(teamRepositoryApi);
    expect(result).toMatchObject({ head, login: person.login, canPublish: false, content: data() });
  });

  it("refuses public read-only access without a write grant to a private team repo", async () => {
    const calls = responses(person, {}, { ...repo, private: false }, person, {}, { private: true, permissions: { push: false } });
    await expect(openPortfolio(randomUUID(), true)).rejects.toThrow(/私有/);
    await expect(openPortfolio(randomUUID(), true)).rejects.toThrow(/写入权限/);
    expect(calls.every(c => !c.url.includes("/contents/"))).toBe(true);
  });

  it("rejects missing credentials and insecure admin origins before any request", async () => {
    const calls = responses();
    await expect(openPortfolio(" ")).rejects.toThrow(/完整/);
    vi.stubGlobal("window", { isSecureContext: false });
    await expect(openPortfolio(randomUUID())).rejects.toThrow(/HTTPS/);
    expect(calls).toHaveLength(0);
  });

  it("distinguishes expired credentials, insufficient access, throttling and network failure", async () => {
    const calls = responses(failure(401), person, { permissions: { push: false } }, failure(403), failure(429), new Error("offline"));
    for (const message of [/已过期/, /写入权限/, /Contents/, /限制请求/, /网络/]) {
      await expect(openPortfolio(randomUUID())).rejects.toThrow(message);
    }
    expect(calls).toHaveLength(6);
  });

  it("rejects a malformed GitHub response without replaying it into the UI", async () => {
    responses(person, repo, ref, { encoding: "none" }, person, repo, ref, new Response("invalid JSON"));
    await expect(openPortfolio(randomUUID())).rejects.toThrow(/不完整/);
    await expect(openPortfolio(randomUUID())).rejects.toThrow(/无法读取/);
  });
});

describe("publishing portfolio changes as a single Git commit", () => {
  it("uses one base tree, one immutable parent, one non-forced update and preserves exact image bytes", async () => {
    const calls = responses(...writes(), { object: { sha: commit } });
    const content = data();
    const writing = commitPortfolio(randomUUID(), head, content, uploads);
    content.cases[0].brandName = "未提交的后续修改";
    await expect(writing).resolves.toBe(commit);
    expect(calls.map(c => c.method + " " + c.url.slice(repositoryApi.length).split("?")[0])).toEqual([
      "GET /git/ref/heads/" + adminBranch, "GET /git/commits/" + head, "POST /git/blobs", "POST /git/blobs",
      "POST /git/trees", "POST /git/commits", "PATCH /git/refs/heads/" + adminBranch,
    ]);
    expect(calls.every(c => c.secure)).toBe(true);
    expect(calls[2].payload.encoding).toBe("base64");
    expect(Buffer.from(calls[2].payload.content, "base64")).toEqual(Buffer.from(await file.arrayBuffer()));
    expect(JSON.parse(Buffer.from(calls[3].payload.content, "base64").toString("utf8"))).toEqual(data());
    expect(calls[4].payload).toEqual({ base_tree: tree, tree: [
      { path: imagePath, mode: "100644", type: "blob", sha: "e".repeat(40) },
      { path: "data/content.json", mode: "100644", type: "blob", sha: "f".repeat(40) },
    ] });
    expect(calls[5].payload).toMatchObject({ parents: [head], tree: next });
    expect(calls[6].payload).toEqual({ sha: commit, force: false });
  });

  it("publishes text and sort edits without uploading old images", async () => {
    const calls = responses(ref, parent, { sha: "e".repeat(40) }, { sha: next }, { sha: commit }, { object: { sha: commit } });
    await expect(commitPortfolio(randomUUID(), head, data(), {})).resolves.toBe(commit);
    expect(calls[3].payload.tree).toMatchObject([{ path: "data/content.json" }]);
    expect(calls.filter(c => c.method === "PATCH")).toHaveLength(1);
  });

  it("blocks unexpected paths, unreferenced uploads, empty blobs and invalid base revisions", async () => {
    const calls = responses();
    for (const path of ["data/content.json", "public/media/cases/C1/../unsafe.jpg", "public/media/cases/C1/other.png", ".github/workflows/test.yml"]) {
      await expect(commitPortfolio(randomUUID(), head, data(), { [path]: file })).rejects.toThrow(/上传路径/);
    }
    await expect(commitPortfolio(randomUUID(), head, data(), { [imagePath]: new Blob() })).rejects.toThrow(/为空/);
    await expect(commitPortfolio(randomUUID(), "main", data(), uploads)).rejects.toThrow(/版本号/);
    expect(calls).toHaveLength(0);
  });

  it("avoids all uploads when the branch has already advanced", async () => {
    const calls = responses({ object: { sha: commit } });
    await expect(publish()).rejects.toThrow(/未覆盖/);
    expect(calls).toHaveLength(1);
  });

  it("does not publish partial uploads or unchanged trees", async () => {
    const calls = responses(ref, parent, failure(403), ...writes().slice(0, 4), { sha: tree });
    await expect(publish()).rejects.toThrow(/读写授权/);
    await expect(publish()).rejects.toThrow(/无需重复发布/);
    expect(calls.some(c => c.method === "PATCH")).toBe(false);
  });

  it.each([409, 422])("does not force or retry a concurrent branch update (HTTP %i)", async status => {
    const calls = responses(...writes(), failure(status));
    await expect(publish()).rejects.toThrow(/未覆盖/);
    expect(calls.filter(c => c.method === "PATCH").map(c => c.payload.force)).toEqual([false]);
  });

  it("does not claim failure or retry a publish when confirmation is lost", async () => {
    const calls = responses(...writes(), new Error("offline"));
    await expect(publish()).rejects.toThrow(/尚未确认/);
    expect(calls.filter(c => c.method === "PATCH")).toHaveLength(1);
  });
});
