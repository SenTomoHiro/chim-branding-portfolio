"use client";

import { useEffect, useRef } from "react";
import { assetPath } from "@/lib/site-path";
import type { QRModules } from "./qr-reader.worker";

function rgb(hex: string) {
  const value = parseInt(hex.trim().slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

export function ContactCode() {
  const figure = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const box = figure.current!, img = image.current!, canvas = overlay.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || !window.IntersectionObserver || !window.Worker || !window.createImageBitmap) return;
    let frame = 0;
    let worker: Worker | undefined;
    let matrix: QRModules | null = null;
    let triggered = false, finished = false;
    const prepare = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { prepare.disconnect(); void read(); }
    }, { rootMargin: "100% 0px" });
    const enter = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < .5) return;
      triggered = true;
      enter.disconnect();
      play();
    }, { threshold: .5 });

    function stop() {
      finished = true;
      worker?.terminate();
      prepare.disconnect();
      enter.disconnect();
      cancelAnimationFrame(frame);
      canvas.style.opacity = "0";
    }
    async function read() {
      try {
        await img.decode();
        if (finished) return;
        worker = new Worker(new URL("./qr-reader.worker.ts", import.meta.url));
        worker.onerror = stop;
        worker.onmessage = ({ data }: MessageEvent<QRModules | null>) => {
          worker?.terminate();
          matrix = data;
          if (matrix) play();
          else stop();
        };
        const bitmap = await createImageBitmap(img);
        if (finished) { bitmap.close(); return; }
        worker.postMessage(bitmap, [bitmap]);
      } catch { stop(); }
    }
    function play() {
      if (finished || !triggered || !matrix || frame) return;
      const ctx = canvas.getContext("2d");
      if (!ctx || reduced.matches) { stop(); return; }
      const rect = img.getBoundingClientRect();
      const width = rect.width;
      const dpr = Math.min(devicePixelRatio, 2);
      canvas.width = canvas.height = Math.round(width * dpr);
      ctx.scale(canvas.width / width, canvas.height / width);
      const css = getComputedStyle(box);
      const paper = css.getPropertyValue("--paper").trim();
      const ink = rgb(css.getPropertyValue("--ink")), amber = rgb(css.getPropertyValue("--amber"));
      const palette = Array.from({ length: 32 }, (_, i) =>
        "rgb(" + ink.map((v, k) => Math.round(v + (amber[k] - v) * i / 31)).join(",") + ")");
      const side = matrix.side * width;
      const parts = matrix.modules.map(({ x, y, finder }) => ({
        x: x * width, y: y * width, finder,
        sx: Math.random() * innerWidth - rect.left, sy: Math.random() * innerHeight - rect.top,
        tint: Math.random(), delay: 0,
      })).sort((a, b) => Math.hypot(a.sx + rect.left - innerWidth/2, a.sy + rect.top - innerHeight/2)
        - Math.hypot(b.sx + rect.left - innerWidth/2, b.sy + rect.top - innerHeight/2));
      const mobile = matchMedia("(max-width: 1023.98px)").matches;
      const duration = mobile ? 1000 : 1400, stagger = mobile ? 200 : 350;
      parts.forEach((part, i) => { part.delay = stagger * i / Math.max(parts.length - 1, 1); });
      const settled = duration + stagger;
      let start: number | undefined;
      function draw(now: number) {
        if (start === undefined) start = now;
        const elapsed = now - start;
        const fade = Math.max(0, (elapsed - settled - 300) / 400);
        if (fade >= 1) { stop(); return; }
        // Once settled the backing store is unchanged throughout the hold and fade.
        if (elapsed <= settled || canvas.dataset.stage !== "settled") {
          ctx!.globalAlpha = 1;
          ctx!.fillStyle = paper;
          ctx!.fillRect(0, 0, width, width);
          for (const p of parts) {
            const t = Math.min(1, Math.max(0, (elapsed - p.delay) / duration));
            const rem = (1 - t) ** 4; // GSAP power3.out
            const x = p.x + (p.sx-p.x) * rem, y = p.y + (p.sy-p.y) * rem;
            const s = side * (1 - .6 * rem);
            if (p.finder && t === 1) {
              // At rest, the three recognition patterns come from the real PNG below.
              ctx!.clearRect(p.x-side/2-.15, p.y-side/2-.15, side+.3, side+.3);
            } else {
              ctx!.fillStyle = palette[Math.round(rem * p.tint * 31)];
              ctx!.globalAlpha = 1 - .45 * rem;
              ctx!.fillRect(x-s/2, y-s/2, s, s);
            }
          }
          canvas.dataset.stage = elapsed >= settled ? "settled" : "gathering";
        }
        canvas.style.opacity = String(1 - fade);
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    }
    reduced.addEventListener("change", stop);
    prepare.observe(box);
    enter.observe(box);
    return () => { reduced.removeEventListener("change", stop); stop(); };
  }, []);

  return <div className="qr" id="wechat" ref={figure}>
    <img ref={image} src={assetPath("/qr/wechat.png")} width={480} height={480}
      alt="扫码添加微信，沟通品牌设计需求" />
    <canvas className="qr__anim" ref={overlay} aria-hidden="true" />
  </div>;
}
