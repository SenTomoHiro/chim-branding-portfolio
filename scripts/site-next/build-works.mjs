// Run with tsx to share the established content origin with the application.
import { mkdir, readFile, writeFile, rename, access } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { getContentOrigin } from "../../lib/origins.ts";
import { imagePipeline } from "./encode-image.mjs";

const contentOrigin = getContentOrigin();
const directory = path.resolve("public/site-next/works");
await mkdir(directory, { recursive: true });
const manifest = path.join(directory, "thumbs.json");
const previous = await readFile(manifest, "utf8").then(JSON.parse).catch(error => {
  if (error.code !== "ENOENT") throw error;
  return {};
});
async function fetchFile(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(response.status + " " + url);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt >= 2) throw error;
    }
  }
}
const content = JSON.parse(await readFile("data/content.json", "utf8").catch(error => {
  if (error.code !== "ENOENT") throw error;
  return fetchFile(contentOrigin + "/data/content.json");
}));
const cases = content.cases.filter(item => item.published);
const result = {};
const targetBytes = 14500;
async function bake(item) {
  const selectedCover = item.media.find(image => image.type === "image" && image.id === item.coverMediaId);
  const images = selectedCover ? [selectedCover] : item.media.filter(image => image.type === "image");
  const cover = images[0].src;
  const old = previous[item.id];
  const portrait = item.id === "L013" || item.id === "L014";
  if (old?.cover === cover && Boolean(old.portrait) === portrait && images.some(i => i.src === old.source) && !process.argv.includes("--force")) {
    const paths = Object.values(old.variants).flatMap(v => [v.avif, v.webp]);
    if (await Promise.all(paths.map(file => access(path.join(directory, file)).then(() => true, () => false))).then(xs => xs.every(Boolean))) {
      result[item.id] = old;
      return;
    }
  }
  let best;
  for (const image of images) {
    if (best && image.width && image.width <= best.width && best.width < 860) continue;
    const local = path.join("public", image.src);
    const input = await readFile(local).catch(error => {
      if (error.code !== "ENOENT") throw error;
      return fetchFile(image.src.startsWith("/media/") ? contentOrigin + "/public" + image.src : image.src);
    });
    const {autoOrient: {width, height}} = await sharp(input).metadata();
    if (!best || width > best.width) best = {width, height, input, source:image.src};
    if (width >= 860) break;
  }
  if (!best) throw new Error("Missing portfolio image for " + item.id);
  const {input, width, height, source} = best;
  const cropWidth = portrait ? width : Math.min(width, Math.floor(height * 1.5));
  const cropHeight = portrait ? height : Math.min(height, Math.round(cropWidth / 1.5));
  const crop = await sharp(input).autoOrient().resize(cropWidth,cropHeight,{fit:"cover",withoutEnlargement:true}).png().toBuffer();
  const hash = createHash("sha256").update(input).digest("hex").slice(0,10);
  const variants = [];
  for (const size of new Set([Math.min(480,cropWidth), Math.min(960,cropWidth)])) {
    const base = item.id + "-" + hash + (portrait ? "-portrait-" : "-") + size;
    const variant = {width:size};
    for (const format of ["avif","webp"]) {
      let quality = format === "avif" ? 53 : 74;
      let bytes;
      do {
        bytes = await imagePipeline(crop,size)[format]({quality,effort:4}).toBuffer();
        quality -= 7;
      } while (bytes.length > targetBytes && quality >= 18);
      variant[format] = base + "." + format;
      await writeFile(path.join(directory,variant[format]),bytes);
    }
    variants.push(variant);
  }
  result[item.id] = {cover,source,width,height,cropWidth,variants,...(portrait && {portrait:true})};
}
const tasks = cases.values();
await Promise.all(Array.from({length:4},async () => {for (const item of tasks) await bake(item)}));
const ordered = Object.fromEntries(cases.map(c=>[c.id,result[c.id]]));
const temp = manifest + "." + process.pid;
await writeFile(temp, JSON.stringify(ordered) + "\n");
await rename(temp,manifest);
console.log(cases.length + " published works prepared");
