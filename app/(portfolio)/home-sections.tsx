import { createHash } from "node:crypto";
import { getCaseCover } from "@/lib/case-media";
import { assetPath } from "@/lib/site-path";
import type { TimelineYear } from "@/lib/timeline";
import type { PortfolioCase } from "@/lib/types";
import type { Plate } from "./corridor";
import { homeServices } from "./home-services";
import { SlotVideo } from "./slot-video";
import { videoFor } from "./video-slots";
import "./home-sections.css";

type Manifest = Record<string, Plate>;
type Statistic = { value: number; label: string; cases: PortfolioCase[] };

function count(cases: PortfolioCase[], label: string): Statistic {
  return { value: cases.length, label, cases };
}

function statistics(works: PortfolioCase[], years: TimelineYear[]) {
  const published = works.filter(item => item.published === true);
  const branding = published.filter(item => item.business === "branding");
  const photography = published.filter(item => item.business === "photography");
  const drinks = branding.filter(item => item.categories?.includes("drinks"));
  const food = branding.filter(item => item.categories?.includes("food"));
  const yearNumbers = years.map(row => row.year).filter(Number.isInteger);
  const firstYear = Math.min(...yearNumbers);
  const buildYear = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Shanghai" }).format(new Date()));
  const timelineIds = new Set(years.flatMap(row => row.groups.flatMap(group => group.cases.map(item => item.id))));
  const timelineCases = published.filter(item => timelineIds.has(item.id));
  const preferred = [
    count(branding, "个品牌案例"),
    { value: buildYear - firstYear + 1, label: `年 · ${firstYear} 至今`, cases: timelineCases },
    count(drinks, "个茶饮品牌案例"),
    count(food, "个餐饮品牌案例"),
  ];
  const withVideo = published.filter(item => item.media?.some(asset => asset.type === "video"));
  const fallback = [
    count(photography, "个摄影案例"),
    count(timelineCases, "个时间轴公开案例"),
    count(published, "个公开案例"),
    count(withVideo, "个含视频的公开案例"),
    {
      value: published.reduce((total, item) => total + (item.media?.filter(asset => asset.type === "image").length ?? 0), 0),
      label: "张公开案例图片",
      cases: published,
    },
  ].filter(stat => stat.value > 0);
  return preferred.flatMap(stat => {
    const result = stat.value > 0 ? stat : fallback.shift();
    return result ? [result] : [];
  });
}

function coverStrip(cases: PortfolioCase[], manifest: Manifest, slot: number) {
  return cases.flatMap(item => {
    const cover = item.media && getCaseCover(item);
    const plate = cover && manifest[cover.src.replace(/^\//, "")];
    const variant = plate?.variants.find(image => image.width <= 640);
    if (!variant) return [];
    // Hash the case and slot to keep each shuffled selection stable across builds.
    const order = createHash("sha256").update(`${slot}:${item.id}`).digest("hex");
    return [{ id: item.id, order, variant }];
  }).sort((a, b) => a.order.localeCompare(b.order)).slice(0, 8);
}

export function Numbers({ manifest, works, years }: { manifest: Manifest; works: PortfolioCase[]; years: TimelineYear[] }) {
  return <section className="sn-numbers" aria-labelledby="sn-numbers-title" lang="zh-CN">
    <h2 id="sn-numbers-title">数字</h2>
    {statistics(works, years).map(({ value, label, cases }, slot) => (
      <div className="sn-number" key={label}>
        <div className="sn-number__caption">
          <div className="sn-number__mask"><span className="sn-number__value">{value}</span></div>
          <span className="sn-number__label">{label}</span>
        </div>
        <div className="sn-number__strip" aria-hidden="true">
          {coverStrip(cases, manifest, slot).map(({ id, variant }) => <picture key={id}>
            <source type="image/avif" data-srcset={assetPath(variant.avif)} />
            <img data-src={assetPath(variant.webp)} loading="lazy" decoding="async" alt="" />
          </picture>)}
        </div>
      </div>
    ))}
  </section>;
}

export function Services({ manifest }: { manifest: Manifest }) {
  return <section className="sn-services" id="services" aria-label="设计服务" lang="zh-CN">
    {homeServices.map(({ number, title, description, image, href }) => {
      const plate = manifest[image];
      const thumb = plate?.variants.find(variant => variant.width >= 640) ?? plate?.variants.at(-1);
      const slot = videoFor(`home-service-${number}`);
      return <a className="sn-service" href={assetPath(href)} key={number}>
        <span className="sn-service__number" aria-hidden="true">{number}</span>
        <div className="sn-service__copy">
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {!slot.pending && "avif640" in slot.poster ? <div className="sn-service__photo sn-service__film" aria-hidden="true">
          <picture>
            <source type="image/avif" srcSet={assetPath(slot.poster.avif640)} />
            <img src={assetPath(slot.poster.webp640)} width="640" height="360" loading="lazy" decoding="async" alt="" />
          </picture>
          <SlotVideo slot={slot} serviceRow />
        </div> : thumb && <picture className="sn-service__photo">
          <source type="image/avif" srcSet={assetPath(thumb.avif)} />
          <img src={assetPath(thumb.webp)} width={plate.width} height={plate.height} loading="lazy" decoding="async" alt="" />
        </picture>}
        <span className="sn-service__view" aria-hidden="true">查看</span>
        <span className="sn-service__arrow" aria-hidden="true">↗</span>
      </a>;
    })}
  </section>;
}
