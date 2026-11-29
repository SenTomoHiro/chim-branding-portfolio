import type { CSSProperties } from "react";
import scenes from "@/data/craft.json";
import { assetPath } from "@/lib/site-path";
import type { Plate } from "../corridor";
import "./craft.css";
import { craftTitle, craftDescription } from "./copy";

type Fold = { axis: string; lines: number[]; bottom?: number; wrapBounds?: number[] };
type CraftScene = {
  caseId: string; title: string; material: string; drawing: string; drawingDieline?: string;
  photo: string; fold: Fold; href: string;
};
const craftScenes: CraftScene[] = scenes;

function CraftPicture({ image, alt, sizes }: { image: Plate; alt: string; sizes: string }) {
  const srcSet = (format: "avif" | "webp") => image.variants
    .map(variant => assetPath(variant[format]) + " " + variant.width + "w").join(", ");
  return <picture>
    <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
    <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
    <img src={assetPath(image.variants[0].webp)} alt={alt} width={image.width} height={image.height}
      loading="lazy" fetchPriority="low" decoding="async" />
  </picture>;
}

function PrintMarks({ image, fold, index }: { image: Plate; fold: Fold; index: number }) {
  // Decorative dimensions share a scale, so their proportions match the sheet.
  const width = 500;
  const height = width * image.height / image.width;
  const bottom = height + 28;
  const left = -21;
  const vertical = fold.axis === "x";
  const wrap = fold.wrapBounds;
  const bottomFold = fold.bottom;
  const bleedMask = "sn-craft-bleed-" + index;
  return <svg className="sn-craft-marks" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth=".9">
      {[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y], i) => {
        const cx = x + (i % 2 ? 10 : -10);
        const cy = y + (i < 2 ? -10 : 10);
        return <path key={i} pathLength="1" d={`M${cx - 6} ${cy}h12 M${cx} ${cy - 6}v12`} />;
      })}
      <defs>
        <mask id={bleedMask} style={{ maskType: "alpha" }}>
          <path strokeWidth="4" pathLength="1" d={`M3 3 H${width - 3} V${height - 3} H3 Z`} />
        </mask>
      </defs>
      <rect x="3" y="3" width={width - 6} height={height - 6} strokeDasharray="4 3" mask={`url(#${bleedMask})`} />
      <path pathLength="1" d={`M0 ${bottom - 4}v8 M0 ${bottom}H${width} M${width} ${bottom - 4}v8`} />
      <path pathLength="1" d={`M${left - 4} 0h8 M${left} 0V${height} M${left - 4} ${height}h8`} />
      {fold.lines.map(position => <path key={position} pathLength="1"
        d={vertical ? `M${position * width} -4v-11` : `M${width + 4} ${position * height}h11`} />)}
      {bottomFold !== undefined && <path pathLength="1" d={`M${width + 4} ${bottomFold * height}h11`} />}
      {wrap && <path pathLength="1" d={`M${wrap[0] * width} -7H${wrap[2] * width}m-5 -4 5 4-5 4`} />}
    </g>
    <g className="sn-craft-mark-type" fill="currentColor">
      <text x={width / 2} y={bottom + 11} textAnchor="middle">120 mm</text>
      <text x={left - 6} y={height / 2} textAnchor="middle" transform={`rotate(-90 ${left - 6} ${height / 2})`}>
        {Math.round(120 * height / width)} mm
      </text>
      <text x={width} y="-11" textAnchor="end">BLEED 3 mm</text>
      {fold.lines.length > 0 && (vertical
        ? <text x={fold.lines[0] * width} y="-19" textAnchor="middle">FOLD</text>
        : <text x={width + 14} y={fold.lines[0] * height - 4} textAnchor="end">FOLD</text>)}
      {bottomFold !== undefined && <text x={width + 14} y={bottomFold * height - 4} textAnchor="end">FOLD</text>}
      {wrap && <text x={width / 2} y="-17" textAnchor="middle">WRAP</text>}
      {["#009bc9", "#e4007f", "#e7c339", "var(--ink)"].map((color, i) =>
        <rect key={color} fill={color} x={2 + i * 12} y="-15" width="10" height="6" />)}
    </g>
  </svg>;
}

export function Craft({ manifest }: { manifest: Record<string, Plate> }) {
  if (!craftScenes.length) return null;
  return <section id="craft" className="sn-craft" aria-labelledby="craft-title" lang="zh-CN">
    <header className="sn-craft-heading">
      <div>
        <h2 id="craft-title">{craftTitle}</h2>
        <p>{craftDescription}</p>
      </div>
      <span className="sn-craft-count" aria-hidden="true">
        <span>01</span> / {String(craftScenes.length).padStart(2, "0")}
      </span>
    </header>
    <div className="sn-craft-deck">
      {craftScenes.map((scene, index) => {
        const { drawing, drawingDieline, photo, ...details } = scene;
        const sheet = manifest[drawing];
        const product = manifest[photo];
        const dieline = drawingDieline ? manifest[drawingDieline] : undefined;
        if (!sheet?.variants.length || !product?.variants.length || (drawingDieline && !dieline?.variants.length)) {
          throw new Error("Missing craft images for " + details.caseId);
        }
        const sizes = (image: Plate) => `(min-width: 1024px) min(60vw, ${image.width / 2}px), min(82vw, ${image.width / 2}px)`;
        const sharedSize = details.caseId === "N004";
        const sizeStyle = (image: Plate): CSSProperties => ({
          "--image-cap": `${(sharedSize ? Math.min(sheet.width, product.width) : image.width) / 2}px`,
          "--image-ratio": sharedSize ? Math.min(sheet.width / sheet.height, product.width / product.height) : image.width / image.height,
        } as CSSProperties);
        return <article key={index} className="sn-craft-scene" data-case={details.caseId}
          data-axis={details.fold.axis} data-lines={details.fold.lines.join(",")}
          data-bottom={details.fold.bottom} data-wrap-bounds={details.fold.wrapBounds?.join(",")}>
          <div className="sn-craft-visuals">
            <figure className="sn-craft-drawing">
              <div className="sn-craft-sheet" style={sizeStyle(sheet)}>
                <CraftPicture image={sheet} alt={`${details.title} · ${details.material}图纸`} sizes={sizes(sheet)} />
                {dieline && <div className="sn-craft-dieline" aria-hidden="true">
                  <CraftPicture image={dieline} alt="" sizes={sizes(sheet)} />
                </div>}
                <div className="sn-craft-fold" aria-hidden="true" />
                <PrintMarks image={sheet} fold={details.fold} index={index} />
              </div>
              <figcaption>图纸</figcaption>
            </figure>
            <figure className="sn-craft-photo">
              <div className="sn-craft-product" style={sizeStyle(product)}>
                <CraftPicture image={product} alt={`${details.title} · ${details.material}成品`} sizes={sizes(product)} />
              </div>
              <figcaption>实物</figcaption>
            </figure>
          </div>
          <div className="sn-craft-meta">
            <p>{details.material}</p>
            <h3>{details.title}</h3>
            <a href={assetPath(details.href)} aria-label={`查看案例：${details.title}`}>查看案例 <span aria-hidden="true">↗</span></a>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
