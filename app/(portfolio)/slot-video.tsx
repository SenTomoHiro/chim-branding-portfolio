"use client";

import { useEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/site-path";
import type { VideoSlot } from "./video-slots";

const activeVideos = new Set<HTMLVideoElement>();
const playback = new EventTarget();
const maxPlaying = 2;
const serviceVideos = new Map<HTMLVideoElement, () => void>();
let selectedService: HTMLVideoElement | undefined;
let serviceScrollFrame = 0;

function scheduleServiceSelection() {
  if (serviceScrollFrame) return;
  serviceScrollFrame = requestAnimationFrame(() => {
    serviceScrollFrame = 0;
    const focus = window.innerHeight / 2;
    let closest: HTMLVideoElement | undefined;
    let distance = Infinity;
    for (const video of serviceVideos.keys()) {
      const { top, bottom } = video.getBoundingClientRect();
      if (bottom <= 0 || top >= window.innerHeight) continue;
      const row = video.closest("a");
      const pointing = row?.matches(":focus-visible") || (matchMedia("(hover: hover)").matches && row?.matches(":hover"));
      const offset = pointing ? -1 : Math.abs((top + bottom) / 2 - focus);
      if (offset >= distance) continue;
      closest = video;
      distance = offset;
    }
    if (closest === selectedService) return;
    const previous = selectedService;
    selectedService = closest;
    if (previous) serviceVideos.get(previous)?.();
    if (closest) serviceVideos.get(closest)?.();
  });
}

function observeService(video: HTMLVideoElement, sync: () => void) {
  if (!serviceVideos.size) {
    window.addEventListener("scroll", scheduleServiceSelection, { passive: true });
    window.addEventListener("resize", scheduleServiceSelection);
  }
  const row = video.closest("a");
  const events = ["pointerenter", "pointerleave", "focusin", "focusout"];
  for (const name of events) row?.addEventListener(name, scheduleServiceSelection);
  serviceVideos.set(video, sync);
  scheduleServiceSelection();
  return () => {
    for (const name of events) row?.removeEventListener(name, scheduleServiceSelection);
    serviceVideos.delete(video);
    if (serviceVideos.size) {
      scheduleServiceSelection();
    } else {
      window.removeEventListener("scroll", scheduleServiceSelection);
      window.removeEventListener("resize", scheduleServiceSelection);
      cancelAnimationFrame(serviceScrollFrame);
      serviceScrollFrame = 0;
      selectedService = undefined;
    }
  };
}

function releasePlayback(video: HTMLVideoElement) {
  if (activeVideos.delete(video)) queueMicrotask(() => playback.dispatchEvent(new Event("available")));
}

export function SlotVideo({ slot, fallback, poster, language, serviceRow = false, resolved = false }: {
  slot: VideoSlot;
  fallback?: VideoSlot;
  poster?: string;
  language?: "zh" | "en";
  serviceRow?: boolean;
  resolved?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const toggle = useRef<() => void>(null);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const video: HTMLVideoElement = element;

    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const dataPreference = (navigator as Navigator & {
      connection?: EventTarget & { saveData?: boolean };
    }).connection;
    const posterOnly = () => reduce.matches || dataPreference?.saveData === true;
    let inView = false;
    let loaded = false;
    let intent = true;
    let finished = false;
    let current: VideoSlot = slot;
    let candidates: { slot: VideoSlot; path: string }[] = [];
    let next = 0;
    let needsSource = true;
    let autoplayDenied = false;
    let firstFrame: number | undefined;
    let paintFrame = 0;

    function clearFrame() {
      if (firstFrame !== undefined) video.cancelVideoFrameCallback(firstFrame);
      cancelAnimationFrame(paintFrame);
      firstFrame = undefined;
      delete video.dataset.frame;
      video.parentElement?.removeAttribute("data-video-frame");
    }

    const selected = () => !serviceRow || selectedService === video;
    const visible = () => loaded && inView && selected() && !document.hidden && !posterOnly();
    const hasPlaybackSpace = () => activeVideos.has(video) || activeVideos.size < maxPlaying;

    function playWhenVisible() {
      if (!visible() || !intent || finished || !video.hasAttribute("src")) {
        video.pause();
        releasePlayback(video);
      } else if (video.paused && !autoplayDenied && hasPlaybackSpace()) {
        activeVideos.add(video);
        const source = video.src;
        video.muted = true;
        void video.play().catch(() => {
          if (!video.paused || video.src !== source) return;
          autoplayDenied = visible() && intent;
          releasePlayback(video);
        });
      }
    }

    function chooseSource() {
      clearFrame();
      needsSource = false;
      autoplayDenied = false;
      const source = candidates[next++];
      setHeld(!source);
      if (!source) {
        video.removeAttribute("src");
        video.load();
        return;
      }
      current = source.slot;
      video.loop = current.loop;
      video.src = resolved ? source.path : assetPath(source.path);
    }

    function sync() {
      // Keeping several loaded service players in view halves the browser's frame cadence.
      if ((posterOnly() || !selected()) && candidates.length) {
        clearFrame();
        candidates = [];
        next = 0;
        needsSource = true;
        finished = false;
        setHeld(false);
        video.removeAttribute("src");
        video.load();
      }
      if (visible() && !candidates.length) {
        const mobile = matchMedia("(max-width: 767.98px)").matches;
        candidates = [slot, fallback].flatMap(item => {
          if (!item || item.pending) return [];
          const files = mobile ? [item.mobileMp4, item.mobileWebm] : [item.mp4, item.webm];
          return files.flatMap(path => path ? [{ slot: item, path }] : []);
        });
      }
      if (visible() && intent && needsSource && hasPlaybackSpace()) chooseSource();
      playWhenVisible();
    }

    function showFirstFrame() {
      setPlaying(!video.paused);
      if (video.dataset.frame || firstFrame !== undefined || paintFrame) return;
      const reveal = () => {
        firstFrame = undefined;
        paintFrame = 0;
        if (!posterOnly() && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          video.dataset.frame = "true";
          video.parentElement?.setAttribute("data-video-frame", "");
        }
      };
      if (typeof video.requestVideoFrameCallback === "function") {
        firstFrame = video.requestVideoFrameCallback(reveal);
      } else {
        paintFrame = requestAnimationFrame(reveal);
      }
    }

    function onEnded() {
      setPlaying(false);
      finished = current.holdLastFrame;
      setHeld(finished);
      releasePlayback(video);
    }

    function onLoad() {
      // The first screen keeps its existing poster paint ahead of media transfer.
      loadTimer = window.setTimeout(() => {
        loadFrame = requestAnimationFrame(() => {
          loaded = true;
          sync();
        });
      }, poster ? 250 : 0);
    }

    toggle.current = () => {
      intent = video.paused;
      autoplayDenied = false;
      sync();
    };
    const control = new AbortController();
    const { signal } = control;
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio > 0;
      if (serviceRow) scheduleServiceSelection();
      sync();
    });
    observer.observe(video);
    const stopServiceSelection = serviceRow ? observeService(video, sync) : undefined;
    document.addEventListener("visibilitychange", sync, { signal });
    reduce.addEventListener("change", sync, { signal });
    dataPreference?.addEventListener("change", sync, { signal });
    playback.addEventListener("available", sync, { signal });
    video.addEventListener("error", () => {
      needsSource = true;
      sync();
    }, { signal });
    video.addEventListener("playing", showFirstFrame, { signal });
    video.addEventListener("pause", () => setPlaying(false), { signal });
    video.addEventListener("ended", onEnded, { signal });
    let loadFrame = 0;
    let loadTimer = 0;
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true, signal });
    return () => {
      control.abort();
      observer.disconnect();
      stopServiceSelection?.();
      cancelAnimationFrame(loadFrame);
      clearTimeout(loadTimer);
      clearFrame();
      toggle.current = null;
      video.pause();
      releasePlayback(video);
      if (video.getAttribute("src")) {
        video.removeAttribute("src");
        video.load();
      }
    };
  }, [slot, fallback, poster, serviceRow, resolved]);

  if (slot.pending || (slot.fallbackOnly && !serviceRow)) return null;
  const label = language === "en" ? (playing ? "Pause film" : "Play film") : (playing ? "暂停短片" : "播放短片");
  return <>
    <video ref={ref} poster={poster} loop={slot.loop} muted playsInline preload="metadata" aria-hidden="true"
      {...{ "webkit-playsinline": "", "x5-playsinline": "" }} />
    {language && !held && <button className="sn-play" type="button" onClick={() => toggle.current?.()}
      aria-pressed={playing} aria-label={label}><i aria-hidden="true" /></button>}
  </>;
}
