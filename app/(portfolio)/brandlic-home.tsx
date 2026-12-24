"use client";

import { ChimWordmark } from "@/components/chim-wordmark";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { assetPath } from "@/lib/site-path";
import { SlotVideo } from "./slot-video";
import type { Filter } from "./works/filters";
import type { VideoSlot } from "./video-slots";

const audiences = ["茶饮品牌", "餐饮品牌", "咖啡品牌", "烘焙品牌"];

function clampProgress(value: number) {
  return Math.min(1, Math.max(0, value));
}

const filmPath = "/films/chim-202612";

export function HomeFilm({ name }: { name: "showreel" | Filter }) {
  const hero = name === "showreel";
  const version = name === "all" || name === "drinks" ? "r286" : "r283";
  const poster = assetPath(`${filmPath}/${name}.webp?v=${version}`);
  const slot = useMemo<VideoSlot>(() => ({
    slot: name,
    mp4: `${filmPath}/${name}.mp4?v=${version}`, webm: null,
    mobileMp4: hero ? `${filmPath}/compact.mp4?v=r283` : `${filmPath}/${name}.mp4?v=${version}`, mobileWebm: null,
    poster: { background: "#eeeae4" },
    loop: true, holdLastFrame: false, fallbackOnly: false, pending: false,
  }), [hero, name]);
  return <>
    <picture>
      {hero && <source media="(max-width: 767px)" srcSet={assetPath(`${filmPath}/compact.webp?v=r283`)} />}
      <img src={poster} alt="" width={hero ? 1728 : 1088} height={hero ? 936 : 464}
        loading={hero ? "eager" : "lazy"} fetchPriority={hero ? "high" : "auto"} decoding="async" />
    </picture>
    <SlotVideo slot={slot} language={hero ? "zh" : undefined} serviceRow={!hero} />
  </>;
}

export function ScrollHero({ title, film, description, about = false }: {
  title: ReactNode; film: ReactNode; description: string; about?: boolean;
}) {
  const hero = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const region = hero.current;
    const canvas = stage.current;
    if (!region || !canvas) return;

    const desktop = matchMedia("(min-width: 1024px)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let lastPaint = 0;
    let progress = 0;
    let targetProgress = 0;

    function paint(timestamp: number) {
      const elapsed = lastPaint ? timestamp - lastPaint : 16.7;
      lastPaint = timestamp;
      const remaining = targetProgress - progress;
      progress = Math.abs(remaining) <= 0.001 || !desktop.matches
        ? targetProgress : progress + remaining * (1 - Math.exp(-elapsed / 106));
      // A stationary closed window, then a gradual opening before it fills the viewport.
      const opening = desktop.matches ? progress * progress * (2 - progress) : progress;
      canvas!.style.setProperty("--bl-film-progress", opening.toFixed(4));
      frame = progress === targetProgress ? 0 : requestAnimationFrame(paint);
      if (!frame) lastPaint = 0;
    }

    function measure() {
      const top = region!.getBoundingClientRect().top;
      const viewport = canvas!.offsetHeight;
      const scroll = Math.max(0, -top);
      const next = reduced.matches ? 0 : clampProgress(scroll / (viewport * (desktop.matches ? 1 : 0.3)));
      const phase = desktop.matches && !reduced.matches
        ? (next < 0.07 ? "dock" : next < 0.995 ? "expanding" : "released")
        : (scroll < 24 ? "dock" : "released");
      if (region!.dataset.homePhase !== phase) region!.dataset.homePhase = phase;
      if (targetProgress === next) return;
      targetProgress = next;
      if (!frame) frame = requestAnimationFrame(paint);
    }

    function changePreference() {
      cancelAnimationFrame(frame);
      frame = 0;
      progress = 0;
      targetProgress = 0;
      lastPaint = 0;
      canvas!.style.removeProperty("--bl-film-progress");
      measure();
    }
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure, { passive: true });
    desktop.addEventListener("change", changePreference);
    reduced.addEventListener("change", changePreference);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      desktop.removeEventListener("change", changePreference);
      reduced.removeEventListener("change", changePreference);
    };
  }, []);

  return <section className={about ? "bl-hero bl-about-hero" : "bl-hero"} ref={hero} data-home-hero data-home-phase="dock" aria-labelledby="bl-home-title">
    <div className="bl-hero-stage" ref={stage}>
      <div className="bl-hero-axis" aria-hidden="true" />
      {title}
      <div className="bl-hero-film">{film}</div>
      <a className="bl-home-mark" href={assetPath("/")} aria-label="CHIM 晴和首页"><ChimWordmark /></a>
      <div className="bl-hero-lead">
        <p>{description}</p>
        <a className="bl-hero-scroll" href={about ? "#studio-history" : "#studio-facts"}>
          <span aria-hidden="true" /> 向下滚动
        </a>
      </div>
    </div>
    <p className="bl-home-mobile-lead">{description}</p>
  </section>;
}

export function BrandlicHomeHero({ description }: { description: string }) {
  const [audience, setAudience] = useState(0);
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let timer = 0;
    function sync() {
      window.clearInterval(timer);
      if (!reduced.matches && !document.hidden) {
        timer = window.setInterval(() => setAudience(index => (index + 1) % audiences.length), 3050);
      }
    }
    sync();
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return <ScrollHero description={description} film={<HomeFilm name="showreel" />} title={
      <h1 id="bl-home-title" aria-label="为茶饮与餐饮做品牌设计" className="bl-hero-title">
        <span className="bl-hero-reveal" aria-hidden="true"><span>我们设计</span></span>
        <span className="bl-hero-rotator" aria-hidden="true">
          <i />
          <span className="bl-hero-reveal"><span key={audience}>{audiences[audience]}</span></span>
        </span>
      </h1>
  } />;
}
