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
// Validation was added after this recipe. Its encoded bytes are still reusable.
const unchangedEncoderRecipe = "8c6920e8ec9e7ce9a82fb4dab1d4ccf476bdcb8b65577198799cacdefcfe54fe:" +
  "b8b18bee3df6bc2cf5a9b5f8ee1673c4e5ad9097f0f93e27a90611d701b0960f:8.18.7";
// The poster encoders are identical to the recipe before animated WebP playback.
const stillPosterRecipe = "2914af21de8766511e09bb049640c63532b8aa37fcee989a124040fbb0c0bb79:" +
  "b8b18bee3df6bc2cf5a9b5f8ee1673c4e5ad9097f0f93e27a90611d701b0960f:8.18.7";
// Preserve the audited, published RGB sources exactly. A replacement must pass validation.
const legacyCraftRGB = new Map([
  ["l012-drawing.jpg", "f289f559e7e4669193d5446c3fec9e63da3f4ef57c63f8aa94067ab26c81eee3"],
  ["l012-photo.jpg", "2a6a8bb64a9bd52aa1d2e44923f55018682638ab19848102ffb7656cb960f76b"],
  ["n004-dieline.jpg", "2844f35de89c27f3fb1cd230d17bd7f5edfeda25cb63364422395af7ecf33c20"],
  ["n004-drawing.jpg", "53e629806ac1609ec1db483fb02bea33a1463ac3713be607d09623151dfbc82a"],
  ["n004-photo.jpg", "02afc388f2ff6ee05742a61b434ba91e60913af6763a3a2a6947a480eff1975b"],
  ["n023-drawing.jpg", "b3b5c019cbb261c6299ab198eb80276e5f14fdf77cd23a05813e9b233ff12928"],
  ["n023-photo.jpg", "ab997b78df5c91082d28b85e8d65e34bf8cf5ee126cf67f8ae0ad34e96f6fd8f"],
  ["n025-christmas-cup.jpg", "404aad857073a267b1d1ea5b9f90a0358f00b97cc51c9b761726075c3af079b2"],
  ["n025-christmas-sticker.jpg", "bb832e4e8d27da58bc58e370fc0be43316595d23dd0b71c00959a13a1adf1a11"],
  ["n025-drawing.jpg", "9570790b49c6b47a06ef8f80cbed85c2eb920f725f188d1cd606eb0bc0afb9f1"],
  ["n025-newyear-bags.jpg", "26b1868ff5fe368de383f95f7015bccc2857b8dd685dfe6dd57344b65cd74e10"],
  ["n025-newyear-cup.jpg", "1d0e27b004fd8959c679bd003c2e255ae83e269a2a36a7699fe8921b8ee5455b"],
  ["n025-newyear-drawing.jpg", "669e1fc764d98a99d4cb0b306746dbed14b99a183e559c2a9e98d5832426d03f"],
  ["n025-newyear-sticker.jpg", "870c50f37ac672717b218f90025069994f7885849896ba90598315f84e9e3aa8"],
  ["sl005-drawing.jpg", "b97488307f087b93e27ebf66d7d15d018eac2baf1c49d62c37397acb767198a0"],
]);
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
const invalidCraft = [];
for (const file of sources.filter(file => file.startsWith(path.join(root, "site-next/sources/craft") + path.sep))) {
  const input = await readFile(file);
  const { space, hasProfile } = await sharp(input).metadata();
  const legacyRGB = space === "srgb" && legacyCraftRGB.get(path.basename(file)) === digest(input);
  if (space === "cmyk" || (!hasProfile && !legacyRGB)) {
    invalidCraft.push(path.relative(root, file) + " (" + (space === "cmyk" ? "CMYK" : "missing ICC profile") + ")");
  }
}
if (invalidCraft.length) throw new Error("Convert craft sources to sRGB and embed an ICC profile:\n" + invalidCraft.join("\n"));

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
  const metadata = await sharp(input).metadata();
  const playback = key.startsWith("media/") && metadata.format === "webp" && metadata.pages > 1
    ? { animatedSrc: "/" + key } : {};
  if (old?.hash === hash && [recipe, unchangedEncoderRecipe, stillPosterRecipe].includes(old.recipe)) {
    const valid = await Promise.all(old.variants.flatMap(v => ["avif","webp"].map(async format =>
      (await stat(path.join(root, v[format])).catch(() => null))?.size === v[format + "Bytes"])));
    if (valid.every(Boolean)) { manifest[key] = { ...old, ...playback, recipe }; return; }
  }
  const { autoOrient: { width, height } } = metadata;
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
  manifest[key] = { width, height, bytes: input.length, hash, recipe, variants, ...playback };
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
