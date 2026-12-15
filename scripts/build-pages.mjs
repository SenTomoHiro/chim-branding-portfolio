import { copyFile, cp, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const staging = await mkdtemp(path.join(tmpdir(), "chim-pages-"));
const output = path.join(staging, "out");
const buildTarget = process.argv[2] === "--server" ? "server" : "pages";
const basePath = buildTarget === "server" ? "" : (process.env.NEXT_PUBLIC_BASE_PATH ?? "/chim-branding-portfolio");
const defaultSiteURL = buildTarget === "server" ? "https://example.invalid" : `https://sentomohiro.github.io${basePath}`;
const siteURL = (process.env.SITE_URL || defaultSiteURL).replace(/\/$/, "");

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", ...options });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`)));
  });
}

async function addCompatibilityPages() {
  const retired = new Map(Object.entries(JSON.parse(await readFile(path.join(root, "data/retired-works.json"), "utf8"))));
  const details = await readdir(path.join(output, "work"), { withFileTypes: true });
  const routes = ["", "about/", "contact/", "services/", "works/", "work/",
    ...details.filter(entry => entry.isDirectory()).map(entry => `work/${entry.name}/`)];
  for (const route of routes) {
    const html = await readFile(path.join(output, route, "index.html"), "utf8");
    if (!html.includes("<html")) throw new Error(`Missing exported page: /${route}`);
    const id = /^work\/([^/]+)\/$/.exec(route)?.[1];
    const destination = retired.get(id) ?? `/${route}`;
    const target = `${basePath}${destination}`;
    const canonical = `${siteURL}${destination}`;
    const directory = path.join(output, "site-next", route);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, "index.html"), `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, follow">
<script>location.replace(${JSON.stringify(target).replaceAll("<", "\\u003c")} + location.search + location.hash);</script>
<meta http-equiv="refresh" content="0;url=${target}">
<link rel="canonical" href="${canonical}">
<title>页面地址已更新</title>
</head>
<body><p><a href="${target}">页面地址已更新，点击前往新地址。</a></p></body>
</html>
`);
  }
  console.log(`Generated ${routes.length} compatibility pages`);
}

try {
  await mkdir(path.join(staging, "data"));
  await Promise.all([
    cp(path.join(root, "data/content.json"), path.join(staging, "data/content.json")),
    cp(path.join(root, "data/retired-works.json"), path.join(staging, "data/retired-works.json")),
    cp(path.join(root, "data/corridor.json"), path.join(staging, "data/corridor.json")),
    cp(path.join(root, "data/reels.json"), path.join(staging, "data/reels.json")),
    cp(path.join(root, "data/craft.json"), path.join(staging, "data/craft.json")),
    cp(path.join(root, "data/video.json"), path.join(staging, "data/video.json")),
    cp(path.join(root, "app"), path.join(staging, "app"), { recursive: true, filter: (source) => !source.includes(`${path.sep}admin${path.sep}`) && !source.includes(`${path.sep}api${path.sep}`) }),
    cp(path.join(root, "components"), path.join(staging, "components"), { recursive: true }),
    cp(path.join(root, "lib"), path.join(staging, "lib"), { recursive: true }),
    cp(path.join(root, "public"), path.join(staging, "public"), { recursive: true, filter: source => source !== path.join(root, "public", "media") }),
    cp(path.join(root, "next.config.ts"), path.join(staging, "next.config.ts")),
    cp(path.join(root, "tsconfig.json"), path.join(staging, "tsconfig.json")),
    symlink(path.join(root, "node_modules"), path.join(staging, "node_modules")),
  ]);
  await cp(path.join(root, "pages-static", "admin"), path.join(staging, "app", "admin"), { recursive: true });
  // Legacy routes and the PDF renderer keep their runtime contract on the same static origin.
  const content = JSON.parse(await readFile(path.join(staging, "data/content.json"), "utf8"));
  const manifest = JSON.parse(await readFile(path.join(staging, "public/site-next/images/manifest.json"), "utf8"));
  const mediaUrls = {};
  // The editor also needs previews of archived originals and ordinary drafts.
  const used = new Set(content.cases.flatMap(item => item.media.map(asset => asset.src)).filter(src => src.startsWith("/media/")));
  for (const src of used) {
    const entry = manifest[src.slice(1)];
    if (entry?.variants.length && !entry.animatedSrc) {
      mediaUrls[src] = entry.variants.at(-1).webp;
    } else {
      // Copy animated originals for playback as well as media without responsive variants.
      const target = path.join(staging, "public", src);
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(path.join(root, "public", src), target);
    }
  }
  const reels = JSON.parse(await readFile(path.join(staging, "data/reels.json"), "utf8"));
  const reelMedia = new Set(content.cases.filter(item => item.published === true)
    .flatMap(item => [
      reels[item.id]?.src, reels[item.id]?.poster,
      ...item.media.filter(asset => asset.type === "video").map(asset => asset.poster),
    ]).filter(src => src?.startsWith("/media/")));
  for (const src of reelMedia) {
    const target = path.join(staging, "public", src);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(root, "public", src), target);
  }
  await writeFile(path.join(staging, "lib/deployed-media.json"), JSON.stringify(mediaUrls));
  await run(path.join(root, "node_modules", ".bin", "next"), ["build", "--webpack"], {
    cwd: staging,
    env: { ...process.env, NEXT_PUBLIC_BASE_PATH: basePath, NEXT_PUBLIC_PAGES_ASSETS: "1", SITE_URL: siteURL, BUILD_TARGET: buildTarget },
  });
  // Keep the source tree and the image-cache recipes stable. The exported
  // namespace reserves /site-next exclusively for compatibility documents.
  const assets = path.join(output, "assets");
  await mkdir(assets, { recursive: true });
  const legacyAssets = path.join(output, "site-next");
  for (const name of await readdir(legacyAssets)) {
    await rename(path.join(legacyAssets, name), path.join(assets, name));
  }
  await rm(legacyAssets, { recursive: true });
  for (const [from, to] of [
    ["fonts/site-next", "assets/fonts"],
    ["qr", "assets/qr"],
  ]) {
    await rename(path.join(output, from), path.join(output, to));
  }
  const media = path.join(output, "media");
  await rename(media, path.join(output, "assets/media")).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
  await addCompatibilityPages();
  await rm(path.join(root, "out"), { recursive: true, force: true });
  await mkdir(path.join(root, "out"), { recursive: true });
  await cp(output, path.join(root, "out"), { recursive: true });
} finally {
  await rm(staging, { recursive: true, force: true });
}
