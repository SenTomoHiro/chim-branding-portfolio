import selection from "../../app/(portfolio)/selection.json";
import { getCaseCover, getCaseHero } from "../../lib/case-media";
import { renumberChapters } from "../../lib/chapters";
import { retiredWorkPath } from "../../lib/retired-works";
import type { Business, CaseCategory, CaseMedia, ContentData, PortfolioCase } from "../../lib/types";
import { assertUniqueTitle, parseAdminUploadProvenance, parseCase, parseFeaturedIds } from "../../lib/validation";
import screenings from "./desk/screenings.json";

type Role = "cover" | "hero";
export type DeskCase = {
  b: string; year?: string; p: string; d: string; v: string; t: Business; c: CaseCategory[]; h: string;
  pub: boolean; photos: string[]; cover: string; hero: string;
  dyn: Record<Role, boolean>; explicit?: Partial<Record<Role, boolean>>;
};
type Upload = {
  name: string; type: string; width: number; height: number;
  sha256: string; uploadedAt: string; size: number;
};
export type DeskState = {
  version: number; base: string; changes: Record<string, DeskCase>; removed: string[]; order: string[]; orderEdited?: boolean;
  groups: Record<string, string[]>; picks: Record<string, Record<string, string[]>>;
  uploads: Record<string, Upload>;
};
const formats = new Map([["image/jpeg","jpg"], ["image/webp","webp"], ["image/png","png"], ["image/avif","avif"]]);
const equal = (a: string[], b: string[]) => a.length === b.length && a.every((x, n) => x === b[n]);

function updateRoles(item: PortfolioCase, old: PortfolioCase | undefined, c: DeskCase) {
  const images = item.media.filter(m => m.type === "image").map(m => m.id);
  const original = old?.media.filter(m => m.type === "image").map(m => m.id) ?? [];
  const reordered = !equal(images, original);
  if (reordered) {
    const excluded = old ? old.bodyExcludedMediaIds ?? original.slice(0, 2) : [c.cover, c.hero];
    item.bodyExcludedMediaIds = [...new Set(excluded)].filter(id => images.includes(id));
  }
  for (const r of ["cover","hero"] as const) {
    if (!images.includes(c[r])) throw new Error("请为已发布案例指定有效的封面和 Hero 图。");
    const media = r === "cover" ? "coverMediaId" : "heroMediaId";
    const poster = r === "cover" ? "keepCurrentCoverPoster" : "keepCurrentHeroPoster";
    const animated = r === "cover" ? "coverAnimated" : "heroAnimated";
    const source = old && (r === "cover" ? getCaseCover(old) : getCaseHero(old));
    const keep = old?.[poster] ?? !old?.[media];
    const active = old?.[animated] ?? (keep && screenings.delivered.includes(item.id));
    const replaced = c[r] !== source?.id || Boolean(c.explicit?.[r]);
    // Requests are recorded separately until a matching movie is delivered.
    // A gallery reorder alone keeps the old source and its independent poster.
    if (replaced || reordered) {
      item[media] = c[r];
      item[poster] = !replaced && keep;
    }
    if (replaced || (!c.dyn[r] && active)) item[animated] = false;
  }
}

