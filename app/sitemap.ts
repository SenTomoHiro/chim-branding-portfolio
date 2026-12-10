import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/site-path";
import { CATEGORY_ROUTES } from "@/lib/taxonomy";
import { works } from "./(portfolio)/catalog";
import { workCanonical } from "./(portfolio)/work/paths";

export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...["/", "/about/", "/works/", "/services/", "/contact/"].map(route => ({ url: canonicalUrl(route), changeFrequency: "weekly" as const })),
    ...["", "photo/", ...CATEGORY_ROUTES.map(category => category + "/")]
      .map(route => ({ url: canonicalUrl("/legacy/" + route), changeFrequency: "weekly" as const })),
    ...works.filter(item => item.published === true).map(item => ({ url: workCanonical(item.id) })),
  ];
}
