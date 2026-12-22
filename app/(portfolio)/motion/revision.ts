import selection from "../selection.json";
import { assetPath } from "@/lib/site-path";

export const selectedCases = new Set(Object.values(selection).flat());

// Keep the editorial selection intact when the artwork only survives as a single raster layer.
export const stillOnly = new Set(["L001", "L004"]);
const revised = new Set(["F-DAK", "F-ITONJUICE", "F-MAUI-POKE", "N003", "N009", "N010", "N012", "N014", "N016", "N021", "N023", "N024", "N027", "N043", "SL001", "SL002", "SL004"]);
const newArtwork = new Set(["F-DAK", "F-MAUI-POKE", "N009", "N012", "N014", "N016", "N024", "N027", "SL001", "SL004"]);
function version(id: string, hero: boolean) {
  if (id === "N012") return "zheng1";
  if (newArtwork.has(id) || (!hero && (id === "N021" || id === "F-ITONJUICE"))) return "art4";
  return "layers1";
}

export function casePoster(id?: string, hero = false) {
  if (!id || !revised.has(id)) return undefined;
  return assetPath(`/motion/cases-r282/${id}-${hero ? "hero" : "cover"}.webp?v=${version(id, hero)}`);
}
export function caseMovie(id: string, hero: boolean) {
  const suffix = revised.has(id) ? `?v=${version(id, hero)}` : "";
  return assetPath(`/motion/cases-r282/${id}-${hero ? "hero" : "cover"}.mp4${suffix}`);
}
