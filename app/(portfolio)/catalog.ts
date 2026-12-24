import content from "@/data/content.json";
import { publicLibrary } from "@/lib/sort-cases";
import { workRedirects as redirects } from "@/lib/retired-works";
import type { ContentData } from "@/lib/types";

const data = content as ContentData;
export const featuredIds = data.featuredIds;
export const works = publicLibrary(data);

// A merged case can later be taken offline by its owner.
const livePaths = new Set(works.map(item => `/work/${item.id}/`));
export const workRedirects = new Map([...redirects].map(([id, path]) =>
  [id, livePaths.has(path) ? path : "/works/"]));
