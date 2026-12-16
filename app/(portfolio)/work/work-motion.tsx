"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

export function WorkGallery({ children }: { children: ReactNode }) {
  const gallery = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement | null>(null);
  const [preview, setPreview] = useState<{ src: string; alt: string }>();

  useEffect(() => {
    if (preview) menu.current?.showModal();
  }, [preview]);

  useEffect(() => {
    if (!gallery.current || !("IntersectionObserver" in window)) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("ed-case-revealed");
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -3% 0px" });
    gallery.current.querySelectorAll("[data-case-reveal]").forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  function enlarge(event: MouseEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-enlarge]");
    if (!link || !menu.current?.showModal) return;
    event.preventDefault();
    trigger.current = link;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPreview({ src: (!reduced && link.dataset.animated) || link.href, alt: link.dataset.enlarge || "" });
  }

  return <div ref={gallery} onClick={enlarge} className="ed-gallery">
    {children}
    <dialog className="ed-zoom" ref={menu} aria-label="图片查看器" onClose={() => {
      setPreview(undefined);
      trigger.current?.focus({ preventScroll: true });
    }}>
      <button type="button" autoFocus onClick={() => menu.current?.close()}>关闭 <span aria-hidden="true">×</span></button>
      {preview && <img src={preview.src} alt={preview.alt} />}
    </dialog>
  </div>;
}

export function WorksBack({ href }: { href: string }) {
  const [fromWorks, setFromWorks] = useState(false);

  useEffect(() => {
    setFromWorks(new URLSearchParams(location.search).get("from") === "works");
  }, []);

  return <a href={fromWorks ? `${href}?return=1` : href} className="ed-work-back ed-link">← 作品索引</a>;
}
