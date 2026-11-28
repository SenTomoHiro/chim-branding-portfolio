import type { MetadataRoute } from "next";
import { assetPath } from "@/lib/site-path";

export const dynamic = "force-static";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: assetPath("/admin") },
    sitemap: (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "") + "/sitemap.xml",
  };
}
