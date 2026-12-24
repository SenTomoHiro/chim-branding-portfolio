import { retiredWorkPath } from "./retired-works";
import type { AdminUploadProvenance, AssetProvenance, Business, CaseCategory, ContentData, PortfolioCase } from "./types";
import { renumberChapters } from "./chapters";
import { BUSINESSES, CASE_CATEGORIES } from "./taxonomy";
import { getRoleImages } from "./case-media";

const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean) : [];
const businessValues = new Set<string>(BUSINESSES.map((item) => item.value));
const categoryValues = new Set<string>(CASE_CATEGORIES.map((item) => item.value));
const mediaSection = (value: unknown) => {
  if (!value || typeof value !== "object") return undefined;
  const section = value as Record<string, unknown>;
  const title = String(section.title || "").trim();
  if (!title) return undefined;
  const description = String(section.description || "").trim();
  return { eyebrow: String(section.eyebrow || "").trim(), title, description: description || undefined };
};
export function parseAdminUploadProvenance(value: unknown): AdminUploadProvenance | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { sourceType, uploadedAt, sha256, width, height } = value as Record<string, unknown>;
  if (sourceType !== "admin-upload" || typeof uploadedAt !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(uploadedAt)) return undefined;
  const timestamp = new Date(uploadedAt);
  if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString() !== uploadedAt) return undefined;
  if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256)) return undefined;
  if (typeof width !== "number" || !Number.isSafeInteger(width) || width <= 0 ||
      typeof height !== "number" || !Number.isSafeInteger(height) || height <= 0) return undefined;
  return { sourceType, uploadedAt, sha256, width, height };
}

const provenance = (value: unknown): AssetProvenance | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const item = value as Record<string, unknown>;
  if (item.sourceType === "admin-upload") return parseAdminUploadProvenance(item);
  if (item.finalWorkVerified !== true || (item.classification !== "final_design" && item.classification !== "mixed")) return undefined;
  const boundingBox = Array.isArray(item.boundingBox) && item.boundingBox.length === 4
    ? item.boundingBox.map(Number) as [number, number, number, number]
    : undefined;
  return {
    assetId: String(item.assetId || ""),
    sourceType: item.sourceType === "psd" ? "psd" : item.sourceType === "pdf" ? "pdf" : item.sourceType === "ai" ? "ai" : undefined,
    sourcePdf: typeof item.sourcePdf === "string" && item.sourcePdf ? item.sourcePdf : undefined,
    sourcePage: Number.isFinite(Number(item.sourcePage)) ? Number(item.sourcePage) : undefined,
    sourceObject: typeof item.sourceObject === "string" && item.sourceObject ? item.sourceObject : undefined,
    sourcePsd: typeof item.sourcePsd === "string" && item.sourcePsd ? item.sourcePsd : undefined,
    sourceAi: typeof item.sourceAi === "string" && item.sourceAi ? item.sourceAi : undefined,
    sourceArtboard: Number.isFinite(Number(item.sourceArtboard)) ? Number(item.sourceArtboard) : undefined,
    sourceXref: Number.isFinite(Number(item.sourceXref)) ? Number(item.sourceXref) : undefined,
    sourceLayerCount: Number.isFinite(Number(item.sourceLayerCount)) ? Number(item.sourceLayerCount) : undefined,
    boundingBox,
    extractionMethod: String(item.extractionMethod || ""),
    width: Number(item.width), height: Number(item.height), sha256: String(item.sha256 || ""),
    classification: item.classification, finalWorkVerified: true,
  };
};

function checkedIds(value: unknown, allowed: Set<string>, label: string): string[] {
  if (!Array.isArray(value) || value.some(id => typeof id !== "string" || !allowed.has(id)) ||
      new Set(value).size !== value.length) throw new Error(label + "存在无效或重复的编号");
  return [...value];
}

export function parseFeaturedIds(value: unknown, cases: PortfolioCase[]): string[] | undefined {
  if (value === undefined) return;
  return checkedIds(value, new Set(cases.filter(item => item.published).map(item => item.id)), "首页精选");
}

