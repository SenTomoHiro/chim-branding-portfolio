import type { CSSProperties } from "react";
import scenes from "@/data/craft.json";
import { workPath } from "../work/paths";
import { assetPath } from "@/lib/site-path";
import type { Plate } from "../corridor";
import "./craft.css";
import { craftTitle, craftDescription, familyCraft, tatanCraft } from "./copy";

type Fold = { axis: string; lines: number[]; bottom?: number; wrapBounds?: number[]; printBounds?: number[] };
type CraftArt = {
  drawing: string;
  photo: string;
  wrap?: { bounds: number[]; target: number[]; corners?: string };
};
type CraftItem = CraftArt & {
  role: string; label: string; fold?: "scene" | Fold; scale: number; time: number[];
  source: string; variants?: CraftArt[];
};
type FamilyKind = "bag" | "box" | "cup" | "sleeve" | "sticker" | "poster" | "standee" | "phone" | "menu" | "frame" | "card";
type CollagePlacement = {
  x: number; y: number; w: number; rot: number; z: number;
  mobileX?: number; mobileY?: number; mobileW?: number; mobileRot?: number;
  photo?: string;
  role?: "feature";
};
type FamilyItem = {
  role: "primary" | "feature" | "aux";
  kind: FamilyKind;
  label: string;
  mobile: boolean;
  order: number;
  source: "photo" | "mockup" | "flat" | "screen";
  photo: string;
  mobilePhoto?: string;
  cutouts?: string[];
  cardStyle?: "inset" | "bleed";
  scale?: number;
  drawing?: string;
  fold?: "scene" | Fold;
  desktopSlot?: number;
  mobileSlot?: number;
  time?: number[];
  variants?: { photo: string }[];
  collage?: CollagePlacement;
};
type CraftScene = {
  caseId: string; title: string; material: string; drawing: string; drawingDieline?: string;
  photo: string; fold: Fold; href: string; items?: CraftItem[] | FamilyItem[];
  familyLayout?: "wide" | "portrait" | "phone";
  collage?: { tapeOrder: number; dimension: string };
};
const craftScenes = scenes as CraftScene[];

function CraftPicture({ image, mobileImage = image, alt, sizes, mobileCap, desktopOnly }: {
  image: Plate; mobileImage?: Plate; alt: string; sizes: string; mobileCap?: boolean; desktopOnly?: boolean;
}) {
  const srcSet = (format: "avif" | "webp", plate = image, cap = Infinity) => plate.variants.filter(variant => variant.width <= cap)
    .map(variant => assetPath(variant[format]) + " " + variant.width + "w").join(", ");
  const desktopMedia = desktopOnly ? "(min-width: 1024px)" : undefined;
  return <picture>
    {mobileCap && !desktopOnly && <>
      <source media="(max-width: 1023.98px)" type="image/avif" srcSet={srcSet("avif", mobileImage, 640)} sizes={sizes} />
      <source media="(max-width: 1023.98px)" type="image/webp" srcSet={srcSet("webp", mobileImage, 640)} sizes={sizes} />
    </>}
    <source media={desktopMedia} type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
    <source media={desktopMedia} type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
    <img src={desktopOnly ? undefined : assetPath(image.variants[0].webp)} alt={alt} width={image.width} height={image.height}
      data-craft-desktop-only={desktopOnly || undefined}
      loading="lazy" fetchPriority="low" decoding="async" />
  </picture>;
}

function FamilyLayer({ name, manifest, sizes, desktopOnly, alt = "" }: {
  name: string; manifest: Record<string, Plate>; sizes: string; desktopOnly?: boolean; alt?: string;
}) {
  return <CraftPicture image={manifest[name]} alt={alt} sizes={sizes} mobileCap desktopOnly={desktopOnly} />;
}

