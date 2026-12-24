// The team download embeds the UI here. No project checkout, packages or secrets are bundled.
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const bundled = /*CHIM_BUNDLE*/ null;
const host = "127.0.0.1";
const repoPrefix = "/repos/SenTomoHiro/";
const site = repoPrefix + "chim-branding-portfolio";
const drafts = repoPrefix + "chim-portfolio-drafts";
const standard = "application/vnd.github+json";
const raw = "application/vnd.github.raw+json";
const limit = 72 * 1024 * 1024; // A 50 MiB upload plus base64 and its JSON envelope.
const hash = /^[a-f0-9]{40}$/;
const image = /^public\/media\/cases\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp|avif)$/;
const draftFile = /^files\/U[A-Za-z0-9]{1,200}$/;
const mainRef = "/git/ref/heads/main";

class Failure extends Error {
  constructor(status) {
    super();
    this.status = status;
  }
}
function requireValid(condition, status = 403) {
  if (!condition) throw new Failure(status);
}
function exact(value, ...keys) {
  return value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
function decode(body, status = 400) {
  try { return JSON.parse(body.toString()); }
  catch { throw new Failure(status); }
}
function isSha(value) {
  return typeof value === "string" && hash.test(value);
}

// gh owns credential lookup and authorization. Only sanitized arguments reach the CLI.
// gh --include emits LF after the status line and CRLF between HTTP headers.
export function parseGitHubResponse(output, code) {
  const split = output.indexOf("\r\n\r\n");
  requireValid(split >= 0 && split < 65536, 502);
  const headers = output.toString("latin1", 0, split);
  const status = Number(/^HTTP\/[\d.]+ (\d{3})\b/.exec(headers)?.[1]);
  requireValid(status >= 200 && status < 600 && (code === 0 || status >= 400), 502);
  const safe = {};
  for (const name of ["x-ratelimit-remaining", "retry-after"]) {
    const value = new RegExp("^" + name + ": (\\d+)$", "im").exec(headers)?.[1];
    if (value) safe[name] = value;
  }
  return { status, headers: safe, body: output.subarray(split + 4) };
}

function ghApi(path, method, accept, body) {
  // gh treats +json as text, which corrupts raw binary images.
  const mime = accept === raw ? "application/vnd.github.raw" : standard;
  const args = ["api", "--hostname", "github.com", "--include", "--method", method,
    "-H", "Accept: " + mime, "-H", "X-GitHub-Api-Version: 2022-11-28"];
  if (body !== undefined) args.push("--input", "-", "-H", "Content-Type: application/json");
  return new Promise((resolve, reject) => {
    const child = spawn("gh", [...args, path], {
      stdio: ["pipe", "pipe", "ignore"], timeout: 110_000, windowsHide: true,
    });
    const chunks = [];
    let size = 0;
    child.on("error", () => reject(new Failure(502)));
    child.stdout.on("data", chunk => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
      else child.kill();
    });
    child.on("close", (code, signal) => {
      try {
        requireValid(size <= limit, 413);
        requireValid(!signal, 504);
        resolve(parseGitHubResponse(Buffer.concat(chunks), code));
      } catch (error) { reject(error); }
    });
    child.stdin.on("error", () => {}); // A failed gh process can close stdin before its exit event.
    child.stdin.end(body);
  });
}

