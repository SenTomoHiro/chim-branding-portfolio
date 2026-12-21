"use client";

import { useEffect, type RefObject } from "react";

declare global {
  interface Window { __lens?: { setCurve(strength: number, distance: number): void } }
}

export function useLens(gridRef: RefObject<HTMLDivElement | null>, perfRef: RefObject<HTMLOutputElement | null>) {
  useEffect(() => {
    const grid = gridRef.current!;
    const output = perfRef.current!;
    const enabled = matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
    const debug = new URLSearchParams(location.search).get("perf") === "1";
    output.hidden = !debug;
    let version = 0;
    let stop: (() => void) | undefined;
    let resolution: MediaQueryList;
    let strength = 1, distance = 34;
    let change: (() => void) | undefined;
    const api = { setCurve(s: number,d: number) {
      if (Number.isFinite(s) && Number.isFinite(d) && d > 0) { strength = s; distance = d; change?.(); }
    }};
    window.__lens = api;
    async function rebuild() {
      const id = ++version;
      resolution?.removeEventListener("change",rebuild);
      resolution = matchMedia("(resolution: " + devicePixelRatio + "dppx)");
      resolution.addEventListener("change",rebuild);
      stop?.(); stop = undefined; change = undefined;
      if (debug) output.textContent = "静态图 · DPR " + devicePixelRatio + " · 0 纹理";
      if (!enabled.matches || !grid.querySelector("[data-works-warp]")) return;
      try {
        const { mountLens } = await import("./webgl-lens");
        if (id !== version) return;
        const lens = mountLens(grid,debug ? output : null,() => [strength,distance],rebuild);
        stop = lens?.dispose;
        change = lens?.invalidate;
      } catch { /* Native images stay visible if the module or context is unavailable. */ }
    }
    rebuild();
    enabled.addEventListener("change",rebuild);
    return () => {
      version++;
      stop?.();
      enabled.removeEventListener("change",rebuild);
      resolution?.removeEventListener("change",rebuild);
      if (window.__lens === api) delete window.__lens;
    };
  },[gridRef,perfRef]);
}
