import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

function buildPanels(scene: HTMLElement, desktop: boolean) {
  const fold = scene.querySelector<HTMLElement>(".sn-craft-fold")!;
  const image = scene.querySelector<HTMLImageElement>(".sn-craft-sheet > picture img")!;
  const vertical = scene.dataset.axis === "x";
  const lines = scene.dataset.lines?.split(",").filter(Boolean).map(Number) ?? [];
  const edges = [0, ...lines.map(line => line * 100), 100];
  const arms: { hinge: HTMLElement; direction: number }[] = [];
  const shades: HTMLElement[] = [];

  function addPanel(index: number, anchor: number, parent: HTMLElement, side: number, depth: number) {
    const hinge = document.createElement("div");
    hinge.className = "sn-craft-hinge";
    const position = edges[anchor];
    hinge.style.transformOrigin = vertical ? position + "% 50%" : "50% " + position + "%";
    parent.append(hinge);

    const panel = document.createElement("div");
    panel.className = "sn-craft-panel";
    const leading = edges[index];
    const trailing = 100 - edges[index + 1];
    panel.style.clipPath = vertical
      ? `inset(0 ${trailing}% 0 ${leading}%)`
      : `inset(${leading}% 0 ${trailing}% 0)`;
    const shade = document.createElement("div");
    shade.className = "sn-craft-shade";
    shade.style.setProperty("--shade-direction", vertical ? (side < 0 ? "270deg" : "90deg") : (side < 0 ? "0deg" : "180deg"));
    panel.append(shade);
    hinge.append(panel);
    if (depth) {
      arms.push({ hinge, direction: depth % 2 === 1 ? 1 : -1 });
      shades.push(shade);
    }
    return hinge;
  }

  // Each arm is nested under its neighbour so adjoining faces keep one shared edge.
  const centre = Math.floor(lines.length / 2);
  const base = addPanel(centre, centre, fold, 1, 0);
  let parent = base;
  for (let index = centre - 1; index >= 0; index--) {
    parent = addPanel(index, index + 1, parent, 1, centre - index);
  }
  parent = base;
  for (let index = centre + 1; index <= lines.length; index++) {
    parent = addPanel(index, index, parent, -1, index - centre);
  }
  function updateTexture() {
    if (image.currentSrc) fold.style.setProperty("--craft-texture", `url("${image.currentSrc}")`);
  }
  updateTexture();
  image.addEventListener("load", updateTexture);
  return {
    fold, image, shades, arms, rotation: vertical ? "rotationY" : "rotationX", angle: desktop ? 85 : 75,
    dispose() {
      image.removeEventListener("load", updateTexture);
      fold.replaceChildren();
      fold.style.removeProperty("--craft-texture");
    },
  };
}

export function prepareCraft(root: HTMLElement, desktop: boolean) {
  const section = root.querySelector<HTMLElement>(".sn-craft");
  if (!section) return;
  section.dataset.motion = desktop ? "desktop" : "mobile";
  const scenes = [...section.querySelectorAll<HTMLElement>(".sn-craft-scene")];
  const panels = scenes.map(scene => buildPanels(scene, desktop));
  const count = section.querySelector(".sn-craft-count span")!;

  function animateScene(timeline: gsap.core.Timeline, scene: HTMLElement, index: number, start: number) {
    const { fold, image, arms, shades, rotation, angle } = panels[index];
    const marks = scene.querySelector<SVGElement>(".sn-craft-marks")!;
    const strokes = [...marks.querySelectorAll<SVGPathElement>("path")];
    const markDetails = marks.querySelectorAll(".sn-craft-mark-type");
    const dieline = scene.querySelector<HTMLElement>(".sn-craft-dieline");
    const drawing = scene.querySelector<HTMLElement>(".sn-craft-drawing")!;
    const sheet = drawing.querySelector<HTMLElement>(".sn-craft-sheet")!;
    const photo = scene.querySelector<HTMLElement>(".sn-craft-photo")!;
    const product = photo.querySelector<HTMLElement>(".sn-craft-product")!;

    gsap.set(strokes, { strokeDasharray: "1 1", strokeDashoffset: 1 });
    gsap.set(markDetails, { opacity: 0 });
    gsap.set(photo, { autoAlpha: 0 });
    gsap.set(product, { y: 12, clipPath: "circle(0% at 50% 50%)" });
    timeline.to(strokes, { strokeDashoffset: 0, duration: .11, stagger: { amount: .11 }, ease: "none" }, start + .12);
    timeline.to(markDetails, { opacity: 1, duration: .11, ease: "none" }, start + .21);
    if (dieline) {
      timeline.to(dieline, { autoAlpha: .92, duration: .07 }, start + .29)
        .to(dieline, { autoAlpha: 0, duration: .07 }, start + .40);
    }
    if (arms.length) {
      timeline.set(fold, { autoAlpha: 1 }, start + .39)
        .set(image, { visibility: "hidden" }, start + .39)
        .set(sheet, { boxShadow: "none" }, start + .39);
      arms.forEach(({ hinge, direction }) => timeline.to(hinge, {
        [rotation]: direction * angle, duration: .25, ease: "power1.inOut",
      }, start + .39));
      timeline.to(shades, { opacity: .82, duration: .25, ease: "power1.inOut" }, start + .39);
    }
    timeline.to(marks, { opacity: 0, duration: .16, ease: "none" }, start + .51)
      .set(photo, { autoAlpha: 1 }, start + .53)
      .to(product, { clipPath: "circle(76% at 50% 50%)", duration: .23, ease: "power2.out" }, start + .53)
      .to(drawing, { autoAlpha: 0, duration: .17, ease: "none" }, start + .54)
      .to(product, { y: 0, duration: .22, ease: "back.out(1.5)" }, start + .63);
    // An explicit hold gives every scene one unit of scroll time.
    timeline.set({}, {}, start + 1);
  }

  if (desktop) {
    const timeline = gsap.timeline();
    gsap.set(scenes.slice(1), { autoAlpha: 0, x: 44 });
    scenes.forEach((scene, index) => {
      if (index) {
        const previous = scenes[index - 1];
        timeline.to(previous, { autoAlpha: 0, x: -48, scale: .92, duration: .1 }, index)
          .to(scene, { autoAlpha: 1, x: 0, duration: .11, ease: "power2.out" }, index);
      }
      animateScene(timeline, scene, index, index);
    });
    let active = 0;
    timeline.eventCallback("onUpdate", () => {
      const index = Math.min(scenes.length - 1, Math.floor(timeline.time()));
      if (active === index) return;
      active = index;
      count.textContent = String(index + 1).padStart(2, "0");
    });
    ScrollTrigger.create({
      animation: timeline, trigger: section, start: "top top",
      end: () => "+=" + scenes.length * innerHeight * .8, scrub: .35, pin: true, anticipatePin: 1,
    });
  } else {
    scenes.forEach((scene, index) => {
      const timeline = gsap.timeline({ scrollTrigger: {
        trigger: scene, start: "top 66%", end: () => "+=" + Math.round(innerHeight * .6), scrub: .3,
      } });
      animateScene(timeline, scene, index, 0);
    });
  }

  return () => {
    panels.forEach(panel => panel.dispose());
    delete section.dataset.motion;
    count.textContent = "01";
  };
}