function FamilyPhone({ item, manifest }: { item: FamilyItem; manifest: Record<string, Plate> }) {
  const shell = "site-next/sources/craft/family-phone-";
  const mask = assetPath(manifest[shell + "mask.webp"].variants[0].webp);
  const desktopOnly = !item.mobile;
  return <div className="sn-craft-family-phone" style={{ "--family-phone-mask": `url("${mask}")` } as CSSProperties}>
    <div className="sn-craft-family-phone-body">
      <FamilyLayer name={shell + "body.webp"} manifest={manifest} sizes="210px" desktopOnly={desktopOnly} />
    </div>
    <div className="sn-craft-family-phone-mask">
      <FamilyLayer name={item.photo} manifest={manifest} sizes="120px" desktopOnly={desktopOnly} alt={item.label} />
    </div>
    <FamilyLayer name={shell + "island.webp"} manifest={manifest} sizes="150px" desktopOnly={desktopOnly} />
  </div>;
}

function FamilyFrame({ item, manifest }: { item: FamilyItem; manifest: Record<string, Plate> }) {
  const sizes = "(min-width: 1024px) 420px, 205px";
  return <div className="sn-craft-family-frame">
    <div className="sn-craft-family-frame-inlay">
      <FamilyLayer name={item.photo} manifest={manifest} sizes={sizes} alt={item.label} />
    </div>
    <FamilyLayer name="site-next/sources/craft/family-frame-body.webp" manifest={manifest} sizes={sizes} />
    <div className="sn-craft-family-frame-inlay">
      <FamilyLayer name="site-next/sources/craft/family-frame-glass.webp" manifest={manifest} sizes={sizes} />
    </div>
  </div>;
}

