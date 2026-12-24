import { caseMotion, type MotionAsset } from "../../motion/revision";
import { CaseMotion } from "../../motion/case-motion";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fragment, type CSSProperties } from "react";
import reels from "@/data/reels.json";
import { getCaseBodyMedia, getCaseCover, getCaseHero } from "@/lib/case-media";
import { caseFullTitle, caseTitleDensity } from "@/lib/case-title";
import { groupBodyAssets } from "@/lib/chapters";
import { pairedHalfIds } from "@/lib/media-layout";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { businessLabel, formatCaseMetadata } from "@/lib/taxonomy";
import type { CaseMedia } from "@/lib/types";
import { works, workRedirects } from "../../catalog";
import { imageFor } from "../../project-data";
import { ContactPrompt } from "../../studio";
import { workCanonical, workPath, worksIndexPath } from "../paths";
import { WorkPicture } from "../picture";
import { WorkGallery, WorksBack } from "../work-motion";
import "../work.css";
import "../case-editorial.css";

const videoSlots: Record<string, { src: string; poster: string; aspect: string }> = reels;
type Route = { params: Promise<{ id: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return [...new Set([...works.map(({ id }) => id), ...workRedirects.keys()])]
    .map(id => ({ id }));
}

export async function generateMetadata({ params }: Route): Promise<Metadata> {
  const { id } = await params;
  const redirect = workRedirects.get(id);
  if (redirect) return { title: redirect === "/works/" ? "案例已下线" : "案例已合并", robots: { index: false },
    alternates: { canonical: canonicalUrl(redirect) } };
  const item = works.find(work => work.id === id);
  if (!item) notFound();
  const title = `${caseFullTitle(item)}｜CHIM 晴和`;
  const description = item.intro || [item.brandName, item.projectName, formatCaseMetadata(item)].filter(Boolean).join(" · ");
  const canonical = workCanonical(id);
  return { title: { absolute: title }, description, alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" } };
}

function LoopVideo({ src, poster, aspect, label }: { src: string; poster?: string; aspect?: string; label: string }) {
  return <video src={assetPath(src)} poster={poster && assetPath(poster)} controls muted loop playsInline
    webkit-playsinline="" x5-playsinline="" preload="none" aria-label={label}
    style={aspect ? { aspectRatio: aspect } : undefined} />;
}

const caseMediaSizes = "(max-width: 767px) calc(100vw - 32px), min(78vw, 1160px)";
const casePairSizes = "(max-width: 767px) calc(100vw - 32px), min(39vw, 574px)";

function NarrativeCopy({ copy }: { copy: string }) {
  return <p>{copy.split(/(?<=[。！？；]|\n)/u).filter(Boolean).map((part, index) =>
    <span key={index} className="ed-case-reveal-line">
      <span style={{ "--ed-reveal-delay": `${Math.min(index, 5) * 50}ms` } as CSSProperties}>{part}</span>
    </span>)}</p>;
}

function SectionHeading({ section }: { section: NonNullable<CaseMedia["section"]> }) {
  return <header className="ed-media-heading" data-case-reveal>
    <h2 className="ed-case-reveal-line"><span>{section.title}</span></h2>
    {section.description && <NarrativeCopy copy={section.description} />}
  </header>;
}

// Keep both forms of shared links when similar packet designs are consolidated.
const packetAnchors: Readonly<Record<string, readonly string[]>> = {
  "SL002-CL-129": ["new-year-packets", "CL-129", ...[130, 131, 132, 133, 134].flatMap(id => [`CL-${id}`, `SL002-CL-${id}`])],
  "SL002-CL-135": ["CL-135", "CL-136", "SL002-CL-136"],
};

function MediaFigure({ asset, paired = false, name, poster, motionId, motion, hero = false, uncropped = false }: {
  asset: CaseMedia & { poster?: string };
  paired?: boolean;
  name: string;
  poster?: string;
  motionId?: string;
  motion?: MotionAsset;
  hero?: boolean;
  uncropped?: boolean;
}) {
  const image = asset.type === "image" ? imageFor(asset.src) : undefined;
  const posterSrc = hero ? motion?.poster : undefined;
  const label = asset.section?.title ? `${name} · ${asset.section.title}` : name;
  return <figure id={uncropped ? undefined : asset.id} className={`ed-work-figure${paired ? " ed-work-half" : ""}${hero ? " ed-work-hero" : ""}`}
    data-case-hero={hero || undefined} data-media-id={uncropped ? undefined : asset.id} data-layout={asset.layout} data-media-role={hero ? "hero" : undefined}>
    {!uncropped && packetAnchors[asset.id]?.map(anchor =>
      <span className="ed-media-anchor" id={anchor} key={anchor} aria-hidden="true" />)}
    {image ? <a className="ed-enlarge" href={posterSrc ?? assetPath(image.variants.at(-1)!.webp)}
      data-enlarge={label} data-animated={!hero && image.animatedSrc && assetPath(image.animatedSrc)}
      aria-label={`放大图片 · ${label}`} style={{ "--ed-image-width": `${image.width}px` } as CSSProperties}>
      <WorkPicture poster={posterSrc} image={hero ? { ...image, animatedSrc: undefined } : image} alt={label} role={hero ? "cover" : "body"} paired={paired}
        sizes={hero ? "100vw" : paired ? casePairSizes : caseMediaSizes} />
      {hero && motionId && motion && <CaseMotion id={motionId} source={motion.src} hero />}
    </a> : <LoopVideo src={asset.src} poster={asset.poster || poster} label={label}
      aspect={asset.width && asset.height ? `${asset.width} / ${asset.height}` : undefined} />}
  </figure>;
}

export default async function WorkDetail({ params }: Route) {
  const { id } = await params;
  const redirect = workRedirects.get(id);
  if (redirect) {
    const href = assetPath(redirect);
    const target = JSON.stringify(href).replaceAll("<", "\\u003c");
    return <>
      <script dangerouslySetInnerHTML={{ __html: `location.replace(${target} + location.search + location.hash);` }} />
      <main id="main-content" className="ed-wrap"><a href={href}>{redirect === "/works/" ? "查看全部作品" : "前往合并后的案例"}</a></main>
    </>;
  }

  const index = works.findIndex(work => work.id === id);
  const item = works[index];
  if (!item) notFound();

  const cover = getCaseCover(item);
  const hero = getCaseHero(item) ?? cover;
  const bodyMedia = getCaseBodyMedia(item);
  const heroInBody = bodyMedia.some(asset => asset.id === hero?.id);
  const coverInBody = bodyMedia.some(asset => asset.id === cover?.id);
  const used = new Set(hero && !heroInBody ? [hero.src] : []);
  const groups = groupBodyAssets(bodyMedia).map(group => ({
    ...group,
    assets: group.assets.filter(asset => {
      if (used.has(asset.src)) return false;
      used.add(asset.src);
      return true;
    }),
  }));
  const paired = new Set(groups.flatMap(group => [...pairedHalfIds(group.assets)]));
  const sameCategory = works.filter(work => work.id !== id && work.brandName.trim().toLowerCase() !== item.brandName.trim().toLowerCase()
    && work.categories.some(category => item.categories.includes(category)));
  const following = [...works.slice(index + 1), ...works.slice(0, index)];
  const related = [...new Set([...sameCategory, ...following])].slice(0, 3);
  const name = caseFullTitle(item);
  const category = formatCaseMetadata(item);
  const business = businessLabel(item.business);
  const poster = hero && imageFor(hero.src).variants[0].webp;
  const reel = videoSlots[id];
  const body = groups.flatMap(group => group.assets);
  let reelAfter = Math.ceil(body.length / 2);
  while (paired.has(body[reelAfter - 1]?.id) && paired.has(body[reelAfter]?.id)) reelAfter++;
  const reelBlock = reel?.src && !used.has(reel.src) && <figure className="ed-work-figure">
    <LoopVideo src={reel.src} poster={reel.poster || poster} aspect={reel.aspect} label={name} />
  </figure>;

  return <main id="main-content" className="ed-work" data-case-id={id}>
    <WorkGallery>
      {hero && <MediaFigure asset={hero} name={name} poster={poster} hero motionId={id} motion={caseMotion(item, "hero")} uncropped={heroInBody} />}
      <div className="ed-case-paper" data-case-panel>
        <header className="ed-wrap ed-work-title">
          <div className="ed-case-lead">
            <p className="ed-case-category">{business}</p>
            <WorksBack href={worksIndexPath} />
          </div>
          <h1 className={caseTitleDensity(item)}>
            <span className="ed-case-name">{item.brandName}</span>
            {item.projectName && item.projectName.trim() !== item.brandName.trim() &&
              <span className="ed-case-project">{item.projectName}</span>}
          </h1>
          <dl className="ed-case-facts">
            <div>
              <dt>项目类别</dt>
              <dd>{category || business}</dd>
            </div>
            <div><dt>品牌</dt><dd>{item.brandName}</dd></div>
          </dl>
        </header>
        <div className="ed-case-inset">
          {hero && !heroInBody && <MediaFigure asset={hero} name={name} poster={poster} uncropped />}
          {(item.intro || id === "N043") && <section className="ed-work-intro" data-case-reveal>
            <h2 className="ed-case-reveal-line"><span>项目概述</span></h2>
            <div className="ed-work-summary">
              {item.intro && <NarrativeCopy copy={item.intro} />}
              {id === "N043" && <p className="ed-work-meta">手机样机中的商户资料、评分、价格及销量均为展示示意。</p>}
            </div>
          </section>}
          <div className="ed-work-flow">
            {!coverInBody && cover?.section && cover.id !== hero?.id && <SectionHeading section={cover.section} />}
            {!heroInBody && hero?.section && <SectionHeading section={hero.section} />}
            {groups.map(group => <Fragment key={group.id}>
              {group.section && <SectionHeading section={group.section} />}
              {group.assets.map(asset => <Fragment key={asset.id}>
                <MediaFigure asset={asset} paired={paired.has(asset.id)} name={name} poster={poster} />
                {asset === body[reelAfter - 1] && reelBlock}
              </Fragment>)}
            </Fragment>)}
            {!body.length && reelBlock}
          </div>
        </div>
        <div className="ed-wrap">
          {related.length > 0 && <section className="ed-section ed-related" aria-labelledby="related-title">
            <header className="ed-section-heading">
              <h2 id="related-title">相关案例</h2>
              <a className="ed-link" href={worksIndexPath}>全部作品 <span aria-hidden="true">↗</span></a>
            </header>
            <div className="ed-related-grid">{related.map(work => {
              const cardCover = getCaseCover(work);
              const motion = caseMotion(work, "cover");
              return <a key={work.id} href={assetPath(workPath(work.id))} data-related-id={work.id} data-brandlic-cursor="查看">
                {cardCover && <div className="ed-related-art">
                  <WorkPicture poster={motion?.poster} image={{...imageFor(cardCover.src), animatedSrc: undefined}} alt="" role="related" />
                  {motion && <CaseMotion id={work.id} source={motion.src} />}
                </div>}
                <h3>{work.brandName}</h3>
                {work.projectName && work.projectName.trim() !== work.brandName.trim() && <p>{work.projectName}</p>}
              </a>;
            })}</div>
          </section>}
        </div>
        <ContactPrompt />
      </div>
    </WorkGallery>
  </main>;
}
