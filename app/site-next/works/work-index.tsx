"use client";

import { useEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/site-path";
import type { CaseMedia } from "@/lib/types";
import { businessLabel, categoryLabel } from "@/lib/taxonomy";
import type { CaseCategory, PortfolioCase } from "@/lib/types";
import { startSiteScroll } from "../scroll";
import { useLens } from "./use-lens";

export type WorkSummary = Pick<PortfolioCase, "id" | "brandName" | "projectName" | "categories" | "business"> & {fallback?: string; cover?: Pick<CaseMedia, "src" | "width" | "height">};
type Thumbnail = {
  cover: string; source: string; width: number; cropWidth: number; height: number; portrait?: boolean;
  variants: { width: number; avif: string; webp: string }[];
};
const filters = [["all","全部"],["drinks","茶饮"],["food","餐饮"],["other","其他"]] as const;
const batch = 24;
const file = (name: string) => assetPath("/site-next/works/" + name);

// Preserve official names with no Chinese equivalent and meaningful co-brand names.
function shortTitle(name: string) {
  return name.match(/^([\p{Script=Han}·²]+)\s+[A-Za-z]/u)?.[1] ?? name;
}

function WorkCard({ item, thumbnail, year }: { item: WorkSummary; thumbnail?: Thumbnail; year?: number }) {
  const cover = item.cover;
  const thumb = thumbnail?.cover === cover?.src ? thumbnail : undefined;
  const [measured, setMeasured] = useState(0);
  const width = thumb?.cropWidth ?? cover?.width ?? measured;
  const height = cover?.height;
  const small = item.id === "L013" || item.id === "L014";
  const label = shortTitle(item.brandName);
  const category = (c: CaseCategory) => c === "drinks" ? "茶饮" : categoryLabel(c);
  const sizes = "(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 89vw";
  return <article className={small ? "work-card work-card--small" : "work-card"} data-id={item.id}>
    <a href={assetPath("/site-next/work/?id=" + encodeURIComponent(item.id))}>
      <div className="work-photo" style={{ maxWidth: width ? width / 2 / (small ? 1 : 1.03) : 1,
        aspectRatio: thumb?.portrait ? thumb.width + " / " + thumb.height : thumb ? "3 / 2" : height && width ? width + " / " + height : "auto" }}>
        <picture>
          {thumb && (["avif","webp"] as const).map(format => <source key={format} type={"image/" + format}
            sizes={sizes} srcSet={thumb.variants.map(v => file(v[format]) + " " + v.width + "w").join(", ")} />)}
          {cover && <img alt="" loading="lazy" decoding="async" crossOrigin="anonymous"
            src={thumb ? file(thumb.variants[0].webp) : assetPath(item.fallback || cover.src)}
            onLoad={e => { if (!thumb && !cover.width) setMeasured(e.currentTarget.naturalWidth); }} />}
        </picture>
      </div>
      <div className="work-caption"><h2>{label}</h2>
        <span className="work-meta">{year && <time>{year}</time>}{item.categories.map(category).join(" / ") || businessLabel(item.business)}</span>
      </div>
      {item.projectName && <p className="work-project">{item.projectName}</p>}
    </a>
  </article>;
}

export function WorkIndex({thumbnails, years, ordered}: {ordered: WorkSummary[]; thumbnails: Record<string, Thumbnail>; years: Record<string,number>}) {
  const [filter,setFilter] = useState<(typeof filters)[number][0]>("all");
  const [limit,setLimit] = useState(batch);
  const grid = useRef<HTMLDivElement>(null);
  const perf = useRef<HTMLOutputElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  useLens(grid,perf);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: no-preference)");
    let scroll: ReturnType<typeof startSiteScroll> | undefined;
    const update = () => { scroll?.stop(); scroll = mq.matches ? startSiteScroll() : undefined; };
    update(); mq.addEventListener("change",update);
    return () => { mq.removeEventListener("change",update); scroll?.stop(); };
  }, []);
  const selected = ordered.filter(item => filter === "all" || item.categories.includes(filter));
  const hasMore = selected.length > limit;
  useEffect(() => {
    const button = more.current;
    if (!button || !hasMore) return;
    const mq = matchMedia("(max-width: 639.98px)");
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && mq.matches) setLimit(n => n + batch);
    });
    const update = () => { observer.disconnect(); if (mq.matches) observer.observe(button); };
    update(); mq.addEventListener("change",update);
    return () => { observer.disconnect(); mq.removeEventListener("change",update); };
  }, [hasMore,filter,limit]);
  return <main className="site-next works" lang="zh-CN">
    <header className="works-head">
      <a className="works-back" href={assetPath("/site-next/")}>← 作品选集</a>
      <h1>作品索引</h1><p>按品类浏览品牌设计与商业摄影。</p>
      <div className="works-toolbar"><nav aria-label="按品类筛选">{filters.map(([key,name]) =>
        <button type="button" key={key} aria-pressed={filter===key} onClick={() => {setFilter(key);setLimit(batch);}}>{name}</button>)}</nav>
        <span aria-live="polite"><b>{selected.length}</b> 件作品</span>
      </div>
    </header>
    <div className="works-grid" ref={grid}>{selected.slice(0,limit).map(item => <WorkCard key={item.id}
      item={item} thumbnail={thumbnails[item.id]} year={years[item.id]} />)}</div>
    {hasMore && <button className="works-more" ref={more} type="button" onClick={() => setLimit(n => n + batch)}>加载更多 <span aria-hidden="true">↓</span></button>}
    <output hidden className="works-perf" ref={perf} aria-live="off" />
  </main>;
}
