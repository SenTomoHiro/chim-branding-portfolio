import type { Metadata } from "next";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import catalog from "@/data/corridor.json";
import thumbnails from "@/public/site-next/works/thumbs.json";
import images from "@/public/site-next/images/manifest.json";
import type { Plate } from "../corridor";
import { getCaseCover } from "@/lib/case-media";
import { works } from "../catalog";
import { WorkIndex } from "./work-index";
import "./works.css";

export const metadata: Metadata = {
  title: "作品索引",
  alternates: { canonical: canonicalUrl("/works/") },
  openGraph: { title: "CHIM 晴和｜作品索引", url: canonicalUrl("/works/"), type: "website" },
};

export default function WorksPage() {
  const years = Object.fromEntries(catalog.years.flatMap(row => row.groups.flatMap(group => group.cases.map(item => [item.id, row.year]))));
  const ordered = works.map(item => {
    const cover = getCaseCover(item);
    const plate = cover && (images as Record<string, Plate>)[cover.src.slice(1)];
    return { fallback: plate?.variants.at(-1)?.webp, id: item.id, brandName: item.brandName, projectName: item.projectName,
      categories: item.categories, business: item.business,
      cover: cover && { src: cover.src, width: cover.width, height: cover.height } };
  });
  return <>
    <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
    <link rel="stylesheet" href={assetPath("/fonts/site-next/works.css")} precedence="site-next-fonts" />
    <WorkIndex ordered={ordered} thumbnails={thumbnails} years={years} />
  </>;
}
