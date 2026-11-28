import type { Metadata } from "next";
import { assetPath } from "@/lib/site-path";
import images from "@/public/site-next/images/manifest.json";
import { Closing } from "./closing/closing";
import { Hero } from "./hero";
import catalog from "@/data/corridor.json";
import { Corridor, type Plate } from "./corridor";
import "./site-next.css";
import "./corridor.css";

export const metadata: Metadata = { title: "品牌设计作品选集" };

export default function SiteNextPage() {
  const photo = images["media/zhenxin-tea/body-06.jpg"];
  const manifest: Record<string, Plate> = images;
  const bays = catalog.bays.map(bay => ({
    ...bay, hero: manifest[bay.hero], thumbs: bay.thumbs.map(key => manifest[key]),
  }));
  return (
    <>
      <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
      <link rel="preload" as="font" type="font/woff2" crossOrigin="anonymous" href={assetPath("/fonts/site-next/title.woff2")} />
      <Hero variants={photo.variants}><Corridor bays={bays} /><Closing /></Hero>
    </>
  );
}
