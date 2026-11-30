import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { startSiteScroll } from "../scroll";

export function attachWorkMotion(root: HTMLElement) {
  const scroll = startSiteScroll();
  const art = [...root.querySelectorAll<HTMLElement>(".sn-work-art")];
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle("is-near", entry.isIntersecting);
  }, { rootMargin: "160px 0px" });
  art.forEach(element => reveal.observe(element));

  const context = gsap.matchMedia();
  let disposed = false;
  let coverTween: gsap.core.Tween | undefined;
  const cover = root.querySelector<HTMLImageElement>(".sn-work-cover img");
  if (cover && !root.dataset.coverEntered) {
    void cover.decode().then(() => {
      if (disposed) return;
      root.dataset.coverEntered = "true";
      coverTween = gsap.fromTo(cover, { scale: 1.12 }, {
        scale: 1, duration: 1.6, ease: "power3.out", clearProps: "transform",
      });
    }).catch(() => { /* Keep the native image fallback visible. */ });
  }

  const related = root.querySelector<HTMLElement>(".sn-work-related");
  const relatedMotion = gsap.context(() => {
    if (!related || root.dataset.relatedEntered) return;
    gsap.fromTo(related, { y: 40, autoAlpha: 0 }, {
      y: 0, autoAlpha: 1, duration: .9, ease: "power3.out",
      scrollTrigger: { trigger: related, start: "top 88%", once: true },
      onStart() { root.dataset.relatedEntered = "true"; },
      clearProps: "transform,opacity,visibility",
    });
  }, root);

  context.add({ mobile: "(max-width: 767px)", desktop: "(min-width: 768px)" }, ({ conditions }) => {
    const mobile = conditions?.mobile;
    const sweep = mobile ? 8 : 18;
    const scale = mobile ? .94 : .88;
    const drift = -1.5;
    const layers = art.map(element => ({
      element,
      image: element.querySelector<HTMLElement>(".sn-work-image-layer")!,
      light: element.querySelector<HTMLElement>(".sn-work-light")!,
    }));

    if (layers.length <= 39) {
      for (const { element, image, light } of layers) {
        const timeline = gsap.timeline({
          defaults: { duration: 1, ease: "none" },
          scrollTrigger: { trigger: element, start: "top bottom", end: "bottom top", scrub: .8 },
        });
        timeline.fromTo(image, { "--work-scale": 1, "--work-y": "0%" },
          { "--work-scale": scale, "--work-y": `${drift}%` }, 0);
        timeline.fromTo(light, { x: 0, xPercent: -sweep }, { xPercent: sweep }, 0);
      }
    } else {
      const progress = { y: 0 };
      const positions = layers.map(layer => ({
        ...layer, start: 0, distance: 1, previous: -1,
      }));
      const update = () => {
        for (const item of positions) {
          const fraction = gsap.utils.clamp(0, 1, (progress.y - item.start) / item.distance);
          if (fraction === item.previous) continue;
          item.previous = fraction;
          const x = -sweep + 2 * sweep * fraction;
          item.image.style.setProperty("--work-scale", String(1 + (scale - 1) * fraction));
          item.image.style.setProperty("--work-y", `${drift * fraction}%`);
          item.light.style.transform = `translateX(${x}%)`;
        }
      };
      gsap.fromTo(progress, { y: 0 }, {
        y: () => ScrollTrigger.maxScroll(window), ease: "none", onUpdate: update,
        scrollTrigger: {
          start: 0, end: "max", scrub: .8, invalidateOnRefresh: true,
          onRefresh() {
            for (const item of positions) {
              const bounds = item.element.getBoundingClientRect();
              item.start = bounds.top + window.scrollY - window.innerHeight;
              item.distance = bounds.height + window.innerHeight;
              item.previous = -1;
            }
            update();
          },
        },
      });
      return () => {
        for (const { image, light } of layers) {
          image.style.removeProperty("--work-scale");
          image.style.removeProperty("--work-y");
          light.style.removeProperty("transform");
        }
      };
    }
  });

  const refresh = () => {
    scroll.resize();
    ScrollTrigger.refresh();
    root.dataset.scrollTriggers = String(ScrollTrigger.getAll().length);
  };
  const resize = new ResizeObserver(refresh);
  resize.observe(root);
  refresh();
  return () => {
    disposed = true;
    coverTween?.revert();
    relatedMotion.revert();
    resize.disconnect();
    reveal.disconnect();
    art.forEach(element => element.classList.remove("is-near"));
    context.revert();
    delete root.dataset.scrollTriggers;
    scroll.stop();
  };
}
