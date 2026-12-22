"use client";

import { useEffect, useRef } from "react";

export function BrandlicPointer() {
  const pointer = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = pointer.current;
    const text = label.current;
    const site = element?.parentElement;
    if (!element || !text || !site) return;

    const desktop = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let frame = 0;
    let tracking = false;
    let x = 0;
    let y = 0;
    let targetX = 0;
    let targetY = 0;

    const hide = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      tracking = false;
      delete site.dataset.blPointer;
      delete element.dataset.visible;
    };

    const render = () => {
      const deltaX = targetX - x;
      const deltaY = targetY - y;
      const moving = Math.abs(deltaX) + Math.abs(deltaY) > 0.5;
      x = moving ? x + deltaX * 0.18 : targetX;
      y = moving ? y + deltaY * 0.18 : targetY;
      element.style.transform = "translate3d(" + x + "px, " + y + "px, 0)";
      frame = moving ? requestAnimationFrame(render) : 0;
    };

    const move = (event: PointerEvent) => {
      const target = event.target;
      if (!desktop.matches || event.pointerType === "touch" || !(target instanceof Element) ||
        !site.contains(target) || target.closest("dialog, .ed-enlarge, input, textarea, select, [contenteditable]")) {
        hide();
        return;
      }
      const action = target.closest<HTMLElement>("[data-brandlic-cursor]")?.dataset.brandlicCursor ?? "";
      if (text.textContent !== action) text.textContent = action;
      element.dataset.action = action ? "true" : "false";
      targetX = event.clientX;
      targetY = event.clientY;
      if (!tracking) {
        x = targetX;
        y = targetY;
        tracking = true;
        site.dataset.blPointer = "true";
        element.dataset.visible = "true";
      }
      if (!frame) frame = requestAnimationFrame(render);
    };

    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", hide);
    document.addEventListener("keydown", hide);
    window.addEventListener("blur", hide);
    desktop.addEventListener("change", hide);
    return () => {
      hide();
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", hide);
      document.removeEventListener("keydown", hide);
      window.removeEventListener("blur", hide);
      desktop.removeEventListener("change", hide);
    };
  }, []);

  return <div className="bl-pointer" ref={pointer} aria-hidden="true"><span ref={label} /></div>;
}
