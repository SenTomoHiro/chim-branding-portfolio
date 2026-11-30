const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const publishedAssets = process.env.NEXT_PUBLIC_PAGES_ASSETS === "1";

export function assetPath(source: string) {
  if (!source.startsWith("/") || source.startsWith("//")) return source;
  const path = publishedAssets
    ? source.replace(/^\/fonts\/site-next\//, "/assets/fonts/")
      .replace(/^\/site-next\/(images|works|sources|menu-study\.mp4)(?=\/|$)/, "/assets/$1")
      .replace(/^\/(qr|media)\//, "/assets/$1/")
    : source;
  return basePath + path;
}

export function canonicalUrl(route: string) {
  const site = process.env.SITE_URL || "https://sentomohiro.github.io/chim-branding-portfolio";
  return site.replace(/\/$/, "") + route;
}
