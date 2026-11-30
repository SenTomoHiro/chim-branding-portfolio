import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export function prepareCorridor(root: HTMLElement, desktop: boolean, reduced: boolean) {
  const section = root.querySelector<HTMLElement>(".corridor");
  if (!section) return;
  const viewport = section.querySelector<HTMLElement>(".corridor__window")!;
  const track = section.querySelector<HTMLElement>(".corridor__track")!;
  const title = section.querySelector<HTMLElement>("h2")!;
  const old = section.querySelector<HTMLElement>(".year-old")!;
  const now = section.querySelector<HTMLElement>(".year-now")!;
  const items = Array.from(track.querySelectorAll<HTMLElement>(".bay")).map(el => ({
    el, year: el.dataset.year!, width: Number(el.dataset.width),
    layers: Array.from(el.querySelectorAll<HTMLElement>(".bay__layer, .bay__lettering, .bay__caption")),
    center: 0,
  }));
  if (!items.length) return;
  const native = !desktop || reduced;
  let active = -1, distance = 0, span = 0;
  const control = new AbortController();
  const signal = control.signal;
  const flips: Animation[] = [];
  function measure() {
    span = viewport.clientWidth;
    for (const item of items) {
      const vw = Math.min(58, Math.max(28, Math.floor(item.width / 2 / span * 100)));
      item.el.style.setProperty("--bay-width", vw + "vw");
    }
    for (const item of items) item.center = item.el.offsetLeft + item.el.offsetWidth / 2;
    distance = Math.max(0, track.scrollWidth - span);
  }
  function draw(offset: number) {
    let nearest = 0, best = Infinity;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const delta = item.center - offset - span / 2;
      if (Math.abs(delta) < best) { best = Math.abs(delta); nearest = i; }
      if (!native && Math.abs(delta) < span * 1.5) {
        const depth = gsap.utils.clamp(-1, 1, delta / span);
        const amplitude = item.width >= 2400 ? 20 : 10;
        item.layers.forEach((layer, j) => {
          layer.style.transform = "translateX(" + depth * amplitude * (j === 0 ? -1 : .6) + "px)";
        });
      }
    }
    if (nearest === active) return;
    active = nearest;
    section!.dataset.active = String(active);
    section!.dispatchEvent(new Event("corridor:active"));
    const year = items[active].year;
    if (year === now.textContent) return;
    flips.splice(0).forEach(a => a.cancel());
    old.textContent = now.textContent;
    now.textContent = year;
    if (!native) {
      const timing = { duration: 220, easing: "ease-out" };
      flips.push(old.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-95%)", opacity: 0 }], timing),
        now.animate([{ transform: "translateY(95%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], timing));
    }
  }
  measure();
  viewport.scrollLeft = 0;
  draw(0);
  let observer: IntersectionObserver | undefined;
  let resize: ResizeObserver | undefined;
  if (native) {
    const read = () => draw(viewport.scrollLeft);
    viewport.addEventListener("scroll", read, { passive: true, signal });
    resize = new ResizeObserver(() => { measure(); read(); });
    resize.observe(viewport);
    if (!reduced) {
      observer = new IntersectionObserver(entries => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          if (!el.dataset.entered) {
            el.dataset.entered = "1";
            el.querySelector(".bay__inner")!.animate([{ opacity: 0, transform: "translateY(12px)" },
              { opacity: 1, transform: "translateY(0)" }], { duration: 450, easing: "ease-out" });
          }
          observer?.unobserve(el);
        }
      }, { threshold: .18 });
      items.forEach(({ el }) => observer!.observe(el));
    }
  } else {
    const progress = { value: 0 };
    const move = gsap.to(progress, {
      value: 1, ease: "none",
      onUpdate: () => {
        const offset = progress.value * distance;
        track.style.transform = "translate3d(" + -offset + "px,0,0)";
        title.style.opacity = String(Math.max(0, 1 - progress.value * 18));
        draw(offset);
      },
      scrollTrigger: {
        trigger: section, start: "top top", pin: true, scrub: .6, anticipatePin: 1, invalidateOnRefresh: true,
        end: () => "+=" + innerHeight * Math.max(5, Math.round(items.length * .5)),
        onRefreshInit: measure,
      },
    });
    // Tab focus should bring the focused link into the pinned viewport.
    track.addEventListener("focusin", e => {
      if (!(e.target as Element).matches(":focus-visible")) return;
      const item = items.find(({ el }) => el.contains(e.target as Node));
      const trigger = move.scrollTrigger;
      if (item && trigger && distance) {
        viewport.scrollLeft = 0;
        const fraction = gsap.utils.clamp(0, 1, (item.center - span / 2) / distance);
        window.scrollTo({ top: trigger.start + fraction * (trigger.end - trigger.start), behavior: "instant" });
      }
    }, { signal });
  }
  return () => {
    control.abort();
    observer?.disconnect();
    resize?.disconnect();
    flips.forEach(a => a.cancel());
    track.style.removeProperty("transform");
    title.style.removeProperty("opacity");
    items.forEach(({ layers }) => layers.forEach(el => el.style.removeProperty("transform")));
  };
}
