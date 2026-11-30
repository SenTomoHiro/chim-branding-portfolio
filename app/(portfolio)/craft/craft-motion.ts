import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

function buildPanels(scene: HTMLElement, desktop: boolean) {
  const fold = scene.querySelector<HTMLElement>(".sn-craft-fold")!;
  const image = scene.querySelector<HTMLImageElement>(".sn-craft-sheet > picture img")!;
  const wrap = scene.dataset.wrapBounds?.split(",").map(value => Number(value) * 100);
  const vertical = scene.dataset.axis !== "y";
  const lines = scene.dataset.lines?.split(",").filter(Boolean).map(Number) ?? [];
  const bounds = scene.dataset.printBounds?.split(",").map(value => Number(value) * 100);
  const [left, top, right, bottom] = wrap ?? bounds ?? [0, 0, 100, 100];
  const corners = scene.dataset.wrapCorners;
  const slices = scene.classList.contains("sn-craft-piece") ? 5 : desktop ? 9 : 7;
  const edges = wrap
    ? Array.from({ length: slices + 1 }, (_, index) => left + (right - left) * index / slices)
    : [left, ...lines.map(line => line * 100), right];
  const bottomFold = scene.dataset.bottom ? Number(scene.dataset.bottom) * 100 : undefined;
  const arms: { hinge: HTMLElement; rotation: "rotationX" | "rotationY"; angle: number }[] = [];
  const shades: HTMLElement[] = [];

  function addFace(parent: HTMLElement, bounds: number[], direction: string, shaded: boolean) {
    const panel = document.createElement("div");
    panel.className = "sn-craft-panel";
    let slice = panel;
    if (wrap) {
      slice = document.createElement("div");
      slice.className = "sn-craft-wrap-panel";
      slice.append(panel);
      if (corners === "rounded") {
        panel.style.clipPath = `inset(${top}% ${100 - right}% ${100 - bottom}% ${left}% round 6%)`;
      }
      if (corners === "chamfered") {
        const x = (right - left) * .1;
        const y = (bottom - top) * .075;
        const points = [
          [left + x, top], [right - x, top], [right, top + y], [right, bottom - y],
          [right - x, bottom], [left + x, bottom], [left, bottom - y], [left, top + y],
        ];
        panel.style.clipPath = `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(", ")})`;
      }
    }
    slice.style.clipPath = `inset(${bounds.map(value => value + "%").join(" ")})`;
    parent.append(slice);
    if (shaded) {
      const shade = document.createElement("div");
      shade.className = "sn-craft-shade";
      shade.style.setProperty("--shade-direction", direction);
      panel.append(shade);
      shades.push(shade);
    }
  }

  function addPanel(index: number, anchor: number, parent: HTMLElement, side: number, depth: number) {
    const hinge = document.createElement("div");
    hinge.className = "sn-craft-hinge";
    const position = edges[anchor];
    hinge.style.transformOrigin = vertical ? position + "% 50%" : "50% " + position + "%";
    parent.append(hinge);

    const leading = edges[index];
    const trailing = 100 - edges[index + 1];
    const direction = vertical ? (side < 0 ? "270deg" : "90deg") : (side < 0 ? "0deg" : "180deg");
    const bounds = vertical
      ? [top, trailing, 100 - (bottomFold ?? bottom), leading]
      : [leading, 0, trailing, 0];
    addFace(hinge, bounds, direction, depth > 0);
    if (depth) {
      const angle = wrap ? (desktop ? 27 : 23) * -side : (desktop ? 85 : 75) * (depth % 2 === 1 ? 1 : -1);
      arms.push({ hinge, rotation: vertical ? "rotationY" : "rotationX", angle });
    }
    if (bottomFold !== undefined) {
      const flap = document.createElement("div");
      flap.className = "sn-craft-hinge";
      flap.style.transformOrigin = `50% ${bottomFold}%`;
      hinge.append(flap);
      addFace(flap, [bottomFold, trailing, 100 - bottom, leading], "180deg", true);
      arms.push({ hinge: flap, rotation: "rotationX", angle: desktop ? 78 : 66 });
    }
    return hinge;
  }

  // Each arm is nested under its neighbour so adjoining faces keep one shared edge.
  const last = edges.length - 2;
  const centre = Math.floor(last / 2);
  const base = addPanel(centre, centre, fold, 1, 0);
  let parent = base;
  for (let index = centre - 1; index >= 0; index--) {
    parent = addPanel(index, index + 1, parent, 1, centre - index);
  }
  parent = base;
  for (let index = centre + 1; index <= last; index++) {
    parent = addPanel(index, index, parent, -1, index - centre);
  }
  function updateTexture() {
    if (image.currentSrc) fold.style.setProperty("--craft-texture", `url("${image.currentSrc}")`);
  }
  updateTexture();
  image.addEventListener("load", updateTexture);
  return {
    fold, image, shades, arms, wrap,
    dispose() {
      image.removeEventListener("load", updateTexture);
      fold.replaceChildren();
      fold.style.removeProperty("--craft-texture");
    },
  };
}

