import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { imagePipeline } from "./site-next/encode-image.mjs";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const output = path.join(root, "site-next/images");
const manifestPath = path.join(output, "manifest.json");
const steps = [640, 1080, 1600, 2400, 3200];
const supported = /\.(avif|jpe?g|png|tiff?|webp)$/i;
const digest = data => createHash("sha256").update(data).digest("hex");
const recipe = digest(await readFile(fileURLToPath(import.meta.url))) + ":" +
  digest(await readFile(new URL("./site-next/encode-image.mjs", import.meta.url))) + ":" + sharp.versions.vips;

async function collect(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => {
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) return collect(name);
    return entry.isFile() && supported.test(entry.name) ? [name] : [];
  }));
  return nested.flat();
}

// The previous recipe used the same WebP encoder. Reuse its q80 files when
// only the AVIF quality and the transfer budgets have changed.
const previousRecipe = "0cce4c095f1f1763f0ad20b4544691e3a6761c696dc8f125ab0307e365d03412:" +
  "b8b18bee3df6bc2cf5a9b5f8ee1673c4e5ad9097f0f93e27a90611d701b0960f:8.18.7";
const budgets = { avif: { 2400: 900_000, 3200: 1_200_000 }, webp: { 2400: 1_200_000 } };

async function encode(input, key, width, format) {
  const limit = budgets[format][width] ?? Infinity;
  const initialQuality = format === "avif" ? 60 : 80;
  for (let quality = initialQuality; quality >= 1; quality--) {
    const pipeline = imagePipeline(input, width);
    const bytes = await (format === "avif" ? pipeline.avif({ quality, effort: 4, chromaSubsampling: "4:4:4" })
      : pipeline.webp({ quality, effort: 4 })).toBuffer();
    if (quality < initialQuality || bytes.length > limit) {
      console.log(JSON.stringify({ key, width, format, quality, bytes: bytes.length, limit }));
    }
    if (bytes.length <= limit) return { bytes, quality };
  }
  throw new Error(format + " cannot meet the " + width + "px budget at quality 1");
}

const previous = await readFile(manifestPath, "utf8").then(JSON.parse).catch(error => {
  if (error.code !== "ENOENT") throw error;
  return {};
});
const sources = (await Promise.all(["media", "site-next/sources"].map(dir => collect(path.join(root, dir))))).flat().sort();
const manifest = {};
let changed = 0;
const encoded = { avif: 0, webp: 0 };
const start = Date.now();
sharp.concurrency(2);
async function processFile(file) {
  const key = path.relative(root, file).split(path.sep).join("/");
  const input = await readFile(file);
  const hash = digest(input);
  const old = previous[key];
  if (old?.hash === hash && old.recipe === recipe) {
    const valid = await Promise.all(old.variants.flatMap(v => ["avif","webp"].map(async format =>
      (await stat(path.join(root, v[format])).catch(() => null))?.size === v[format + "Bytes"])));
    if (valid.every(Boolean)) { manifest[key] = old; return; }
  }
  const { autoOrient: { width, height } } = await sharp(input).metadata();
  const widths = steps.filter(w => w <= width);
  if (!widths.length) widths.push(width);
  const dir = path.join(output, key);
  await mkdir(dir, { recursive: true });
  const variants = [];
  for (const w of widths) {
    const variant = { width: w };
    const cached = old?.hash === hash ? old.variants.find(v => v.width === w) : undefined;
    for (const format of ["avif", "webp"]) {
      const reusableWebp = format === "webp" && old?.recipe === previousRecipe && sharp.versions.vips === "8.18.7" &&
        cached?.webpQuality === 80 && cached.webpBytes <= (budgets.webp[w] ?? Infinity);
      if (cached && (old.recipe === recipe || reusableWebp)) {
        const length = (await stat(path.join(root, cached[format])).catch(() => null))?.size;
        if (length === cached[format + "Bytes"]) {
          variant[format] = cached[format];
          variant[format + "Bytes"] = length;
          variant[format + "Quality"] = cached[format + "Quality"];
          continue;
        }
      }
      const { bytes, quality } = await encode(input, key, w, format);
      encoded[format]++;
      const target = path.join(dir, digest(bytes).slice(0, 12) + "-" + w + "." + format);
      const temporary = target + "." + process.pid;
      await writeFile(temporary, bytes);
      await rename(temporary, target);
      variant[format] = "/" + path.relative(root, target).split(path.sep).join("/");
      variant[format + "Bytes"] = bytes.length;
      variant[format + "Quality"] = quality;
    }
    variants.push(variant);
  }
  manifest[key] = { width, height, bytes: input.length, hash, recipe, variants };
  changed++;
  if (changed % 50 === 0) console.log(changed + " source images processed");
}

const queue = sources.values();
await Promise.all(Array.from({length: 4}, async () => {
  for (const file of queue) {
    try { await processFile(file); } catch (error) { throw new Error("Encoding " + file, { cause: error }); }
  }
}));
const ordered = Object.fromEntries(Object.keys(manifest).sort().map(key => [key, manifest[key]]));
await mkdir(output, { recursive: true });
const temp = manifestPath + "." + process.pid;
await writeFile(temp, JSON.stringify(ordered) + "\n");
await rename(temp, manifestPath);
const currentFiles = new Set(Object.values(ordered).flatMap(entry => entry.variants.flatMap(v => [v.avif, v.webp])));
for (const file of await collect(output)) {
  if (!currentFiles.has("/" + path.relative(root, file).split(path.sep).join("/"))) await rm(file);
}
console.log(sources.length + " sources, " + changed + " rebuilt in " + ((Date.now() - start) / 1000).toFixed(2) + "s");
console.log("Encoded variants: " + JSON.stringify(encoded));
