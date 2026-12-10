"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/site-path";
import { navigation } from "./navigation";

export function SiteHeader() {
  const segment = useSelectedLayoutSegment();
  const menu = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    const desktop = matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (desktop.matches) menu.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const links = navigation.map(([label, path]) =>
    <a key={path} href={assetPath(path)}
      onClick={() => menu.current?.close()}
      aria-current={path === `/${segment}/` || (segment === "work" && path === "/works/") ? "page" : undefined}>
      {label}
    </a>);

  return <header className="ed-header" data-ready={ready}>
    <div className="ed-wrap ed-header-bar">
      <a className="ed-brand" href={assetPath("/")} aria-current={segment === null ? "page" : undefined}>CHIM 晴和</a>
      <nav className="ed-nav" aria-label="主导航">{links}</nav>
      <button className="ed-menu-toggle" type="button" ref={toggle} aria-haspopup="dialog" aria-controls="ed-menu"
        aria-expanded={open} onClick={() => { menu.current?.showModal(); setOpen(true); }}>菜单 <span aria-hidden="true">☰</span></button>
    </div>
    <dialog className="ed-menu" id="ed-menu" aria-label="网站菜单" ref={menu}
      onClose={() => { setOpen(false); toggle.current?.focus(); }}>
      <button type="button" autoFocus onClick={() => menu.current?.close()}>关闭 <span aria-hidden="true">×</span></button>
      <nav aria-label="移动端主导航">{links}</nav>
    </dialog>
  </header>;
}