function addAssembly(timeline: gsap.core.Timeline, scene: HTMLElement, desktop: boolean, start: number, span: number) {
  const clamp = gsap.utils.clamp(0, 1);
  const ease = gsap.parseEase("power2.inOut");
  const items = [...scene.querySelectorAll<HTMLElement>(".sn-craft-item")].map(item => {
    const [first, last] = item.dataset.window!.split(",").map(Number);
    const pieces = [...item.querySelectorAll<HTMLElement>(".sn-craft-piece")].map(piece => {
      const panels = buildPanels(piece, desktop);
      const photo = piece.querySelector<HTMLElement>(".sn-craft-photo")!;
      const target = piece.dataset.wrapTarget?.split(",").map(Number);
      return {
        ...panels, target, photo,
        drawing: piece.querySelector<HTMLElement>(".sn-craft-drawing")!,
        product: photo.querySelector<HTMLElement>(".sn-craft-product")!,
        sheet: panels.fold.parentElement!,
        offset: { x: 0, y: 0, scale: 1 },
      };
    });
    return { item, first, last, pieces, rendered: -1 };
  });
  const wraps = items.flatMap(({ pieces }) => pieces.filter(piece => piece.target));
  const observer = new ResizeObserver(entries => {
    for (const piece of wraps) {
      const { product, sheet, wrap, target } = piece;
      const [x, y, width] = target!;
      const [left, top, right, bottom] = wrap!;
      const scale = product.offsetWidth * width / Math.max(1, (right - left) / 100 * sheet.offsetWidth);
      piece.offset = {
        x: (x - .5) * product.offsetWidth + (.5 - (left + right) / 200) * sheet.offsetWidth * scale,
        y: (y - .5) * product.offsetHeight + (.5 - (top + bottom) / 200) * sheet.offsetHeight * scale,
        scale,
      };
    }
    if (entries.length) {
      for (const item of items) item.rendered = -1;
      render();
    }
  });
  for (const { sheet, product } of wraps) {
    observer.observe(sheet);
    observer.observe(product);
  }
  const playhead = { position: 0 };
  function render() {
    for (const state of items) {
      const { item, first, last, pieces } = state;
      const progress = clamp((playhead.position - first) / (last - first));
      if (state.rendered === progress) continue;
      state.rendered = progress;
      const enter = first ? ease(clamp(progress / .21)) : 1;
      const bend = ease(clamp((progress - .23) / .55));
      const reveal = ease(clamp((progress - .71) / .29));
      const side = item.dataset.slot === "1" && desktop;
      const travel = (1 - enter) * (desktop ? 26 : 10);
      item.style.opacity = String(enter);
      item.style.transform = side ? `translateX(${travel}px)` : `translateY(${travel}px)`;
      item.style.visibility = enter ? "visible" : "hidden";
      for (const { fold, image, arms, shades, drawing, photo, target, offset } of pieces) {
        const moving = bend > 0 && reveal < 1;
        const contact = target ? ease(clamp((progress - .56) / .38)) : 0;
        fold.style.visibility = moving ? "visible" : "hidden";
        image.style.visibility = moving ? "hidden" : "visible";
        drawing.style.opacity = String(target ? 1 - ease(clamp((progress - .86) / .14)) : 1 - reveal);
        drawing.style.visibility = reveal === 1 ? "hidden" : "visible";
        const photoOpacity = target ? ease(clamp((progress - .58) / .25)) : reveal;
        photo.style.opacity = String(photoOpacity);
        photo.style.visibility = photoOpacity ? "visible" : "hidden";
        if (moving) {
          if (target) {
            fold.style.transform = `translate(${offset.x * contact}px, ${offset.y * contact}px) scale(${1 + (offset.scale - 1) * contact})`;
          }
          for (const { hinge, rotation, angle } of arms) {
            const axis = rotation === "rotationY" ? "Y" : "X";
            hinge.style.transform = `rotate${axis}(${angle * bend}deg)`;
          }
          for (const shade of shades) shade.style.opacity = String(bend * .66);
        }
      }
    }
  }
  render();
  timeline.to(playhead, { position: 1, duration: span, ease: "none", onUpdate: render }, start);
  return () => {
    observer.disconnect();
    for (const { item, pieces } of items) {
      item.style.removeProperty("opacity");
      item.style.removeProperty("transform");
      item.style.removeProperty("visibility");
      for (const { fold, image, drawing, photo, dispose } of pieces) {
        dispose();
        fold.style.removeProperty("visibility");
        fold.style.removeProperty("transform");
        image.style.removeProperty("visibility");
        for (const element of [drawing, photo]) {
          element.style.removeProperty("opacity");
          element.style.removeProperty("visibility");
        }
      }
    }
  };
}