function createBridge(api) {
  // Keep the provenance of each object in this process, separate for each repository.
  const sessions = new Map([site, drafts].map(repo => [repo, {
    blobs: new Set(), trees: new Map(), commits: new Map(),
  }]));

  return async function bridge(input) {
    requireValid(exact(input, "url", "method", "accept") || exact(input, "url", "method", "accept", "body"));
    const { url, method, accept, body } = input;
    const origin = "https://api.github.com";
    requireValid(typeof url === "string" && url.startsWith(origin + "/") && /^[\w:/.?=-]+$/.test(url));
    const endpoint = url.slice(origin.length);
    const read = method === "GET";
    requireValid(read ? body === undefined : typeof body === "string");
    if (endpoint === "/user" && read && accept === standard) return api(endpoint, method, accept);
    const repo = [site, drafts].find(name => endpoint === name || endpoint.startsWith(name + "/"));
    requireValid(repo);
    const path = endpoint.slice(repo.length);
    const session = sessions.get(repo);
    const manifest = repo === site ? "data/content.json" : "desk.json";
    if (read) {
      if (path.startsWith("/contents/")) {
        const file = /^\/contents\/([^?]+)\?ref=[a-f0-9]{40}$/.exec(path)?.[1];
        requireValid(accept === raw && (file === manifest || (repo === drafts && draftFile.test(file))));
      } else {
        requireValid(accept === standard && (path === "" || /^\/git\/ref\/heads\/main(?:\?v=\d+)?$/.test(path) ||
          /^\/git\/commits\/[a-f0-9]{40}$/.test(path) ||
          (repo === drafts && /^\/git\/trees\/[a-f0-9]{40}\?recursive=1$/.test(path))));
      }
      return api(endpoint, method, accept);
    }
    requireValid(accept === standard);
    const data = decode(body);
    const write = () => api(endpoint, method, accept, JSON.stringify(data));
    async function create(register) {
      const result = await write();
      if (result.status >= 200 && result.status < 300) {
        const sha = decode(result.body, 502)?.sha;
        requireValid(isSha(sha), 502);
        register(sha);
      }
      return result;
    }
    async function getGit(suffix) {
      const result = await api(repo + suffix, "GET", standard);
      requireValid(result.status === 200, result.status >= 400 ? result.status : 502);
      return decode(result.body, 502);
    }
    async function currentHead() {
      const head = (await getGit(mainRef + "?v=" + Date.now()))?.object?.sha;
      requireValid(isSha(head), 502);
      return head;
    }
    if (method === "POST" && path === "/git/blobs") {
      requireValid(exact(data, "content", "encoding") && data.encoding === "base64" &&
        typeof data.content === "string" && data.content.length > 0 &&
        data.content.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data.content));
      return create(sha => session.blobs.add(sha));
    }
    if (method === "POST" && path === "/git/trees") {
      requireValid(exact(data, "base_tree", "tree") && isSha(data.base_tree) && Array.isArray(data.tree));
      const paths = new Set();
      for (const entry of data.tree) {
        requireValid(exact(entry, "path", "mode", "type", "sha") && entry.mode === "100644" &&
          entry.type === "blob" && session.blobs.has(entry.sha) && typeof entry.path === "string" &&
          (entry.path === manifest || (repo === site ? image : draftFile).test(entry.path)) &&
          !paths.has(entry.path.toLowerCase()));
        paths.add(entry.path.toLowerCase());
      }
      requireValid(paths.has(manifest));
      // A foreign or missing base tree would let a normal commit replace unrelated files.
      const head = await currentHead();
      const parent = await getGit("/git/commits/" + head);
      requireValid(parent?.tree?.sha === data.base_tree, 409);
      return create(sha => session.trees.set(sha, head));
    }
    if (method === "POST" && path === "/git/commits") {
      requireValid(exact(data, "message", "tree", "parents") && typeof data.message === "string" &&
        data.message.length > 0 && data.message.length <= 256 && Array.isArray(data.parents) &&
        data.parents.length === 1 && isSha(data.parents[0]) && session.trees.get(data.tree) === data.parents[0]);
      return create(sha => session.commits.set(sha, data.parents[0]));
    }
    if (method === "PATCH" && path === "/git/refs/heads/main") {
      requireValid(exact(data, "sha", "force") && data.force === false && session.commits.has(data.sha));
      requireValid(await currentHead() === session.commits.get(data.sha), 409);
      return write();
    }
    throw new Failure(403);
  };
}

async function readRequest(req) {
  requireValid(Number(req.headers["content-length"] || 0) <= limit, 413);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    requireValid(size <= limit, 413);
    chunks.push(chunk);
  }
  return decode(Buffer.concat(chunks));
}

export function createTeamServer(bundle, api = ghApi) {
  const bridge = createBridge(api);
  const files = new Map([
    ["/", ["text/html", bundle.html]], ["/app.js", ["text/javascript", bundle.js]], ["/style.css", ["text/css", bundle.css]],
  ]);
  return createServer(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    const media = "'self' blob: data: https://sentomohiro.github.io https://raw.githubusercontent.com";
    response.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
      "connect-src 'self' https://sentomohiro.github.io/chim-branding-portfolio/admin-version.json; img-src " + media + "; media-src " + media + "; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    try {
      const authority = host + ":" + request.socket.localPort;
      const headers = request.headers;
      requireValid(headers.host === authority);
      const file = files.get(request.url);
      if (request.method === "GET" && file) {
        requireValid(!headers["sec-fetch-site"] || ["none", "same-origin"].includes(headers["sec-fetch-site"]));
        response.writeHead(200, { "Content-Type": file[0] + "; charset=utf-8" }).end(file[1]);
        return;
      }
      requireValid(request.url === "/bridge", 404);
      requireValid(request.method === "POST", 405);
      requireValid(headers.origin === "http://" + authority && headers["sec-fetch-site"] === "same-origin");
      requireValid(/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers["content-type"]), 415);
      const input = await readRequest(request);
      const result = await bridge(input);
      const type = input.accept === raw ? "application/octet-stream" : "application/json";
      response.writeHead(result.status, { ...result.headers, "Content-Type": type }).end(result.body);
    } catch (error) {
      response.writeHead(error instanceof Failure ? error.status : 502, { "Content-Type": "application/json" }).end("{}");
    }
  });
}

function start() {
  if (!bundled) {
    console.error("请使用已打包的团队后台启动器。");
    process.exitCode = 1;
    return;
  }
  if (process.platform === "darwin") process.env.PATH += ":/opt/homebrew/bin:/usr/local/bin";
  const check = spawnSync("gh", ["auth", "status", "-h", "github.com"], {
    stdio: "ignore", timeout: 30_000, windowsHide: true,
  });
  if (check.status !== 0) {
    console.error("请安装 GitHub CLI，确认网络连接并运行 gh auth login -h github.com 登录，然后重新打开后台。");
    process.exitCode = 1;
    return;
  }
  const server = createTeamServer(bundled);
  server.listen(0, host, () => {
    const address = "http://" + host + ":" + server.address().port + "/";
    console.log("晴和团队后台  " + address + "\n使用期间请保持窗口打开，按 Ctrl+C 退出。");
    if (process.env.CHIM_NO_OPEN === "1") return;
    const [command, ...args] = process.platform === "win32" ? ["rundll32.exe", "url.dll,FileProtocolHandler"] :
      [process.platform === "darwin" ? "open" : "xdg-open"];
    const opener = spawn(command, [...args, address], { stdio: "ignore", windowsHide: true });
    opener.on("error", () => console.error("请复制上方地址到浏览器打开。"));
    opener.unref();
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) start();