function PrintMarks({ image, fold, index, cuesOnly }: { image: Plate; fold: Fold; index: number; cuesOnly?: boolean }) {
  // Decorative dimensions share a scale, so their proportions match the sheet.
  const width = 500;
  const height = width * image.height / image.width;
  const bottom = height + 28;
  const left = -21;
  const vertical = fold.axis === "x";
  const wrap = fold.wrapBounds;
  const bottomFold = fold.bottom;
  const bleedMask = "sn-craft-bleed-" + index;
  if (cuesOnly) return <svg className="sn-craft-marks" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
    {(wrap ? [(wrap[0] + wrap[2]) / 2] : fold.lines).map(position => {
      const x = position * width;
      return <g key={position}>
        <path pathLength="1" d={`M${x} -3v-9`} fill="none" stroke="currentColor" strokeWidth=".9" />
        <text className="sn-craft-mark-type" x={x} y="-16" fill="currentColor" textAnchor="middle">
          {wrap ? "WRAP" : "FOLD"}
        </text>
      </g>;
    })}
  </svg>;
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

function CraftAssembly({ scene, manifest }: { scene: CraftScene; manifest: Record<string, Plate> }) {
  const copy = scene.caseId === "N025" ? tatanCraft : { title: scene.title, description: scene.material };
  return <article className="sn-craft-scene sn-craft-assembly" data-case={scene.caseId} data-assembly="">
    <div className="sn-craft-stage">
      {(scene.items as CraftItem[]).map((item, index) => {
        const fold = item.fold === "scene" ? scene.fold : item.fold;
        const sizes = item.variants ? "160px" : item.role === "primary" ? "(min-width: 1024px) 550px, 340px" : "340px";
        return <section key={item.drawing} className="sn-craft-item" data-role={item.role}
          data-window={item.time.join(",")} data-slot={index}
          style={{ "--item-scale": item.scale } as CSSProperties}>
          <h4>{item.label}</h4>
          <div className="sn-craft-variants">
            {[item, ...(item.variants ?? [])].map(art => {
              const drawing = manifest[art.drawing];
              const photo = manifest[art.photo];
              if (!drawing?.variants.length || !photo?.variants.length) {
                throw new Error("Missing craft images for " + art.drawing);
              }
              return <div key={art.drawing} className="sn-craft-piece sn-craft-visuals"
                data-axis={fold?.axis} data-lines={fold?.lines.join(",")} data-bottom={fold?.bottom}
                data-print-bounds={fold?.printBounds?.join(",")}
                data-wrap-bounds={art.wrap?.bounds.join(",")} data-wrap-target={art.wrap?.target.join(",")}
                data-wrap-corners={art.wrap?.corners}>
                <figure className="sn-craft-drawing">
                  <div className="sn-craft-sheet" style={{
                    "--image-cap": drawing.width / 2 + "px", "--piece-ratio": drawing.width / drawing.height,
                  } as CSSProperties}>
                    <CraftPicture image={drawing} alt={item.label + " · 印刷图纸"} sizes={sizes} />
                    <div className="sn-craft-fold" aria-hidden="true" />
                  </div>
                </figure>
                <figure className="sn-craft-photo">
                  <div className="sn-craft-product" style={{
                    "--image-cap": photo.width / 2 + "px", "--piece-ratio": photo.width / photo.height,
                  } as CSSProperties}>
                    <CraftPicture image={photo} alt={item.label + " · 成品"} sizes={sizes} />
                  </div>
                </figure>
              </div>;
            })}
          </div>
        </section>;
      })}
    </div>
    <div className="sn-craft-meta">
      <p>{scene.title}</p>
      <h3>{copy.title}</h3>
      <p className="sn-craft-explainer">{copy.description}</p>
      <a href={assetPath(workPath(scene.caseId))} aria-label={`查看案例：${scene.title}`}>查看案例 <span aria-hidden="true">↗</span></a>
    </div>
  </article>;
}

function CraftVisuals({ scene, manifest, index, mobileCap, mobilePhoto, productPhoto }: {
  scene: CraftScene; manifest: Record<string, Plate>; index: number; mobileCap?: boolean; mobilePhoto?: string; productPhoto?: string;
}) {
  const { drawing, drawingDieline, photo, ...details } = scene;
  const sheet = manifest[drawing];
  const product = manifest[productPhoto ?? photo];
  const mobileProduct = mobilePhoto ? manifest[mobilePhoto] : undefined;
  const dieline = drawingDieline ? manifest[drawingDieline] : undefined;
  if (!sheet?.variants.length || !product?.variants.length ||
      (drawingDieline && !dieline?.variants.length) || (mobilePhoto && !mobileProduct?.variants.length)) {
    throw new Error("Missing craft images for " + details.caseId);
  }
  const sizes = (image: Plate) => `(min-width: 1024px) min(60vw, ${image.width / 2}px), min(82vw, ${image.width / 2}px)`;
  const sharedSize = details.caseId === "N004";
  const sizeStyle = (image: Plate): CSSProperties => ({
    "--image-cap": `${(sharedSize ? Math.min(sheet.width, product.width) : image.width) / 2}px`,
    "--image-ratio": sharedSize ? Math.min(sheet.width / sheet.height, product.width / product.height) : image.width / image.height,
  } as CSSProperties);
  return <div className="sn-craft-visuals">
    <figure className="sn-craft-drawing">
      <div className="sn-craft-sheet" style={sizeStyle(sheet)}>
        <CraftPicture image={sheet} alt={`${details.title} · ${details.material}图纸`} sizes={sizes(sheet)} mobileCap={mobileCap} />
        {dieline && <div className="sn-craft-dieline" aria-hidden="true">
          <CraftPicture image={dieline} alt="" sizes={sizes(sheet)} mobileCap={mobileCap} />
        </div>}
        <div className="sn-craft-fold" aria-hidden="true" />
        <PrintMarks image={sheet} fold={details.fold} index={index} cuesOnly={Boolean(scene.collage) || scene.familyLayout === "phone"} />
      </div>
      <figcaption>图纸</figcaption>
    </figure>
    <figure className="sn-craft-photo">
      <div className="sn-craft-product" data-mobile-cutout={mobilePhoto ? "" : undefined} style={sizeStyle(product)}>
        <CraftPicture image={product} mobileImage={mobileProduct} alt={`${details.title} · ${details.material}成品`}
          sizes={sizes(product)} mobileCap={mobileCap} />
      </div>
      <figcaption>实物</figcaption>
    </figure>
  </div>;
}

function collageStyle(placement?: CollagePlacement): CSSProperties {
  if (!placement) return {};
  const { x, y, w, rot, z, mobileX, mobileY, mobileW, mobileRot } = placement;
  return {
    "--collage-x": `${x}%`, "--collage-y": `${y}%`, "--collage-w": `${w}%`,
    "--collage-angle": `${rot}deg`, "--collage-z": z,
    "--collage-mobile-x": mobileX === undefined ? undefined : `${mobileX}%`,
    "--collage-mobile-y": mobileY === undefined ? undefined : `${mobileY}%`,
    "--collage-mobile-w": mobileW === undefined ? undefined : `${mobileW}%`,
    "--collage-mobile-angle": mobileRot === undefined ? undefined : `${mobileRot}deg`,
  } as CSSProperties;
}

function FamilyScene({ scene, manifest, index }: { scene: CraftScene; manifest: Record<string, Plate>; index: number }) {
  const items = [...scene.items as FamilyItem[]].sort((first, second) => first.order - second.order);
  const primary = items.find(item => item.role === "primary")!;
  const supportingItems = items.filter(item => item !== primary);
  const features = supportingItems.filter(item => item.role === "feature");
  const desktopItems = [...features, ...supportingItems.filter(item => item.role !== "feature")];
  const primaryScene = { ...scene, photo: primary.photo, drawing: primary.drawing ?? scene.drawing,
    fold: primary.fold && primary.fold !== "scene" ? primary.fold : scene.fold };
  const description = familyCraft[scene.caseId as keyof typeof familyCraft]?.description ?? scene.material;
  const collage = scene.collage;
  return <article className="sn-craft-scene sn-craft-family" data-case={scene.caseId} data-family={scene.familyLayout}
    data-collage={collage ? "" : undefined}
    data-axis={primaryScene.fold.axis} data-lines={primaryScene.fold.lines.join(",")}
    data-bottom={primaryScene.fold.bottom} data-wrap-bounds={primaryScene.fold.wrapBounds?.join(",")}
    data-print-bounds={primaryScene.fold.printBounds?.join(",")}>
    <div className="sn-craft-family-stage" data-features={features.length}>
      <div className="sn-craft-family-primary" data-role={primary.role} data-kind={primary.kind} data-source={primary.source}
        style={collageStyle(primary.collage)}>
        {primary.kind === "frame" ? <FamilyFrame item={primary} manifest={manifest} /> :
          <CraftVisuals scene={primaryScene} manifest={manifest} index={index} mobileCap mobilePhoto={primary.mobilePhoto}
            productPhoto={primary.collage?.photo} />}
        {collage && <>
          <span className="sn-craft-collage-label">{primary.label}</span>
          <span className="sn-craft-collage-dimension" aria-hidden="true">{collage.dimension}</span>
        </>}
      </div>
      {collage && <span className="sn-craft-collage-register" aria-hidden="true" />}
      {supportingItems.map(item => {
        const print = item.drawing && (item.kind === "cup" || item.kind === "sleeve") ? manifest[item.drawing] : undefined;
        const placement = item.collage;
        const mobile = placement ? placement.mobileW !== undefined : item.mobile;
        const views = (placement?.photo ? [placement.photo] :
          (item.cutouts ?? [item.photo, ...(item.variants ?? []).map(variant => variant.photo)])).map(path => {
          const image = manifest[path];
          if (!image?.variants.length) throw new Error("Missing craft image for " + path);
          return { path, image };
        });
        const mediaRatio = views.reduce((ratio, { image }) => ratio + image.width / image.height, 0);
        const desktopOnly = (Boolean(collage) || scene.familyLayout !== "wide") && !mobile;
        const desktopMotionOnly = Boolean(collage) || scene.familyLayout !== "wide";
        const hinge = item.fold && item.fold !== "scene" ? item.fold.lines[0] : undefined;
        const sealPrint = hinge !== undefined && item.kind === "bag" && item.drawing ? manifest[item.drawing] : undefined;
        const sizes = placement ? `(min-width: 1024px) ${placement.w * 0.8 / views.length}vw, ${342 * (placement.mobileW ?? 0) / 100 / views.length}px` :
          scene.familyLayout === "wide" ? "(min-width: 1024px) 230px, 166px" :
          "(min-width: 1024px) 230px, 192px";
        const contents = <>
          <div className="sn-craft-family-card">
            <div className="sn-craft-family-media">
              {item.kind === "phone" ? <FamilyPhone item={item} manifest={manifest} /> : views.map(({ path, image }) =>
                <div key={path} className="sn-craft-family-view" style={{ flexGrow: (image.width / image.height) / mediaRatio }}>
                  <CraftPicture image={image} alt="" sizes={sizes} mobileCap desktopOnly={desktopOnly} />
                  {hinge !== undefined && !sealPrint && <div className="sn-craft-family-flap" aria-hidden="true">
                    <CraftPicture image={image} alt="" sizes={sizes} mobileCap desktopOnly={desktopMotionOnly} />
                  </div>}
                </div>
              )}
              {sealPrint && <div className="sn-craft-family-seal" aria-hidden="true">
                <CraftPicture image={sealPrint} alt="" sizes="160px" desktopOnly />
                <div className="sn-craft-family-flap">
                  <CraftPicture image={sealPrint} alt="" sizes="160px" desktopOnly />
                </div>
              </div>}
              {print && <div className="sn-craft-family-wrap" aria-hidden="true">
                {[0, 1, 2].map(segment => <div key={segment} className="sn-craft-family-segment">
                  <CraftPicture image={print} alt="" sizes="160px" mobileCap desktopOnly={desktopMotionOnly} />
                </div>)}
              </div>}
            </div>
          </div>
          {collage ? <span className="sn-craft-collage-label">{item.label}</span> : <figcaption>{item.label}</figcaption>}
          {collage?.tapeOrder === item.order && <span className="sn-craft-collage-tape" aria-hidden="true" />}
        </>;
        return <figure key={item.order} className="sn-craft-family-item"
          data-role={placement?.role ?? item.role} data-kind={item.kind} data-source={item.source} data-mobile={mobile}
          data-desktop-slot={item.desktopSlot ?? desktopItems.indexOf(item)} data-mobile-slot={item.mobileSlot}
          data-card={item.cutouts ? "inset" : item.cardStyle}
          style={{ ...collageStyle(placement), "--family-media-ratio": mediaRatio, "--family-view-gaps": `${(views.length - 1) * 4}px`,
            // The configured scale is an area ratio. CSS sizes each edge by its square root.
            "--family-item-linear-scale": item.scale === undefined ? undefined : Math.sqrt(item.scale),
            "--family-hinge": hinge === undefined ? undefined : `${hinge * 100}%` } as CSSProperties}
          data-window={item.time?.join(",")}>
          {collage ? <div className="sn-craft-collage-object">{contents}</div> : contents}
        </figure>;
      })}
    </div>
    <div className="sn-craft-meta">
      <h3>{scene.title}</h3>
      <p className="sn-craft-explainer">{description}</p>
      <a href={assetPath(workPath(scene.caseId))} aria-label={`查看案例：${scene.title}`}>查看案例 <span aria-hidden="true">↗</span></a>
    </div>
  </article>;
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
        if (scene.familyLayout) return <FamilyScene key={scene.caseId} scene={scene} manifest={manifest} index={index} />;
        if (scene.items?.length) return <CraftAssembly key={scene.caseId} scene={scene} manifest={manifest} />;
        return <article key={index} className="sn-craft-scene" data-case={scene.caseId}
          data-axis={scene.fold.axis} data-lines={scene.fold.lines.join(",")}
          data-bottom={scene.fold.bottom} data-wrap-bounds={scene.fold.wrapBounds?.join(",")}>
          <CraftVisuals scene={scene} manifest={manifest} index={index} />
          <div className="sn-craft-meta">
            <p>{scene.material}</p>
            <h3>{scene.title}</h3>
            <a href={assetPath(workPath(scene.caseId))} aria-label={`查看案例：${scene.title}`}>查看案例 <span aria-hidden="true">↗</span></a>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
