import slots from "@/data/video.json";

type VideoUse = "home-hero" | "home-hero-fallback" | "work-transition"
  | `home-service-${"01" | "02" | "03" | "04"}`;

type VideoPoster = {
  avif1280: string;
  avif640: string;
  webp1280: string;
  webp640: string;
};

export type VideoSlot = {
  slot: string;
  mp4: string | null;
  webm: string | null;
  poster: VideoPoster | { background: string };
  mobileMp4: string | null;
  mobileWebm: string | null;
  loop: boolean;
  holdLastFrame: boolean;
  fallbackOnly: boolean;
  pending: boolean;
};

export function videoFor(use: VideoUse): VideoSlot {
  const slot = slots.find(entry => entry.uses.includes(use));
  if (!slot) throw new Error(`No video slot mapped to ${use}`);
  return slot;
}
