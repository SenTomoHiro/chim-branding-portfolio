import type { Metadata } from "next";
import { assetPath } from "@/lib/site-path";
import images from "@/public/site-next/images/manifest.json";
import { ContactEnding } from "./closing/closing";
import { Craft } from "./craft/craft";
import { Hero } from "./hero";
import { chronological } from "@/lib/timeline";
import { works } from "./catalog";
import catalog from "@/data/corridor.json";
import { Corridor, type Plate } from "./corridor";
import { Numbers, Services } from "./home-sections";
import "./site-next.css";
import "./corridor.css";

export const metadata: Metadata = { title: "品牌设计作品选集" };

export default function SiteNextPage() {
  const photo = images["media/zhenxin-tea/body-06.jpg"];
  const manifest: Record<string, Plate> = images;
  const covers = new Map(works.map(item => [item.id, item.media.filter(asset => asset.type === "image").map(asset => asset.src.replace(/^\//, ""))]));
  const bays = chronological(catalog).filter(row => row.year >= catalog.startYear).flatMap(({ year, groups }) =>
    groups.flatMap(group => {
      const members = group.cases.flatMap(item => {
        const media = covers.get(item.id);
        if (!media) return [];
        const key = [item.hero, ...media].find(key => manifest[key]?.variants.length);
        return key ? [{ item, plate: manifest[key] }] : [];
      });
      const first = members[0];
      if (!first) return [];
      const cluster = members.length > 1;
      return [{ id: first.item.id, year, brandCn: group.brandCn, brandEn: group.brandEn,
        layout: cluster ? "cluster" : first.item.layout || "plate", hero: first.plate,
        thumbs: cluster ? members.slice(1).map(member => member.plate) : first.item.thumbs.map(key => manifest[key]).filter(Boolean),
        memberIds: members.map(member => member.item.id),
      }];
    }));
  return (
    <>
      <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
      <link rel="preload" as="font" type="font/woff2" crossOrigin="anonymous" href={assetPath("/fonts/site-next/title.woff2")} />
      <Hero variants={photo.variants}>
        <Numbers manifest={manifest} works={works} years={catalog.years} />
        <Services manifest={manifest} />
        <Corridor bays={bays} />
        <Craft manifest={manifest} />
        <ContactEnding />
      </Hero>
    </>
  );
}
