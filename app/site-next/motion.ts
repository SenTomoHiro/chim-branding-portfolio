import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { startSiteScroll } from "./scroll";
import { prepareCorridor } from "./corridor-motion";
import { prepareCraft } from "./craft/craft-motion";
import { scrollToHomeAnchor } from "./home-anchor";
import { prepareTitle } from "./title-motion";

const readyEvent = "site-next:ready";
const sessionKey = "site-next:entered";

function prepareHomeSections(root: HTMLElement) {
  const numbers = [...root.querySelectorAll<HTMLElement>(".sn-number__value")];
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  if (!preference.matches) gsap.set(numbers, { yPercent: 115 });
  const enter = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      enter.unobserve(entry.target);
      const value = entry.target.querySelector(".sn-number__value");
      if (value) {
        if (preference.matches) gsap.set(value, { clearProps: "transform" });
        else gsap.to(value, { yPercent: 0, duration: 1.1, ease: "power4.out" });
      }
      entry.target.querySelectorAll<HTMLSourceElement>("source[data-srcset]").forEach(source => {
        source.srcset = source.dataset.srcset!;
      });
      entry.target.querySelectorAll<HTMLImageElement>("img[data-src]").forEach(img => {
        img.src = img.dataset.src!;
      });
    }
  });
  root.querySelectorAll(".sn-number__mask, .sn-number__strip").forEach(element => enter.observe(element));

  const services = root.querySelector<HTMLElement>(".sn-services");
  function moveViewButton(event: PointerEvent) {
    const row = (event.target as Element).closest<HTMLElement>(".sn-service");
    if (!row || event.pointerType === "touch") return;
    const rect = row.getBoundingClientRect();
    const x = gsap.utils.clamp(48, rect.width - 48, event.clientX - rect.left);
    row.style.setProperty("--service-x", x + "px");
  }
  services?.addEventListener("pointermove", moveViewButton);
  return () => {
    enter.disconnect();
    gsap.killTweensOf(numbers);
    gsap.set(numbers, { clearProps: "transform" });
    services?.removeEventListener("pointermove", moveViewButton);
  };
}

function startMotion(root: HTMLElement) {
  gsap.registerPlugin(ScrollTrigger, CustomEase);
  const curve = getComputedStyle(root).getPropertyValue("--ease-out");
  const ease = CustomEase.create("site-next-out", curve.slice(curve.indexOf("(") + 1, curve.indexOf(")")));
  const media = gsap.matchMedia();
  media.add({
    desktop: "(min-width: 1024px)",
    mobile: "(max-width: 1023.98px)",
    reduced: "(prefers-reduced-motion: reduce)",
  }, context => {
    const desktop = context.conditions?.desktop === true;
    if (context.conditions?.reduced) return prepareCorridor(root, desktop, true);
    const hero = root.querySelector<HTMLElement>(".sn-hero")!;
    const card = root.querySelector<HTMLElement>(".sn-card")!;
    const nav = root.querySelector<HTMLElement>(".sn-nav")!;
    const width = () => hero.clientWidth;
    const height = () => hero.clientHeight;
    const cardHeight = () => desktop ? Math.min(300, height() / 3) : width() * .55 * .72;
    const scroll = startSiteScroll();

    function updateHeader({ progress }: ScrollTrigger) {
      const previous = root.dataset.heroHeader;
      const state = progress < .02 ? "top"
        : progress >= 1 ? "expanded"
        : progress > .07 ? "expanding" : previous;
      if (state !== previous) {
        root.dataset.heroHeader = state;
        root.dispatchEvent(new Event("site-next:header"));
      }
      if (progress > .07) nav.classList.add("is-hidden");
      if (progress < .02) nav.classList.remove("is-hidden");
    }

    // Drop the CSS pre-hydration transform before GSAP reads the transform matrix.
    gsap.set(card, { transform: "none" });
    const timeline = gsap.timeline({ scrollTrigger: {
      trigger: hero, start: "top top", end: desktop ? "+=100%" : () => "+=" + Math.round(height() * .3),
      scrub: desktop ? .5 : true, pin: desktop, anticipatePin: desktop ? 1 : 0,
      invalidateOnRefresh: true,
      onUpdate: updateHeader, onRefresh: updateHeader,
    } });
    // On mobile the section scrolls normally. Offset its movement on the card alone
    // so the expanding image stays centered without pinning the page.
    timeline.fromTo(card, { y: () => height() / 2 }, {
      y: () => height() / 2 + (desktop ? 0 : Math.round(height() * .3)),
      ease: "none", duration: 1,
    }, 0);
    timeline.fromTo(card, {
      xPercent: -50, yPercent: -50, x: () => width() / 2,
      width: () => desktop ? cardHeight() * 43 / 20 : width() * .55,
      height: cardHeight, borderRadius: 12,
    }, {
      x: () => width() / 2,
      width: () => desktop ? width() + 40 : width() * .92,
      height: () => desktop ? height() + 40 : width() * .92 * .72,
      borderRadius: desktop ? 0 : 12, ease, duration: 1,
    }, 0);
    timeline.to(root.querySelectorAll(".sn-title, .sn-note"), { autoAlpha: 0, duration: .34, ease }, 0);
    // Keep the column division legible across the picture until the very last part of the expansion.
    timeline.to(root.querySelector(".sn-rule"), { autoAlpha: 0, duration: .06, ease: "none" }, .94);
    const stopCorridor = prepareCorridor(root, desktop, false);
    const stopCraft = prepareCraft(root, desktop);
    ScrollTrigger.refresh();
    scroll.resize();
    return () => {
      stopCorridor?.();
      stopCraft?.();
      nav.classList.remove("is-hidden");
      delete root.dataset.heroHeader;
      root.dispatchEvent(new Event("site-next:header"));
      scroll.stop();
    };
  });
  return () => media.revert();
}

