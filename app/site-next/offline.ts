import { assetPath } from "@/lib/site-path";

export function cacheFirstScreen(root: HTMLElement) {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  const controller = new AbortController();
  async function warm() {
    const scope = assetPath("/site-next");
    const registration = await navigator.serviceWorker.register(assetPath("/site-next-offline.js"), { scope });
    await document.fonts.ready;
    if (controller.signal.aborted) return;
    const urls = new Set<string>();
    for (const el of document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src]:not([nomodule]), link[rel=stylesheet], link[as=font], link[rel=icon]")) {
      urls.add(el instanceof HTMLScriptElement ? el.src : el.href);
    }
    for (const entry of performance.getEntriesByType("resource")) {
      if (new URL(entry.name).pathname.startsWith(assetPath("/fonts/site-next/"))) urls.add(entry.name);
    }
    urls.add(root.querySelector("video")!.poster);
    urls.add(root.querySelector("img")!.currentSrc);
    const worker = registration.active || registration.waiting || registration.installing;
    worker?.postMessage({ page: location.origin + location.pathname, assets: [...urls].filter(Boolean) });
  }
  const start = () => { void warm().catch(() => { /* Private browsing and disabled storage still get the online page. */ }); };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true, signal: controller.signal });
  return () => controller.abort();
}
