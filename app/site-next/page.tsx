import type { Metadata } from "next";
import { assetPath } from "@/lib/site-path";
import images from "@/public/site-next/images/manifest.json";
import { ContactEnding } from "./closing/closing";
import { craftTitle, craftDescription } from "./craft/copy";
import { Hero } from "./hero";
import { works } from "./catalog";
import catalog from "@/data/corridor.json";
import { SiteTimeline } from "./site-timeline";
import { Numbers, Services } from "./home-sections";


export const metadata: Metadata = { title: "品牌设计作品选集" };

export default function SiteNextPage() {
  const photo = images["media/zhenxin-tea/body-06.jpg"];
  return (
    <>
      <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
      <link rel="preload" as="font" type="font/woff2" crossOrigin="anonymous" href={assetPath("/fonts/site-next/title.woff2")} />
      <Hero variants={photo.variants}>
        <Numbers manifest={images} works={works} years={catalog.years} />
        <Services manifest={images} />
        <SiteTimeline view="home" />
        <section className="sn-craft-entry" aria-labelledby="craft-entry-title" lang="zh-CN">
          <div>
            <h2 id="craft-entry-title">{craftTitle}</h2>
            <p>{craftDescription}</p>
            <a href={assetPath("/site-next/about/#craft")}>看完整工艺 <span aria-hidden="true">→</span></a>
          </div>
        </section>
        <ContactEnding />
      </Hero>
    </>
  );
}
