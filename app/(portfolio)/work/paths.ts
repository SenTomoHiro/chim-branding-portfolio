import { assetPath, canonicalUrl } from "@/lib/site-path";

export const worksIndexPath = assetPath("/works/");
export const workPath = (id: string) => `/work/${encodeURIComponent(id)}/`;
export const workCanonical = (id: string) => canonicalUrl(workPath(id));
export { workRedirects } from "@/lib/retired-works";