function addFamilyPrimary(timeline: gsap.core.Timeline, primary: gsap.core.Timeline, desktop: boolean, start: number) {
  const beginning = desktop ? 0 : .29;
  const action = .34;
  const finish = desktop ? .7 : .96;
  timeline.to(primary, { time: .39, duration: action - beginning, ease: "none" }, start + beginning)
    .to(primary, { time: .52, duration: .60 - action, ease: "none" }, start + action)
    .to(primary, { time: 1, duration: finish - .60, ease: "none" }, start + .60);
}

function animateFamilyItems(timeline: gsap.core.Timeline, scene: HTMLElement, desktop: boolean, start: number) {
  const collage = scene.hasAttribute("data-collage");
  const elements = [...scene.querySelectorAll<HTMLElement>(".sn-craft-family-item")]
    .filter(item => desktop || item.dataset.mobile === "true");
  if (collage) elements.sort((a, b) =>
    Number(a.style.getPropertyValue("--collage-z")) - Number(b.style.getPropertyValue("--collage-z")));
  const items = elements.map((item, index) => ({
    item,
    media: item.querySelector<HTMLElement>(".sn-craft-family-media")!,
    kind: item.dataset.kind,
    flaps: item.querySelectorAll<HTMLElement>(".sn-craft-family-flap"),
    seal: item.querySelector<HTMLElement>(".sn-craft-family-seal"),
    wrap: item.querySelector<HTMLElement>(".sn-craft-family-wrap"),
    segments: item.querySelectorAll<HTMLElement>(".sn-craft-family-segment"),
    faces: item.querySelectorAll<HTMLElement>(".sn-craft-family-view"),
    first: desktop ? Number((collage ? undefined : item.dataset.window?.split(",")[0]) ?? .04 + index * .1) : index * .06,
    last: desktop ? Number((collage ? undefined : item.dataset.window?.split(",")[1]) ?? .2 + index * .1) : index * .06 + .11,
    rendered: -1,
  }));
  const clamp = gsap.utils.clamp(0, 1);
  const ease = gsap.parseEase("power2.out");
  const playhead = { position: 0 };
  function render() {
    for (const state of items) {
      const { item, media, kind, first, last } = state;
      const progress = clamp((playhead.position - first) / (last - first));
      if (state.rendered === progress) continue;
      state.rendered = progress;
      const remaining = 1 - ease(progress);
      item.style.opacity = String(1 - remaining);
      item.style.transform = remaining ? `translateY(${remaining * (desktop ? 16 : 8)}px)` : "";
      if (desktop) for (const flap of state.flaps) flap.style.transform = remaining ? `rotateY(${remaining * -66}deg)` : "";
      const print = state.wrap ?? state.seal;
      if (desktop && print) {
        const reveal = clamp((progress - .48) / .45);
        print.style.opacity = String(1 - reveal);
        for (const face of state.faces) face.style.opacity = String(reveal);
        for (const [index, segment] of state.segments.entries()) {
          segment.style.transform = `rotateY(${(index - 1) * ease(progress) * 64}deg)`;
        }
      }
      if (!desktop || !remaining) {
        media.style.transform = "";
        continue;
      }
      switch (kind) {
        case "standee":
          media.style.transform = `rotateX(${remaining * 68}deg)`;
          break;
        case "poster":
        case "sticker":
        case "card":
          media.style.transform = `rotate3d(1, -1, 0, ${remaining * 13}deg)`;
          break;
      }
    }
  }
  render();
  timeline.to(playhead, { position: 1, duration: 1, ease: "none", onUpdate: render }, start);
  return () => {
    for (const { item, media, flaps, seal, wrap, segments, faces } of items) {
      item.style.removeProperty("opacity");
      item.style.removeProperty("transform");
      media.style.removeProperty("transform");
      for (const flap of flaps) flap.style.removeProperty("transform");
      wrap?.style.removeProperty("opacity");
      seal?.style.removeProperty("opacity");
      for (const segment of segments) segment.style.removeProperty("transform");
      for (const face of faces) face.style.removeProperty("opacity");
    }
  };
}

