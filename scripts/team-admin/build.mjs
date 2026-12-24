import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Use the same pinned compiler as the repository's existing tsx build.
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("tsx"))("esbuild");
const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (name) => readFile(path.join(root, name), "utf8");
const manifest = JSON.parse(await read("public/site-next/images/manifest.json"));
const previews = Object.fromEntries(
  Object.entries(manifest)
    .filter(([key, image]) => key.startsWith("media/") && image.variants?.length)
    .map(([key, image]) => ["/" + key, image.variants[0].webp.replace(/^\/site-next\//, "/assets/")]),
);
// Compare only executable sources and film selections. A new case alone
// never forces the team to download a new launcher.
const edition = createHash("sha256");
for (const file of [
  "scripts/team-admin/client.js",
  "scripts/team-admin/server.mjs",
  "components/admin/desk/desk.js",
  "components/admin/desk/session.js",
  "components/admin/desk/screenings.json",
  "app/(portfolio)/selection.json",
  "components/admin/portfolio-data.ts",
  "components/admin/portfolio-git.ts",
  "components/admin/portfolio-team.ts",
]) {
  edition.update(await read(file));
}
const version = edition.digest("hex");
if (process.argv[3])
  await writeFile(
    process.argv[3],
    JSON.stringify({
      revision: process.env.GITHUB_SHA || "local",
      target: process.argv[4],
      launcher: version,
    }) + "\n",
  );
const result = await build({
  entryPoints: [path.join(root, "scripts/team-admin/client.js")],
  bundle: true,
  platform: "browser",
  format: "iife",
  minify: true,
  write: false,
  target: "es2022",
  define: {
    CHIM_LAUNCHER_VERSION: JSON.stringify(version),
    CHIM_TEAM_BRIDGE: "true",
    "process.env.NEXT_PUBLIC_ADMIN_BRANCH": '"main"',
  },
  plugins: [
    {
      name: "preview-map",
      setup(builder) {
        builder.onResolve({ filter: /^preview-map$/ }, () => ({ path: "previews", namespace: "chim" }));
        builder.onLoad({ filter: /.*/, namespace: "chim" }, () => ({
          contents: JSON.stringify(previews),
          loader: "json",
        }));
      },
    },
  ],
});
const html =
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>晴和 · 团队案例管理</title><link rel="stylesheet" href="/style.css"><script defer src="/app.js"></script><body><main class="chim-portal"><nav><strong>晴和 · 团队后台</strong><button>读取最新版本</button></nav><p id="upgrade" hidden>后台或成片记录已有更新。请先保存团队草稿，再从 <a href="https://sentomohiro.github.io/chim-branding-portfolio/admin/" target="_blank" rel="noreferrer">管理页下载新版</a>，以免沿用旧清单。</p><div id="feedback" role="status"></div><div id="chim-desk"></div></main></body></html>';
const css =
  "body{margin:0}#feedback:not(:empty){padding:12px 4px}" +
  (await read("components/admin/desk/gateway.css")) +
  (await read("components/admin/desk/desk.css"));
const js = result.outputFiles[0].text;
const source = await read("scripts/team-admin/server.mjs");
const marker = "/*CHIM_BUNDLE*/ null";
if (!source.includes(marker) || !js.includes("/bridge") || js.includes("Authorization"))
  throw new Error("Unexpected launcher build");
await writeFile(
  process.argv[2],
  source.replace(marker, () => JSON.stringify({ html, css, js })),
);
