import { assetPath } from "@/lib/site-path";

export const worksIndexPath = assetPath("/site-next/works/");
export const workPath = (id: string) => `/site-next/work/${encodeURIComponent(id)}/`;

export function workCanonical(id: string) {
  const site = process.env.SITE_URL || "https://sentomohiro.github.io/chim-branding-portfolio";
  return site.replace(/\/$/, "") + workPath(id);
}
