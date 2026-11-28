// The scope includes the slashless Next server URL and the Pages directory URL.
const route = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const base = route.slice(0, -"/site-next".length);
const cacheName = "chim-hero-v1:" + route;
const isHero = url => url.origin === self.location.origin && url.pathname.replace(/\/$/, "") === route;
function isAsset(url) {
  return url.origin === self.location.origin && (url.pathname === base + "/favicon.svg" || ["/_next/static/", "/fonts/site-next/", "/site-next/images/"]
    .some(prefix => url.pathname.startsWith(base + prefix)));
}

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("message", event => {
  if (!event.source || !isHero(new URL(event.source.url)) || !event.data?.page || !Array.isArray(event.data.assets)) return;
  const page = new URL(event.data.page);
  if (!isHero(page)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const assets = event.data.assets.map(value => new URL(value)).filter(isAsset);
    await Promise.all(assets.map(async url => {
      if (await cache.match(url)) return;
      const response = await fetch(url, { cache: "force-cache" });
      if (response.ok) await cache.put(url, response);
    }));
    const document = await fetch(page, { cache: "no-cache", headers: { Accept: "text/html" } });
    if (document.ok && document.headers.get("content-type")?.includes("text/html")) await cache.put(page, document);
  })().catch(() => {}));
});
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const document = req.mode === "navigate" && isHero(url);
  if (!document && !isAsset(url)) return;
  event.respondWith(fetch(req).catch(async error => {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(document ? url.origin + url.pathname : req.url);
    if (hit) return hit;
    throw error;
  }));
});
