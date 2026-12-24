import { existsSync } from "node:fs";
import { assetPath } from "../../../lib/site-path";
import type { PortfolioCase } from "../../../lib/types";

// The delivered movies belong to the case. Editing the homepage or a film
// selection cannot enable an undelivered asset or disable an existing one.
const revised = new Set(["F-DAK", "F-ITONJUICE", "F-MAUI-POKE", "N003", "N009", "N010", "N012", "N014", "N016", "N021", "N023", "N024", "N027", "N043", "SL001", "SL002", "SL004"]);
const delivered = new Set([...revised, "L015", "L018", "L020", "L022", "L023", "N006", "N011", "N065"]);
const newArtwork = new Set(["F-DAK", "F-MAUI-POKE", "N009", "N012", "N014", "N016", "N024", "N027", "SL001", "SL004"]);
function version(id: string, hero: boolean) {
  if (id === "N012") return "zheng1";
  if (newArtwork.has(id) || (!hero && (id === "N021" || id === "F-ITONJUICE"))) return "art4";
  return "layers1";
}

type Role = "cover" | "hero";
export type MotionAsset = { src: string; poster?: string };

// Only resolve verified files at build time. No filesystem or complete
// content document is shipped with the client video player.
export function caseMotion(item: PortfolioCase, role: Role): MotionAsset | undefined {
  const { id } = item;
  const selected = item[`${role}MediaId`];
  const keepPoster = (role === "cover" ? item.keepCurrentCoverPoster : item.keepCurrentHeroPoster) ?? !selected;
  const active = item[`${role}Animated`] ?? (keepPoster && delivered.has(id));
  if (!active || !/^[a-zA-Z0-9_-]+$/.test(id)) return;
  const base = `/motion/cases-r282/${id}-${role}`;
  if (!existsSync(`public${base}.mp4`)) return;
  const suffix = revised.has(id) ? `?v=${version(id, role === "hero")}` : "";
  const poster = keepPoster && revised.has(id) && existsSync(`public${base}.webp`)
    ? assetPath(`${base}.webp${suffix}`) : undefined;
  return { src: assetPath(`${base}.mp4${suffix}`), poster };
}