function parseDisplaySettings(input: Record<string, unknown>, item: PortfolioCase) {
  if (new Set(item.media.map(asset => asset.id)).size !== item.media.length) throw new Error("案例内的素材编号不能重复");
  const images = new Set(item.media.filter(asset => asset.type === "image").map(asset => asset.id));
  for (const key of ["coverMediaId", "heroMediaId"] as const) {
    const id = input[key];
    if (id === undefined) continue;
    if (typeof id !== "string" || !images.has(id)) throw new Error(key === "coverMediaId" ? "请重新选择封面图" : "请重新选择 Hero 图");
    item[key] = id;
  }
  for (const key of ["coverAnimated", "heroAnimated", "keepCurrentCoverPoster", "keepCurrentHeroPoster"] as const) {
    const enabled = input[key];
    if (enabled === undefined) continue;
    if (typeof enabled !== "boolean") throw new Error("动效和海报设置必须是布尔值");
    item[key] = enabled;
  }
  if (input.bodyExcludedMediaIds !== undefined) {
    item.bodyExcludedMediaIds = checkedIds(input.bodyExcludedMediaIds, images, "正文排除图片");
  }
  if (input.year !== undefined) {
    if (typeof input.year !== "number" || !Number.isInteger(input.year) || input.year < 1000 || input.year > 9999)
      throw new Error("项目年份需为四位数字");
    item.year = input.year;
  }
  const rank = input.libraryRank;
  if (rank !== undefined) {
    if (typeof rank !== "number" || !Number.isSafeInteger(rank) || rank < 1) throw new Error("案例顺序必须是正整数");
    item.libraryRank = rank;
  }
}

export function parseCase(value: unknown, existing?: PortfolioCase): PortfolioCase {
  if (!value || typeof value !== "object") throw new Error("案例数据无效");
  const input = value as Record<string, unknown>;
  const brandName = String(input.brandName || "").trim();
  const projectName = String(input.projectName || "").trim();
  if (!brandName) throw new Error("请输入品牌名");
  const business = String(input.business || "") as Business;
  if (!businessValues.has(business)) throw new Error("请选择所属业务");
  const submittedCategories = [...new Set(strings(input.categories))];
  if (business === "branding" && (!submittedCategories.length || submittedCategories.some((item) => !categoryValues.has(item)))) throw new Error("品牌设计请至少选择一个有效分类");
  const categories = business === "photography" ? [] : submittedCategories;
  const media = renumberChapters(Array.isArray(input.media) ? input.media.filter((item) => item && typeof item === "object").map((item, index) => {
    const media = item as Record<string, unknown>;
    const type = media.type === "video" ? "video" as const : "image" as const;
    return { id: String(media.id || `${Date.now()}-${index}`), type, src: String(media.src || ""), layout: media.layout === "half" ? "half" as const : "full" as const, width: Number(media.width) > 0 ? Number(media.width) : undefined, height: Number(media.height) > 0 ? Number(media.height) : undefined, ...(type === "image" && Boolean(media.portfolioPdfSelected) ? { portfolioPdfSelected: true } : {}), section: mediaSection(media.section), provenance: provenance(media.provenance) };
  }).filter((item) => item.src) : []);
  const deliverables = strings(input.deliverables);
  if (deliverables.length > 12) throw new Error("交付内容最多 12 项");
  if (deliverables.some(item => Array.from(item).length > 20)) throw new Error("每项交付内容最多 20 字");
  const result: PortfolioCase = {
    ...(deliverables.length ? { deliverables } : {}),
    id: existing?.id || String(input.id || `C${Date.now()}`), brandName, projectName,
    intro: String(input.intro || "").trim(), business,
    categories: categories as CaseCategory[], primaryIndustry: String(input.primaryIndustry || "").trim(),
    media, published: Boolean(input.published),
    includeInPortfolioPdf: Boolean(input.includeInPortfolioPdf),
  };
  if (result.published && retiredWorkPath(result.id)) throw new Error("该旧址已跳转，请编辑对应主案。");
  const roles = getRoleImages(result.media);
  if (result.published && (!roles.cover || !roles.hero)) throw new Error("已发布案例至少需要 2 张图片（封面与详情页首图）");
  // Preserve any prior casebook metadata without requiring it for a website update.
  parseDisplaySettings(input, result);
  return result;
}

export function assertUniqueTitle(data: ContentData, item: PortfolioCase) {
  if (data.cases.some((entry) => entry.brandName === item.brandName && entry.projectName === item.projectName && entry.id !== item.id)) throw new Error("品牌名与项目名组合已存在，请使用唯一标题。");
}
