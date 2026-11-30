"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { workPath } from "./work/paths";
import { assetPath } from "@/lib/site-path";

export type Plate = {
  width: number; height: number;
  variants: { width: number; avif: string; webp: string }[];
};
export type Bay = {
  id: string; year: number; brandCn: string; brandEn: string; layout: string; hero: Plate; thumbs: Plate[]; memberIds: string[];
};

function Print({ plate, main, size, fallback }: { plate: Plate; main: boolean; size: string; fallback?: boolean }) {
  const set = (format: "avif" | "webp") => plate.variants.map(v => assetPath(v[format]) + " " + v.width + "w").join(", ");
  return <picture>
    <source type="image/avif" srcSet={set("avif")} sizes={size} />
    <source type="image/webp" srcSet={set("webp")} sizes={size} />
    <img src={assetPath(plate.variants[0].webp)} width={plate.width} height={plate.height}
      alt="" loading={main && !fallback ? "eager" : "lazy"} decoding="async" />
  </picture>;
}

const GalleryBay = memo(function GalleryBay({ bay, mounted, lazy }: { bay: Bay; mounted: boolean; lazy: boolean }) {
  return <article className={"bay bay--" + bay.layout} data-year={bay.year}
    data-members={bay.memberIds.join(" ")} data-width={bay.hero.width} data-id={bay.id} style={{ "--limit": bay.hero.width / 2 + "px" } as CSSProperties}>
    <a className="bay__link" href={assetPath(workPath(bay.id))}>
      <div className="bay__inner">
        <div className={"bay__art" + (bay.layout === "cluster" && bay.thumbs.length > 3 ? " bay__art--many" : "")}>
          {[bay.hero, ...bay.thumbs].map((plate, k) => {
            const size = k || bay.layout === "type" ? "(max-width: 1023px) 36vw, 22vw"
              : bay.layout === "plate" ? "(max-width: 1023px) 76vw, 32vw"
              : "(max-width: 1023px) 64vw, 37vw";
            // Reserve 3% of the source pixel budget for hover magnification.
            const style = { "--print-max": plate.width / 2 / 1.03 + "px", "--ratio": plate.width / plate.height } as CSSProperties;
            return <div key={k} className={"bay__layer print-" + k} style={style}>
              <div className="bay__print">
                {mounted && <Print plate={plate} main={k === 0 && !lazy} size={size} />}
                <noscript><Print plate={plate} main={false} size={size} fallback /></noscript>
              </div>
            </div>;
          })}
          {bay.layout === "type" && <div className="bay__lettering" aria-hidden="true">{bay.brandCn}</div>}
        </div>
        <div className="bay__caption">
          <div><h3>{bay.brandCn}</h3><span lang="en">{bay.brandEn}</span></div>
          <time>{bay.year}</time>
        </div>
      </div>
    </a>
  </article>;
});

export function Corridor({ bays }: { bays: Bay[] }) {
  const section = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const root = section.current!;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const applyPreference = () => setReduced(preference.matches);
    applyPreference();
    preference.addEventListener("change", applyPreference);
    let visible = false;
    const near = new Set<Element>();
    const elements = Array.from(root.querySelectorAll<HTMLElement>(".bay"));
    const update = () => {
      const i = Number(root.dataset.active || 0);
      setCurrent(visible && near.has(elements[i]) ? i : null);
    };
    const approach = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
    approach.observe(root);
    const corridor = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting) near.add(e.target);
        else near.delete(e.target);
      }
      update();
    }, { root: root.querySelector(".corridor__window"), rootMargin: "0px 100%" });
    elements.forEach(el => corridor.observe(el));
    root.addEventListener("corridor:active", update);
    return () => {
      root.removeEventListener("corridor:active", update);
      preference.removeEventListener("change", applyPreference);
      approach.disconnect();
      corridor.disconnect();
    };
  }, []);

  return <>
    <section className="corridor" ref={section} aria-labelledby="corridor-title" id="corridor" lang="zh-CN">
      <header className="corridor__heading">
        <h2 id="corridor-title">历年作品</h2>
        <div className="corridor__year" aria-label="当前年份">
          <span className="year-old" aria-hidden="true" /><span className="year-now">{bays[0]?.year}</span>
        </div>
      </header>
      <div className="corridor__window" data-lenis-prevent-touch="">
        <div className="corridor__track">
          {bays.map((bay, i) => <GalleryBay key={bay.id} bay={bay} lazy={reduced}
            mounted={reduced || (current !== null && Math.abs(i - current) <= 1)} />)}
        </div>
      </div>
      <noscript><style>{`
        .site-next .corridor { height:auto; overflow:visible }
        .site-next .corridor__track { display:grid; width:100%; padding:24px 7vw; gap:50px }
        .site-next .corridor__window { overflow:visible; height:auto }
        .site-next .bay { width:min(86vw,var(--limit)); margin:auto }
        .site-next .corridor__year { display:none }
        .site-next .bay time { visibility:visible }
      `}</style></noscript>
    </section>
  </>;
}
