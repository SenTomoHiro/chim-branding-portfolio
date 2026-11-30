"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useRef, type MouseEvent } from "react";
import { assetPath } from "@/lib/site-path";
import { craftTitle } from "./craft/copy";
import { scrollToHomeAnchor } from "./home-anchor";

const home = assetPath("/site-next/");
const sections = [
  ["作品", "works"], ["服务", "services"], ["历年", "corridor"], ["关于", "about"], [craftTitle, "craft"], ["联系", "contact"],
];

export function SiteHeader() {
  const segment = useSelectedLayoutSegment();
  const onHome = segment === null;
  const onAbout = segment === "about";
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const bar = header.current!;
    const root = (onHome || onAbout) ? document.querySelector<HTMLElement>(".site-next") : null;
    const dialog = menu.current!;
    const desktop = matchMedia("(min-width: 768px)");
    const control = new AbortController();
    const { signal } = control;
    let lastY = Math.max(0, window.scrollY);
    let scrollingDown = false;

    function update() {
      const y = Math.max(0, window.scrollY);
      if (Math.abs(y - lastY) >= 4 || y === 0) {
        scrollingDown = y > lastY;
        lastY = y;
      }
      const hero = root?.dataset.heroHeader;
      const pinned = root?.dataset.craftHeader === "pinned";
      const expanding = hero === "expanding";
      if (dialog.open && (pinned || expanding)) dialog.close();
      bar.dataset.hidden = String(pinned || expanding || (!dialog.open && hero !== "top" && y > 8 && scrollingDown));
    }

    window.addEventListener("scroll", update, { passive: true, signal });
    window.addEventListener("pageshow", update, { signal });
    root?.addEventListener("site-next:header", update, { signal });
    desktop.addEventListener("change", event => {
      if (event.matches) dialog.close();
    }, { signal });
    dialog.addEventListener("close", () => {
      toggle.current?.setAttribute("aria-expanded", "false");
      update();
    }, { signal });
    update();
    return () => {
      control.abort();
      dialog.close();
      toggle.current?.setAttribute("aria-expanded", "false");
    };
  }, [onHome, onAbout, segment]);

  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    menu.current?.close();
    if ((!onHome && !onAbout) || !event.currentTarget.hash ||
      event.currentTarget.pathname !== location.pathname) return;
    const hash = event.currentTarget.hash;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    if (scrollToHomeAnchor(hash, behavior)) {
      event.preventDefault();
      if (location.hash !== hash) history.pushState(null, "", hash);
    }
  }

  const link = (id: string) => {
    if (id === "about") return assetPath("/site-next/about/");
    if (id === "craft") return onAbout ? "#craft" : assetPath("/site-next/about/#craft");
    const local = onHome || (onAbout && (id === "contact" || id === "wechat"));
    return `${local ? "" : home}#${id}`;
  };
  const links = sections.map(([label, id]) => <a key={id} href={link(id)} aria-current={id === "about" && onAbout ? "page" : undefined} onClick={follow}>{label}</a>);

  return <header className="sn-site-header" lang="zh-CN" ref={header}>
    <div className="sn-site-bar">
      <a className="sn-site-brand" href={onHome ? "#top" : home} onClick={follow}>CHIM 晴和</a>
      <nav className="sn-site-links" aria-label="主导航">{links}</nav>
      <a className="sn-site-wechat" href={link("wechat")} onClick={follow}>加微信</a>
      <button className="sn-site-menu-toggle" ref={toggle} type="button" aria-haspopup="dialog"
        aria-controls="sn-site-menu" aria-expanded="false" onClick={() => {
          menu.current?.showModal();
          toggle.current?.setAttribute("aria-expanded", "true");
        }}>菜单</button>
    </div>
    <dialog className="sn-site-menu" id="sn-site-menu" aria-label="网站菜单" ref={menu} data-lenis-prevent="">
      <button type="button" onClick={() => menu.current?.close()}>关闭</button>
      <nav aria-label="移动端主导航">{links}</nav>
    </dialog>
    <noscript><style>{`
      @media (max-width: 767px) {
        .sn-site-header .sn-site-menu-toggle { display: none; }
        .sn-site-header .sn-site-links { display: flex; order: 1; flex-basis: 100%; flex-wrap: wrap; gap: 0 8px; justify-content: space-between; }
        .sn-site-header .sn-site-bar { flex-wrap: wrap; row-gap: 0; }
        .site-next .sn-nav, .site-next .sn-title, .site-next .sn-work-back { margin-top: 44px; }
      }
    `}</style></noscript>
  </header>;
}
