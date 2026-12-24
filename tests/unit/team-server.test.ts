import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { request, type Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { commitPortfolio, openPortfolio, teamRepositoryApi } from "../../components/admin/portfolio-git";
import { repositoryApi } from "../../components/admin/repository-file";
import { commitTeam, openTeam } from "../../components/admin/portfolio-team";
import type { ContentData } from "../../lib/types";
// @ts-expect-error The portable Node launcher ships as standalone JavaScript.
import { createTeamServer, parseGitHubResponse } from "../../scripts/team-admin/server.mjs";

const bundle = { html: "<main>工作台</main>", js: "void 0", css: "main{}" };
const sha = (digit: string) => digit.repeat(40);
const head = sha("a"), base = sha("b"), blob = sha("c"), tree = sha("d"), revision = sha("e");
const accept = "application/vnd.github+json", raw = "application/vnd.github.raw+json";
const image = Buffer.from([0, 0xff, 0x1b, 0x5b, 0x6d, 13, 10, 13, 10, 0, 4]);
const imagePath = "public/media/cases/C1/U2.png";
const content: ContentData = {
  cases: [{
    id: "C1", brandName: "案例", projectName: "", intro: "", categories: ["food"], primaryIndustry: "餐饮",
    business: "branding", published: true, includeInPortfolioPdf: false,
    media: [{ id: "U2", type: "image", src: imagePath.slice(6), layout: "full" }],
  }],
  defaultOrder: ["C1"], photographyCaseOrder: [],
};
const credential = randomUUID();
const json = (value: unknown, status = 200) => ({ status, body: Buffer.from(JSON.stringify(value)) });
const servers: Server[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve());
    server.closeAllConnections();
  })));
});

