import { assetPath, canonicalUrl } from "@/lib/site-path";

export const worksIndexPath = assetPath("/works/");
export const workRedirects: Record<string, string> = { N084: "SL002" };
export const workPath = (id: string) => `/work/${encodeURIComponent(id)}/`;
export const workCanonical = (id: string) => canonicalUrl(workPath(id));
