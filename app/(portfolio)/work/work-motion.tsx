"use client";

import { useEffect, useRef } from "react";

export function WorkMotion() {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = marker.current?.closest<HTMLElement>(".sn-work");
    if (!root) return;
    const pictures = [...root.querySelectorAll<HTMLPictureElement>("picture[data-deferred]")];
    const loadPictures = ({ rootMargin }: IntersectionObserverInit) => {
      const observer = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          for (const source of target.querySelectorAll("source")) source.srcset = source.dataset.srcset!;
          const image = target.querySelector("img")!;
          image.src = image.dataset.src!;
          target.removeAttribute("data-deferred");
          observer.unobserve(target);
        }
      }, { rootMargin });
      pictures.filter(picture => picture.hasAttribute("data-deferred")).forEach(picture => observer.observe(picture));
      return observer;
    };
    let pictureObserver = loadPictures({});
    const prefetchNearViewport = () => {
      pictureObserver.disconnect();
      pictureObserver = loadPictures({ rootMargin: "650px 0px" });
    };
    window.addEventListener("scroll", prefetchNearViewport, { once: true, passive: true });
    const videos = [...root.querySelectorAll<HTMLVideoElement>(".sn-work-figure video")];
    const visible = new Set<HTMLVideoElement>();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const syncVideo = (video: HTMLVideoElement) => {
      if (!visible.has(video) || document.hidden) video.pause();
      else if (!reduced.matches) void video.play().catch(() => {});
    };
    const videoObserver = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        const video = target as HTMLVideoElement;
        if (isIntersecting) visible.add(video);
        else visible.delete(video);
        syncVideo(video);
      }
    });
    if (videos.length) {
      videos.forEach(video => videoObserver.observe(video));
      document.addEventListener("visibilitychange", syncVideos);
    }
    function syncVideos() { videos.forEach(syncVideo); }

    let disposed = false;
    let motionRevision = 0;
    let cleanupMotion: (() => void) | undefined;

    async function setupMotion(revision: number) {
      const { attachWorkMotion } = await import("./animate-work");
      if (!disposed && revision === motionRevision && !reduced.matches) cleanupMotion = attachWorkMotion(root!);
    }

    function updatePreference() {
      const revision = ++motionRevision;
      cleanupMotion?.();
      cleanupMotion = undefined;
      if (reduced.matches) videos.forEach(video => video.pause());
      else {
        syncVideos();
        void setupMotion(revision);
      }
    }

    reduced.addEventListener("change", updatePreference);
    if (!reduced.matches) void setupMotion(motionRevision);

    return () => {
      disposed = true;
      cleanupMotion?.();
      window.removeEventListener("scroll", prefetchNearViewport);
      pictureObserver.disconnect();
      videoObserver.disconnect();
      videos.forEach(video => video.pause());
      document.removeEventListener("visibilitychange", syncVideos);
      reduced.removeEventListener("change", updatePreference);
    };
  }, []);

  return <span ref={marker} hidden />;
}