export function publishedContent(data: ContentData, state: DeskState, originalOrder: string[]): {
  content: ContentData; paths: Record<string, string>;
} {
  const paths: Record<string, string> = {};
  const cases = new Map(data.cases.map(item => [item.id, item]));
  const removed = new Set(state.removed);
  const knownMedia = new Set(data.cases.flatMap(c => c.media.map(m => m.id)));
  const order = new Set(state.order);
  if (order.size !== state.order.length || data.cases.some(c => !order.has(c.id))) {
    throw new Error("案例库排序不完整，请重新读取草稿。");
  }

  for (const id of state.order) {
    const old = cases.get(id);
    const change = state.changes[id];
    if (!change && !removed.has(id)) continue;
    if (!/^[A-Za-z0-9_-]+$/.test(id) || id in Object.prototype || retiredWorkPath(id)) {
      throw new Error("请核对案例编号，已归档的案例不能发布。");
    }
    // A private edit or deletion can only take the existing public version offline.
    if (removed.has(id) || !change.pub) {
      if (old?.published) cases.set(id, { ...old, published: false });
      continue;
    }
    const previous = new Map(old?.media.map(m => [m.id, m]));
    const images = change.photos.map((mid): CaseMedia => {
      const existing = previous.get(mid);
      if (existing?.type === "image") return existing;
      const upload = state.uploads[mid];
      const ext = formats.get(upload?.type);
      const provenance = parseAdminUploadProvenance({ ...upload, sourceType: "admin-upload" });
      if (!/^U[A-Za-z0-9]{1,200}$/.test(mid) || knownMedia.has(mid) || !ext || !provenance ||
          !Number.isSafeInteger(upload.size) || upload.size <= 0 || upload.size > 50 * 1024 * 1024) {
        throw new Error("图片缺失、重复或格式不受支持，请重新上传。");
      }
      knownMedia.add(mid);
      const src = "/media/cases/" + id + "/" + mid + "." + ext;
      paths[mid] = "public" + src;
      return { id: mid, type: "image", src, layout: "full", provenance, width: upload.width, height: upload.height };
    });
    // The desk only edits images. Retain non-image assets in their original slots.
    const media = [...images];
    old?.media.forEach((m, n) => { if (m.type !== "image") media.splice(n, 0, m); });
    const item: PortfolioCase = {
      ...old, id, brandName: change.b.trim(), projectName: change.p.trim(), intro: change.d,
      primaryIndustry: change.h, business: change.t, categories: change.t === "photography" ? [] : [...change.c],
      media: old && equal(old.media.map(m => m.id), media.map(m => m.id)) ? old.media : renumberChapters(media),
      published: true, includeInPortfolioPdf: old?.includeInPortfolioPdf ?? false,
    };
    if (change.year === "") delete item.year;
    else if (change.year !== undefined) item.year = Number(change.year);
    const deliverables = change.v.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (deliverables.length || old?.deliverables) item.deliverables = deliverables;
    updateRoles(item, old, change);
    // Validate current website requirements but retain source metadata unknown to the parser.
    parseCase(item, old);
    cases.set(id, item);
  }
  const visible = (id: string) => cases.get(id)?.published === true;
  const live = state.order.filter(visible);
  const before = originalOrder.filter(visible);
  const added = live.filter(id => !originalOrder.includes(id));
  // The desk interleaves businesses, while the two legacy indexes are separate.
  // Reloading a newly published photography case must not silently override the
  // curated category orders on the next save. Infer only for older drafts.
  const edited = state.orderEdited ?? !equal(live, [...added, ...before]);
  const ranked = data.cases.some(c => c.libraryRank !== undefined);
  const reordered = (edited && !equal(live, before)) || (ranked && added.length > 0);
  if (reordered) live.forEach((id, rank) => cases.set(id, { ...cases.get(id)!, libraryRank: rank + 1 }));
  const content = { ...data, cases: [...cases.values()] };
  for (const item of content.cases) {
    if (item.published && state.changes[item.id]) assertUniqueTitle(content, item);
  }
  const businessOrder = (business: Business, previous: string[]) => {
    const belongs = (id: string) => cases.get(id)?.business === business;
    const ids = state.order.filter(belongs);
    return reordered ? ids : [...ids.filter(id => !previous.includes(id)), ...previous.filter(belongs)];
  };
  content.defaultOrder = businessOrder("branding", data.defaultOrder);
  content.photographyCaseOrder = businessOrder("photography", data.photographyCaseOrder);
  const featured = state.groups.featured.filter(visible);
  const original = data.featuredIds ?? selection.featured.filter(id => data.cases.some(c => c.id === id && c.published));
  if (!equal(original, featured)) content.featuredIds = parseFeaturedIds(featured, content.cases);
  return { content, paths };
}
