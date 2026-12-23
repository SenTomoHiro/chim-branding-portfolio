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

const wideSizes = "(max-width: 767px) calc(100vw - 32px), (max-width: 1199px) calc(100vw - 48px), min(calc(100vw - 80px), 1360px)";

export function WorkPicture({ image, alt, role, paired = false, sizes, poster }: {
  poster?: string;
  image: WorkImage;
  alt: string;
  role: "cover" | "body" | "related";
  paired?: boolean;
  sizes?: string;
}) {
  if (poster) {
    const large = role === "cover";
    return <picture><img src={poster} alt={alt} width={large ? 1440 : 1080} height={large ? 810 : 720}
      loading={large ? "eager" : "lazy"} fetchPriority={large ? "high" : undefined} decoding="async" /></picture>;
  }
  const { width, height, variants } = image;
  const first = role === "cover";
  const displaySizes = sizes ?? (role === "related"
    ? "(max-width: 767px) calc(100vw - 32px), min(32vw, 438px)"
    : paired
      ? "(max-width: 767px) calc(100vw - 32px), min(calc(50vw - 36px), 668px)"
      : wideSizes);

  const srcSet = (format: "avif" | "webp") => {
    const limit = first ? 240_000 : 230_000;
    const eligible = variants.filter(variant => variant[`${format}Bytes`] <= limit);
    return (eligible.length ? eligible : variants.slice(0, 1))
      .map(variant => `${assetPath(variant[format])} ${variant.width}w`).join(", ");
  };

  const posterMedia = image.animatedSrc ? "(prefers-reduced-motion: reduce)" : undefined;
  return <picture>
    <source type="image/avif" media={posterMedia} srcSet={srcSet("avif")} sizes={displaySizes} />
    <source type="image/webp" media={posterMedia} srcSet={srcSet("webp")} sizes={displaySizes} />
    <img src={assetPath(image.animatedSrc ?? variants[0].webp)} alt={alt} width={width} height={height}
      loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} decoding="async" />
  </picture>;
}
