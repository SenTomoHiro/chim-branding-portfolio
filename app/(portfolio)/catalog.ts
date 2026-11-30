import content from "@/data/content.json";
import { getPublishedCases } from "@/lib/sort-cases";
import type { ContentData } from "@/lib/types";

const data = content as ContentData;
export const works = (["branding", "photography"] as const).flatMap(business =>
  getPublishedCases(data.cases, data, { business }));
