import { readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const defaultBaseURL = "http://127.0.0.1:3300/chim-branding-portfolio/";
const markup = /<picture|<source|<img|srcset=|fetchPriority|decoding=/gi;

async function checkVisibleMarkup(baseURL) {
  const exportDirectory = path.resolve("out");
  const pages = (await readdir(exportDirectory, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith(".html"))
    .map(entry => path.relative(exportDirectory, path.join(entry.parentPath, entry.name)))
    .map(file => file.split(path.sep).map(encodeURIComponent).join("/").replace(/(^|\/)index\.html$/, "$1"))
    .filter(route => !["404.html", "404/", "_not-found/"].includes(route))
    .sort();
  if (!["", "legacy/", "admin/", "site-next/"].every(route => pages.includes(route))
    || !pages.some(route => /^work\/.+\/$/.test(route))) {
    throw new Error("Pages export is missing a site, the admin, compatibility pages, or case details.");
  }

  const browser = await chromium.launch({ channel: "chrome" });
  let total = 0;
  try {
    for (const javaScriptEnabled of [true, false]) {
      const label = javaScriptEnabled ? "JS on" : "JS off";
      const context = await browser.newContext({ javaScriptEnabled, serviceWorkers: "block", viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      // Hold compatibility documents in place long enough to read their own text.
      await page.route(url => url.pathname.startsWith(new URL("site-next/", baseURL).pathname), async route => {
        if (!route.request().isNavigationRequest()) return route.continue();
        const response = await route.fetch();
        const body = (await response.text()).replace(/<meta\s+http-equiv="refresh"[^>]*>/gi, "");
        await route.fulfill({ response, body });
      });
      let count = 0;
      let affected = 0;
      for (const route of pages) {
        const url = new URL(route, baseURL);
        const response = await page.goto(url.href, { waitUntil: "load" });
        if (!response?.ok()) throw new Error(`${label} ${url.pathname}: HTTP ${response?.status()}`);
        const visibleText = await page.evaluate(async scripting => {
          if (scripting) await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          // Read offscreen content as it would render when scrolled into view.
          for (const element of document.querySelectorAll("*")) {
            if (getComputedStyle(element).contentVisibility === "auto") {
              element.style.setProperty("content-visibility", "visible", "important");
            }
          }
          return document.body.innerText;
        }, javaScriptEnabled);
        let pageCount = 0;
        visibleText.split("\n").forEach((line, lineIndex) => {
          for (const hit of line.matchAll(markup)) {
            console.error(`${label} ${url.pathname} innerText ${lineIndex + 1}:${hit.index + 1} ${hit[0]}`);
            pageCount++;
          }
        });
        count += pageCount;
        if (pageCount) affected++;
      }
      console.log(`${label}: ${count} hits on ${affected}/${pages.length} public and admin pages`);
      total += count;
      await context.close();
    }
  } finally {
    await browser.close();
  }
  if (total) throw new Error(`Found ${total} visible image markup fragments.`);
}

export default async function globalSetup(config) {
  const server = new URL(config.projects[0].use.baseURL);
  await checkVisibleMarkup(new URL("/chim-branding-portfolio/", server));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await checkVisibleMarkup(new URL(process.argv[2] || defaultBaseURL));
}
