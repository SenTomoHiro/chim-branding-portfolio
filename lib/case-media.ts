import type { CaseMedia, PortfolioCase } from "./types";

export function getRoleImages(media: CaseMedia[]) {
  const images = media.filter((asset) => asset.type === "image");
  return { cover: images[0], hero: images[1] };
}

export function getCaseCover(item: PortfolioCase) {
  return item.media.find(asset => asset.type === "image" && asset.id === item.coverMediaId)
    ?? getRoleImages(item.media).cover;
}

export function getCaseHero(item: PortfolioCase) {
  return item.media.find(asset => asset.type === "image" && asset.id === item.heroMediaId)
    ?? getRoleImages(item.media).hero;
}

function bodyExclusions(item: PortfolioCase) {
  if (item.bodyExcludedMediaIds) return new Set(item.bodyExcludedMediaIds);
  const { cover, hero } = getRoleImages(item.media);
  return new Set([cover?.id, hero?.id]);
}

export function getCaseBodyMedia(item: PortfolioCase): CaseMedia[] {
  const excluded = bodyExclusions(item);
  return item.media.filter(asset => !excluded.has(asset.id));
}

export function replaceCaseBodyMedia(item: PortfolioCase, bodyMedia: CaseMedia[]): CaseMedia[] {
  const roleIds = bodyExclusions(item);
  const remaining = [...bodyMedia];
  const merged = item.media.flatMap((asset) => roleIds.has(asset.id) ? [asset] : remaining.length ? [remaining.shift()!] : []);
  return [...merged, ...remaining];
}

export function mediaRole(media: CaseMedia[], asset: CaseMedia): "cover" | "hero" | undefined {
  const roles = getRoleImages(media);
  return asset.id === roles.cover?.id ? "cover" : asset.id === roles.hero?.id ? "hero" : undefined;
}
