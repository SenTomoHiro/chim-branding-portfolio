import type { CSSProperties } from "react";
import { assetPath } from "@/lib/site-path";

type Variant = {
  width: number;
  avif: string;
  webp: string;
  avifBytes: number;
  webpBytes: number;
};
export type WorkImage = {
  width: number;
  height: number;
  variants: Variant[];
  animatedSrc?: string;
};

export function WorkPicture({ image, alt, role, paired = false }: {
  image: WorkImage;
  alt: string;
  role: "cover" | "body" | "related";
  paired?: boolean;
}) {
  const { width, height } = image;
  const variants = role === "related" ? image.variants.filter(variant => variant.width <= 1080) : image.variants;
  const maxWidth = width / 2;
  const maxHeight = height / 2;
  const first = role === "cover";
  const coverQuery = `(max-width: ${maxWidth}px) and (max-height: ${maxHeight}px)`;
  const viewportWidth = "calc(100vw - 2 * clamp(28px, 4.7vw, 90px))";
  const columnWidth = paired ? `calc((${viewportWidth} - clamp(14px, 2.6vw, 40px)) / 2)` : viewportWidth;
  const sizes = first
    ? `${coverQuery} max(100vw, ${100 * width / height}dvh), min(100vw, ${maxWidth}px, ${100 * width / height}dvh)`
    : role === "related" ? "(max-width: 639px) 90vw, (max-width: 1023px) 45vw, min(30vw, 500px)"
    : `(max-width: 767px) min(calc(100vw - 48px), ${maxWidth}px), min(${columnWidth}, ${maxWidth}px, 1480px)`;

  const srcSet = (format: "avif" | "webp") => {
    // Keep the largest initial request inside the detail page transfer budget,
    // including browsers that select a high-DPR WebP.
    const limit = first ? 240_000 : 230_000;
    const eligible = variants.filter(variant => variant[`${format}Bytes`] <= limit);
    return (eligible.length ? eligible : variants.slice(0, 1))
      .map(variant => `${assetPath(variant[format])} ${variant.width}w`).join(", ");
  };

  const avif = srcSet("avif");
  const webp = srcSet("webp");
  const fallback = assetPath(image.animatedSrc ?? variants[0].webp);
  const posterMedia = image.animatedSrc ? "(prefers-reduced-motion: reduce)" : undefined;
  const body = role === "body";
  const picture = (deferred: boolean) => <picture
    data-deferred={deferred ? "" : undefined}
    style={body ? undefined : { "--source-cap": `${maxWidth}px` } as CSSProperties}>
    <source type="image/avif" media={posterMedia} srcSet={deferred ? undefined : avif} data-srcset={deferred ? avif : undefined} sizes={sizes} />
    <source type="image/webp" media={posterMedia} srcSet={deferred ? undefined : webp} data-srcset={deferred ? webp : undefined} sizes={sizes} />
    <img src={deferred ? undefined : fallback} data-src={deferred ? fallback : undefined} alt={alt} width={width} height={height}
      loading={first || deferred ? "eager" : "lazy"} fetchPriority={first ? "high" : "low"} decoding="async" />
  </picture>;

  if (body) return <>
    {picture(true)}
    <noscript>{picture(false)}</noscript>
  </>;
  return <>
    {first && <style>{`@media ${coverQuery} { .sn-work-cover img { object-fit: cover; } }`}</style>}
    {picture(false)}
  </>;
}
