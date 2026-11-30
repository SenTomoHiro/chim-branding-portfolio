import type { MetadataRoute } from "next";
import { assetPath, canonicalUrl } from "@/lib/site-path";

export const dynamic = "force-static";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: assetPath("/"), disallow: assetPath("/admin/") },
    sitemap: canonicalUrl("/sitemap.xml"),
  };
}
