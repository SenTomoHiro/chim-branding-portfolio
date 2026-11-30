"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/site-path";
import { chinese, english } from "./content";
import { prepareHero } from "./motion";
import { cacheFirstScreen } from "./offline";
import { heroWords } from "./title-motion";

type Variant = { width: number; avif: string; webp: string };
const destinations = ["/works/", "/legacy/food/", "/legacy/drinks/", "/legacy/photo/"];

export function Hero({ variants, children }: { variants: Variant[]; children: React.ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [isEnglish, setEnglish] = useState(false);
  const [playing, setPlaying] = useState(false);
  const copy = isEnglish ? english : chinese;
  const poster = assetPath(variants[0].webp);
  const srcset = (format: "avif" | "webp") => variants.map(v => assetPath(v[format]) + " " + v.width + "w").join(", ");

  useLayoutEffect(() => prepareHero(root.current!), []);
  useEffect(() => cacheFirstScreen(root.current!), []);

  async function toggleFilm() {
    const film = video.current!;
    if (!film.paused) { film.pause(); return; }
    try { await film.play(); } catch { setPlaying(false); }
  }

  return (
    <main className="site-next" id="top" lang={isEnglish ? "en" : "zh-CN"} ref={root}>
      <section className="sn-hero" id="works" aria-labelledby="sn-title">
        <div className="sn-rule" aria-hidden="true" />
        <h1 className="sn-title" id="sn-title" aria-label={`${copy.title[0]} ${heroWords[0]}`}>
          <span className="sn-title-first" aria-hidden="true" key={copy.title[0]}>
            {Array.from(copy.title[0], (letter, i) => <span className="sn-title-letter" key={i}>{letter}</span>)}
          </span>
          <span className="sn-title-second" lang="zh-CN" aria-hidden="true">
            <span className="sn-title-word">{heroWords[0]}</span><span className="sn-title-cursor">_</span>
          </span>
        </h1>
        <nav className="sn-nav" aria-label={isEnglish ? "Navigation" : "导航"}>
          {copy.nav.map((label, i) => <a key={destinations[i]} href={assetPath(destinations[i])}>{label}</a>)}
          <button type="button" className="sn-language" onClick={() => setEnglish(!isEnglish)}
            aria-label={isEnglish ? "切换为中文" : "Switch to English"}>{isEnglish ? "ZH" : "EN"}</button>
        </nav>
        <div className="sn-card" data-playing={playing}>
          <video ref={video} poster={poster} src={assetPath("/site-next/menu-study.mp4")}
            playsInline muted preload="none" onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
          <picture>
            <source type="image/avif" srcSet={srcset("avif")} sizes="100vw" />
            <source type="image/webp" srcSet={srcset("webp")} sizes="100vw" />
            {/* Native responsive selection also works in the static Pages export. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={poster} width="2800" height="2100" fetchPriority="high"
              alt={isEnglish ? "A framed tea menu resting on a cane chair in sunlight" : "一张木椅托着真心茶事的菜单，墙上落着树影"} />
          </picture>
          <button className="sn-play" type="button" onClick={toggleFilm} aria-pressed={playing}
            aria-label={isEnglish ? (playing ? "Pause film" : "Play film") : (playing ? "暂停短片" : "播放短片")}>
            <i aria-hidden="true" />
          </button>
        </div>
        <div className="sn-note">
          <p>{copy.intro}</p>
          <span className="sn-scroll" lang="en">Scroll<i aria-hidden="true" /></span>
        </div>
      </section>
      <div className="sn-loader" hidden aria-label="加载首屏" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
        <div className="sn-meter" /><span className="sn-count">00</span>
      </div>
      {children}
    </main>
  );
}
