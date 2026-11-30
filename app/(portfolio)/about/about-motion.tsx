"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";
import { prepareCorridor } from "../corridor-motion";
import { prepareCraft } from "../craft/craft-motion";
import { scrollToHomeAnchor } from "../home-anchor";
import { startSiteScroll } from "../scroll";

export function AboutMotion() {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = marker.current!.closest<HTMLElement>(".sn-about")!;
    const section = root.querySelector<HTMLElement>(".sn-about-process")!;
    const veil = root.querySelector<HTMLElement>(".sn-about-veil")!;
    const colors = getComputedStyle(root);
    const ink = colors.getPropertyValue("--ink");
    const paper = colors.getPropertyValue("--paper");
    const line = colors.getPropertyValue("--ink-line");
    const amber = colors.getPropertyValue("--amber");
    const amberDeep = colors.getPropertyValue("--amber-deep");
    const media = gsap.matchMedia();
    let titlePlayed = false;
    gsap.registerPlugin(ScrollTrigger);
    media.add({
      desktop: "(min-width: 1024px)",
      mobile: "(max-width: 1023.98px)",
      reduced: "(prefers-reduced-motion: reduce)",
    }, ({ conditions }) => {
      const desktop = conditions?.desktop === true;
      const reduced = conditions?.reduced === true;
      const clearCorridor = prepareCorridor(root, desktop, reduced);
      if (reduced) return clearCorridor;
      const scroll = startSiteScroll();
      const clearCraft = prepareCraft(root, desktop);

      section.dataset.motion = "";
      const process = gsap.timeline({ scrollTrigger: {
        trigger: section, start: "top top", end: "bottom 18%", scrub: .8,
      } });
      const shift = (opacity: number, foreground: string, divider: string, numeral: string, start: number) => {
        const timing = { duration: .22, ease: "power1.inOut" };
        process.to(veil, { opacity, ...timing }, start);
        process.to(section, { color: foreground, "--process-line": divider, "--process-number": numeral, ...timing }, start);
      };
      gsap.set(section, { "--process-line": line, "--process-number": amberDeep });
      shift(1, paper, "rgba(244,243,239,.22)", amber, 0);
      shift(0, ink, line, amberDeep, .78);

      if (!titlePlayed && !location.hash) {
        titlePlayed = true;
        const title = gsap.timeline();
        root.querySelectorAll(".sn-about-line").forEach((row, i) => {
          const bar = row.querySelector("i");
          const text = row.querySelector("span");
          const start = i * .16;
          title.set(text, { clipPath: "inset(0 100% 0 0)" }, 0)
            .set(bar, { transformOrigin: "left center" }, start)
            .to(bar, { scaleX: 1, duration: .32, ease: "power2.in" }, start)
            .set(bar, { transformOrigin: "right center" }, start + .32)
            .to(bar, { scaleX: 0, duration: .5, ease: "power3.out" }, start + .32)
            .to(text, { clipPath: "inset(0 0% 0 0)", duration: .5, ease: "power3.out", clearProps: "clipPath" }, start + .32);
        });
      }

      ScrollTrigger.refresh();
      scroll.resize();
      root.dataset.scrollTriggers = String(ScrollTrigger.getAll().filter(trigger => root.contains(trigger.trigger ?? null)).length);
      return () => {
        clearCorridor?.();
        clearCraft?.();
        delete section.dataset.motion;
        delete root.dataset.scrollTriggers;
        scroll.stop();
      };
    });
    let frame = 0;
    function followHash() {
      if (!location.hash) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => scrollToHomeAnchor(location.hash,
        matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"));
    }
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", followHash);
      media.revert();
    };
  }, []);

  return <span ref={marker} hidden />;
}