async function setup() {
  let current = head;
  const api = vi.fn(async (path: string, method: string, _accept: string, _body?: string) => {
    if (method === "GET") {
      if (path === "/user") return json({ login: "reader" });
      if (path.includes("/git/ref/")) return json({ object: { sha: current } });
      if (path.includes("/git/commits/")) return json({ tree: { sha: base } });
      if (path.includes("/git/trees/")) return json({ truncated: false, tree: [] });
      if (path.includes("/contents/files/")) return { status: 200, body: image };
      if (path.includes("/contents/desk.json")) return json({ message: "missing" }, 404);
      if (path.includes("/contents/data/content.json")) return json(content);
      return json({ private: path.endsWith("-drafts"), permissions: { push: true } });
    }
    if (method === "PATCH") return json({ object: { sha: revision } });
    return json({ sha: path.endsWith("/blobs") ? blob : path.endsWith("/trees") ? tree : revision }, 201);
  });
  const server: Server = createTeamServer(bundle, api);
  servers.push(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("Expected localhost");
  const origin = "http://127.0.0.1:" + addr.port;
  const local = globalThis.fetch;
  function send(value: unknown, headers = {}, method = "POST") {
    return local(origin + "/bridge", {
      method, body: JSON.stringify(value),
      headers: { origin, "content-type": "application/json", "sec-fetch-site": "same-origin", ...headers },
    });
  }
  const read = (url: string) => send({ url, method: "GET", accept: url.includes("/contents/") ? raw : accept });
  const write = (url: string, value: unknown, method = "POST") =>
    send({ url, accept, method, body: JSON.stringify(value) });
  function connect() {
    vi.stubGlobal("fetch", (url: string, opts: RequestInit) => send({
      url, method: opts.method, body: opts.body, accept: new Headers(opts.headers).get("accept"),
    }));
  }
  return { origin, api, connect, send, read, write, advance: () => { current = sha("f"); } };
}

describe("portable team launcher", () => {
  it("serves only bundled assets with a restrictive CSP and no CORS", async () => {
    const { origin, api } = await setup();
    for (const [path, text] of [["/", bundle.html], ["/app.js", bundle.js], ["/style.css", bundle.css]]) {
      const response = await fetch(origin + path);
      expect(await response.text()).toBe(text);
      expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    }
    expect((await fetch(origin + "/server.mjs")).status).toBe(404);
    expect((await fetch(origin + "/bridge")).status).toBe(405);
    expect(api).not.toHaveBeenCalled();
  });

  it("refuses foreign authorities, cross-origin requests, preflights and simple content types", async () => {
    const { origin, send, api } = await setup();
    const input = { method: "GET", url: repositoryApi, accept };
    const badHost = await new Promise(resolve => {
      request(origin, { headers: { host: "localhost" } }, res => {
        res.resume();
        resolve(res.statusCode);
      }).end();
    });
    expect(badHost).toBe(403);
    expect((await send(input, { origin: "https://example.org" })).status).toBe(403);
    expect((await send(input, { "sec-fetch-site": "same-site" })).status).toBe(403);
    expect((await send(input, { "content-type": "text/plain" })).status).toBe(415);
    expect((await send(input, {}, "OPTIONS")).status).toBe(405);
    expect(api).not.toHaveBeenCalled();
  });

  it("does not expose general GitHub API access", async () => {
    const { read, send, api } = await setup();
    for (const url of [
      "https://api.github.com/user/repos", "http://api.github.com/user", repositoryApi + "-fork",
      repositoryApi + "/git/ref/heads/dev", repositoryApi + "/contents/desk.json?ref=" + head,
      teamRepositoryApi + "/contents/files/U1/../../../config?ref=" + head,
      teamRepositoryApi + "/contents/files/U1%2fother?ref=" + head,
      teamRepositoryApi + "/contents/files/U1?ref=main",
    ]) expect((await read(url)).status).toBe(403);
    expect((await send({ url: repositoryApi, method: "GET", accept, extra: true })).status).toBe(403);
    expect((await send({ url: repositoryApi, method: "GET", accept: raw })).status).toBe(403);
    expect(api).not.toHaveBeenCalled();
  });

  it("preserves exact image bytes and errors without forwarding private response headers", async () => {
    const { read } = await setup();
    const response = await read(teamRepositoryApi + "/contents/files/U1?ref=" + head);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(image);
    expect((await read(teamRepositoryApi + "/contents/desk.json?ref=" + head)).status).toBe(404);
    const headers = Buffer.from("HTTP/2.0 200 OK\nContent-Type: application/vnd.github.raw\r\nX-Other: value\r\n\r\n");
    expect(parseGitHubResponse(Buffer.concat([headers, image]), 0)).toEqual({ status: 200, headers: {}, body: image });
    expect(() => parseGitHubResponse(Buffer.concat([headers, image]), 1)).toThrow();
    const denied = Buffer.from("HTTP/2.0 403 Forbidden\nX-Ratelimit-Remaining: 0\r\nRetry-After: 20\r\n\r\n{}");
    expect(parseGitHubResponse(denied, 1)).toEqual({
      status: 403, headers: { "x-ratelimit-remaining": "0", "retry-after": "20" }, body: Buffer.from("{}"),
    });
  });

  it("runs the real public and team clients through the bridge with a mock upstream", async () => {
    const { connect, api } = await setup();
    connect();
    expect(await openPortfolio(credential)).toMatchObject({ head, content });
    expect(await openTeam(credential)).toEqual({ head, files: {}, draft: null });
    const file = new File([new Uint8Array(image)], "原图.png", { type: "image/png" });
    expect(await commitPortfolio(credential, head, content, { [imagePath]: file })).toBe(revision);
    const digest = Buffer.from(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())).toString("hex");
    const uploads = { U2: { name: file.name, type: file.type, size: file.size, sha256: digest, width: 1, height: 1, uploadedAt: "2026-12-24" } };
    expect(await commitTeam(credential, head, { uploads }, { U2: file })).toBe(revision);
    const writes = api.mock.calls.filter(([, method]) => method === "PATCH");
    expect(writes).toHaveLength(2);
    for (const [path, , , body] of writes) {
      expect(path).toMatch(/\/git\/refs\/heads\/main$/);
      expect(JSON.parse(body!)).toEqual({ sha: revision, force: false });
    }
    expect(JSON.stringify(api.mock.calls)).not.toContain(credential);
  });

  it("allows only issued objects, approved paths, the current base and a single verified parent", async () => {
    const { write, advance, api } = await setup();
    const site = repositoryApi + "/git/", privateGit = teamRepositoryApi + "/git/";
    const entry = { path: "data/content.json", mode: "100644", type: "blob", sha: blob };
    const putTree = (rows: unknown[], base_tree = base, repo = site) => write(repo + "trees", { base_tree, tree: rows });
    const commit = { message: "更新", tree, parents: [head] };
    const move = (force = false) => write(site + "refs/heads/main", { sha: revision, force }, "PATCH");
    expect((await move()).status).toBe(403);
    expect((await putTree([entry])).status).toBe(403);
    expect((await write(site + "commits", commit)).status).toBe(403);
    expect((await write(site + "blobs", { content: "e30=", encoding: "base64" })).status).toBe(201);
    for (const path of ["package.json", ".github/workflows/main.yml", "desk.json", "public/media/cases/C1/../U1.png", "public/media/cases/C1/file.js"]) {
      expect((await putTree([entry, { ...entry, path }])).status).toBe(403);
    }
    expect((await putTree([{ ...entry, path: "desk.json" }], base, privateGit)).status).toBe(403);
    expect((await putTree([{ ...entry, sha: null }])).status).toBe(403);
    expect((await putTree([{ ...entry, mode: "120000" }])).status).toBe(403);
    expect((await putTree([entry, entry])).status).toBe(403);
    expect((await putTree([entry], tree)).status).toBe(409);
    expect((await putTree([entry])).status).toBe(201);
    expect((await write(site + "commits", { ...commit, parents: [head, tree] })).status).toBe(403);
    expect((await write(site + "commits", { ...commit, parents: [tree] })).status).toBe(403);
    expect((await write(site + "commits", commit)).status).toBe(201);
    expect((await move(true)).status).toBe(403);
    advance();
    expect((await move()).status).toBe(409);
    expect(api.mock.calls.some(([, method]) => method === "PATCH")).toBe(false);
  });
});
