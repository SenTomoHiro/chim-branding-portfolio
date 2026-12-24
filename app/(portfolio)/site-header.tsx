"use client";

import { ChimWordmark } from "@/components/chim-wordmark";
import { useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/site-path";
import { navigation } from "./navigation";

export function SiteHeader() {
  const segment = useSelectedLayoutSegment();
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const home = segment === null;

  useEffect(() => {
    setReady(true);
    const desktop = matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (desktop.matches) menu.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    const element = header.current;
    if (!element) return;
    let previousY = Math.max(0, window.scrollY);
    let frame = 0;
    element.dataset.direction = "up";

    const update = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      const caseHero = element.parentElement?.querySelector<HTMLElement>("[data-case-hero]");
      const heroBottom = caseHero ? caseHero.offsetHeight - 40 : 40;
      element.dataset.surface = y > heroBottom ? "paper" : "top";
      if (y < 80 || ((home || segment === "about") && y < window.innerHeight * 1.2)) {
        element.dataset.direction = "up";
        previousY = y;
      } else if (Math.abs(y - previousY) >= 5) {
        element.dataset.direction = y > previousY ? "down" : "up";
        previousY = y;
      }
    };

    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const observer = new ResizeObserver(schedule);
    if (element.parentElement) observer.observe(element.parentElement);
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [home, segment]);

  const links = navigation.map(([label, path]) =>
    <a key={path} href={assetPath(path)} onClick={() => menu.current?.close()}
      aria-current={path.split("/")[1] === segment || (segment === "work" && path === "/works/") ? "page" : undefined}>
      {label}
    </a>);

  return <header ref={header} className="ed-header bl-header" data-ready={ready} data-menu-open={open}>
    <div className="bl-header-bar">
      <a className="ed-brand bl-header-mark" href={assetPath("/")} aria-current={home ? "page" : undefined} aria-label="CHIM 晴和首页"><ChimWordmark /></a>
      <nav className="ed-nav bl-header-nav" aria-label="主导航">
        {links}
        <a className="bl-header-contact" href={assetPath("/contact/#wechat")}>加微信</a>
      </nav>
      <button className="ed-menu-toggle bl-menu-toggle" type="button" ref={toggle} aria-haspopup="dialog"
        aria-controls="ed-menu" aria-expanded={open} onClick={() => { menu.current?.showModal(); setOpen(true); }}>
        菜单 <span className="bl-menu-icon" aria-hidden="true" />
      </button>
    </div>
    <dialog className="ed-menu bl-menu" id="ed-menu" aria-label="网站菜单" ref={menu}
      onClose={() => { setOpen(false); toggle.current?.focus(); }}>
      <div className="bl-menu-top">
        <a href={assetPath("/")} className="ed-brand" onClick={() => menu.current?.close()} aria-label="CHIM 晴和首页"><ChimWordmark /></a>
        <button type="button" autoFocus onClick={() => menu.current?.close()}>关闭 <span aria-hidden="true">×</span></button>
      </div>
      <nav aria-label="移动端主导航">{links}</nav>
      <a className="bl-menu-contact" href={assetPath("/contact/#wechat")} onClick={() => menu.current?.close()}>加微信 ↗</a>
    </dialog>
  </header>;
}