export function prepareHero(root: HTMLElement) {
  const previous = history.scrollRestoration;
  history.scrollRestoration = "manual";
  const reset = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  const restoreAnchor = () => {
    if (location.hash && scrollToHomeAnchor(location.hash, "instant")) return;
    reset();
  };
  if (!location.hash) reset();
  const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) restoreAnchor(); };
  window.addEventListener("pageshow", onPageShow);
  const loader = root.querySelector<HTMLElement>(".sn-loader")!;
  const photo = root.querySelector<HTMLImageElement>("picture img")!;
  const control = new AbortController();
  const stopHomeSections = prepareHomeSections(root);
  const stopTitle = prepareTitle(root);
  let stopMotion: (() => void) | undefined;
  root.addEventListener(readyEvent, () => {
    stopMotion = startMotion(root);
    restoreAnchor();
  }, { once: true, signal: control.signal });
  let anchorFrame = 0;
  function syncHistoryAnchor() {
    cancelAnimationFrame(anchorFrame);
    anchorFrame = requestAnimationFrame(restoreAnchor);
  }
  window.addEventListener("popstate", syncHistoryAnchor, { signal: control.signal });
  window.addEventListener("hashchange", syncHistoryAnchor, { signal: control.signal });
  let done = false;
  let timer: number | undefined;
  function finish() {
    if (control.signal.aborted || done) return;
    done = true;
    window.clearTimeout(timer);
    loader.hidden = true;
    try { sessionStorage.setItem(sessionKey, "1"); } catch { /* Storage can be disabled. */ }
    root.dispatchEvent(new CustomEvent(readyEvent));
  }

  let seen = false;
  try { seen = sessionStorage.getItem(sessionKey) === "1"; } catch { /* Still bounded by the deadline. */ }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  if (seen || reduce.matches) finish();
  else {
    loader.hidden = false;
    const started = performance.now();
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    // For the initial document the cap includes parsing and hydration. SPA entries get their own deadline.
    const direct = nav && new URL(nav.name).pathname === location.pathname;
    timer = window.setTimeout(finish, Math.max(0, 2500 - (direct ? started : 0)));
    reduce.addEventListener("change", e => { if (e.matches) finish(); }, { signal: control.signal });
    const poster = new Image();
    poster.src = root.querySelector("video")!.poster;
    let loaded = 0;
    for (const image of [photo, poster]) {
      image.decode().then(() => {
        if (done || control.signal.aborted) return;
        loaded++;
        const percent = loaded * 50;
        loader.style.setProperty("--progress", String(loaded / 2));
        loader.setAttribute("aria-valuenow", String(percent));
        loader.querySelector(".sn-count")!.textContent = String(percent);
        if (loaded === 2) finish();
      }).catch(() => { /* A failed image contributes no progress. The deadline releases the page. */ });
    }
  }
  return () => {
    control.abort();
    cancelAnimationFrame(anchorFrame);
    window.clearTimeout(timer);
    window.removeEventListener("pageshow", onPageShow);
    stopHomeSections();
    stopTitle();
    stopMotion?.();
    history.scrollRestoration = previous;
  };
}