export function prepareCraft(root: HTMLElement, desktop: boolean) {
  const section = root.querySelector<HTMLElement>(".sn-craft");
  if (!section) return;
  section.dataset.motion = desktop ? "desktop" : "mobile";
  const scenes = [...section.querySelectorAll<HTMLElement>(".sn-craft-scene")];
  const panels = scenes.map(scene => scene.querySelector(".sn-craft-sheet") && !scene.hasAttribute("data-assembly")
    ? buildPanels(scene, desktop) : undefined);
  const assemblyDisposers: (() => void)[] = [];
  const count = section.querySelector(".sn-craft-count span")!;
  const predecode = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      predecode.unobserve(target);
      for (const image of target.querySelectorAll<HTMLImageElement>("img")) {
        if (!desktop && image.hasAttribute("data-craft-desktop-only")) continue;
        image.loading = "eager";
        void image.decode().catch(() => {});
      }
    }
  }, { rootMargin: "125% 0px" });
  for (const scene of scenes) {
    if (scene.hasAttribute("data-collage") || scene.dataset.family === "portrait" || scene.dataset.family === "phone") predecode.observe(scene);
  }

  function animateFamily(timeline: gsap.core.Timeline, scene: HTMLElement, index: number, start: number) {
    const frame = scene.querySelector<HTMLElement>(".sn-craft-family-frame");
    if (frame) {
      timeline.fromTo(frame, { opacity: .55, y: 16 }, {
        opacity: 1, y: 0, duration: .36, ease: "power2.out",
      }, start + .34);
    } else {
      const primary = gsap.timeline({ paused: true });
      animateScene(primary, scene, index, 0);
      addFamilyPrimary(timeline, primary, desktop, start);
      assemblyDisposers.push(() => primary.kill());
    }
    assemblyDisposers.push(animateFamilyItems(timeline, scene, desktop, start));
  }

  function animateScene(timeline: gsap.core.Timeline, scene: HTMLElement, index: number, start: number) {
    const { fold, image, arms, shades, wrap } = panels[index]!;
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
        .set(sheet, { boxShadow: "none" }, start + .39);
      if (wrap) timeline.to(image, { autoAlpha: 0, duration: .08, ease: "none" }, start + .39);
      else timeline.set(image, { visibility: "hidden" }, start + .39);
      arms.forEach(({ hinge, rotation, angle }) => timeline.to(hinge, {
        [rotation]: angle, duration: .25, ease: "power1.inOut",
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
    const starts: number[] = [];
    let duration = 0;
    gsap.set(scenes.slice(1), { autoAlpha: 0, x: 44 });
    scenes.forEach((scene, index) => {
      const start = duration;
      const assembly = scene.hasAttribute("data-assembly");
      const span = assembly ? 1.25 : 1;
      starts.push(start);
      duration += span;
      if (index) {
        const previous = scenes[index - 1];
        timeline.to(previous, { autoAlpha: 0, x: -48, scale: .92, duration: .1 }, start)
          .to(scene, { autoAlpha: 1, x: 0, duration: .11, ease: "power2.out" }, start);
      }
      if (assembly) assemblyDisposers.push(addAssembly(timeline, scene, desktop, start, span));
      else if (scene.hasAttribute("data-family")) animateFamily(timeline, scene, index, start);
      else animateScene(timeline, scene, index, start);
    });
    let active = 0;
    timeline.eventCallback("onUpdate", () => {
      const index = starts.findLastIndex(start => start <= timeline.time());
      if (active === index) return;
      active = index;
      count.textContent = String(index + 1).padStart(2, "0");
    });
    const updateHeader = ({ isActive }: ScrollTrigger) => {
      const state = isActive ? "pinned" : "free";
      if (root.dataset.craftHeader === state) return;
      root.dataset.craftHeader = state;
      root.dispatchEvent(new Event("site-next:header"));
    };
    ScrollTrigger.create({
      animation: timeline, trigger: section, start: "top top",
      end: () => "+=" + duration * innerHeight * .8, scrub: .35, pin: true, anticipatePin: 1,
      onToggle: updateHeader, onRefresh: updateHeader,
    });
  } else {
    scenes.forEach((scene, index) => {
      const assembly = scene.hasAttribute("data-assembly");
      const timeline = gsap.timeline({ scrollTrigger: {
        trigger: scene, start: assembly ? "top 10%" : scene.hasAttribute("data-family") ? "top 59%" : "top 66%",
        end: () => "+=" + Math.round(innerHeight * (assembly ? .92 : .6)), scrub: .3,
        pin: assembly,
      } });
      if (assembly) assemblyDisposers.push(addAssembly(timeline, scene, desktop, 0, 1));
      else if (scene.hasAttribute("data-family")) animateFamily(timeline, scene, index, 0);
      else animateScene(timeline, scene, index, 0);
    });
  }

  return () => {
    predecode.disconnect();
    panels.forEach(panel => panel?.dispose());
    assemblyDisposers.forEach(dispose => dispose());
    delete section.dataset.motion;
    delete root.dataset.craftHeader;
    root.dispatchEvent(new Event("site-next:header"));
    count.textContent = "01";
  };
}
