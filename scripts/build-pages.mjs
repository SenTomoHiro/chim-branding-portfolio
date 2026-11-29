import { copyFile, cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const staging = await mkdtemp(path.join(tmpdir(), "chim-pages-"));
const output = path.join(staging, "out");

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", ...options });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`)));
  });
}

try {
  await mkdir(path.join(staging, "data"));
  await Promise.all([
    cp(path.join(root, "data/content.json"), path.join(staging, "data/content.json")),
    cp(path.join(root, "data/corridor.json"), path.join(staging, "data/corridor.json")),
    cp(path.join(root, "data/reels.json"), path.join(staging, "data/reels.json")),
    cp(path.join(root, "data/craft.json"), path.join(staging, "data/craft.json")),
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
  const used = new Set(content.cases.flatMap(item => item.media.map(asset => asset.src)).filter(src => src.startsWith("/media/")));
  for (const src of used) {
    const entry = manifest[src.slice(1)];
    if (entry?.variants.length) {
      mediaUrls[src] = entry.variants.at(-1).webp;
    } else {
      // Videos and non-raster media have no responsive variants.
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
  await run(path.join(root, "node_modules", ".bin", "next"), ["build", "--webpack"], { cwd: staging, env: { ...process.env, BUILD_TARGET: "pages" } });
  await rm(path.join(root, "out"), { recursive: true, force: true });
  await mkdir(path.join(root, "out"), { recursive: true });
  await cp(output, path.join(root, "out"), { recursive: true });
} finally {
  await rm(staging, { recursive: true, force: true });
}
