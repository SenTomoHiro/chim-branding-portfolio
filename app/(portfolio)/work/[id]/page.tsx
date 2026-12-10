import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fragment, type CSSProperties } from "react";
import corridor from "@/data/corridor.json";
import reels from "@/data/reels.json";
import images from "@/public/site-next/images/manifest.json";
import { getCaseBodyMedia, getCaseCover, getCaseHero } from "@/lib/case-media";
import { caseFullTitle } from "@/lib/case-title";
import { groupBodyAssets, renumberChapters } from "@/lib/chapters";
import { pairedHalfIds } from "@/lib/media-layout";
import { assetPath } from "@/lib/site-path";
import { businessLabel, categoryLabels, formatCaseMetadata } from "@/lib/taxonomy";
import type { CaseMedia } from "@/lib/types";
import { works } from "../../catalog";
import { SlotVideo } from "../../slot-video";
import { videoFor } from "../../video-slots";
import { workCanonical, workPath, workRedirects, worksIndexPath } from "../paths";
import { WorkPicture, type WorkImage } from "../picture";
import { WorkMotion } from "../work-motion";

const publishedWorks = works.filter(item => item.published === true);
const years = new Map(corridor.years.flatMap(row =>
  row.groups.flatMap(group => group.cases.map(item => [item.id, row.year] as const))));
const manifest: Record<string, WorkImage> = images;
const videoSlots: Record<string, { src: string; poster: string; aspect: string }> = reels;
const transitionFilm = videoFor("work-transition");
type Route = { params: Promise<{ id: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return [...new Set([...publishedWorks.map(({ id }) => id), ...Object.keys(workRedirects)])]
    .map(id => ({ id }));
}

export async function generateMetadata({ params }: Route): Promise<Metadata> {
  const { id } = await params;
  if (workRedirects[id]) return { title: "案例已合并", robots: { index: false },
    alternates: { canonical: workCanonical(workRedirects[id]) } };
  const item = publishedWorks.find(work => work.id === id);
  if (!item) notFound();
  const title = `${caseFullTitle(item)}｜CHIM 晴和`;
  const description = [item.brandName, item.projectName, formatCaseMetadata(item)].filter(Boolean).join(" · ");
  const canonical = workCanonical(id);
  return { title: { absolute: title }, description, alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" } };
}

function getImage(src: string) {
  const image = manifest[src.replace(/^\//, "")];
  if (!image?.variants.length) throw new Error(`Missing responsive image for ${src}`);
  return image;
}

function LoopVideo({ src, poster, aspect, label }: { src: string; poster: string; aspect?: string; label: string }) {
  return <video src={assetPath(src)} poster={assetPath(poster)} controls muted loop playsInline
    webkit-playsinline="" x5-playsinline="" preload="none" aria-label={label}
    style={aspect ? { aspectRatio: aspect } : undefined} />;
}

function MediaFigure({ asset, paired, name, poster }: {
  asset: CaseMedia & { poster?: string };
  paired: boolean;
  name: string;
  poster: string;
}) {
  const image = asset.type === "image" ? getImage(asset.src) : undefined;
  const label = asset.section?.title ? `${name} · ${asset.section.title}` : name;
  const packetId = /^SL002-(CL-(?:129|13[0-6]))$/.exec(asset.id)?.[1];
  const anchorStyle: CSSProperties = { position: "absolute", top: 0, left: 0 };
  return <figure id={asset.id} className={`sn-work-figure${paired ? " sn-work-half" : ""}`}
    style={packetId ? { position: "relative" } : undefined}
    data-media-id={asset.id} data-layout={asset.layout}>
    {packetId && <span id={packetId} style={anchorStyle} aria-hidden="true" />}
    {packetId === "CL-129" && <span id="new-year-packets" style={anchorStyle} aria-hidden="true" />}
    {image ? <div className="sn-work-art" style={{
      "--source-cap": `${image.width / 2}px`,
      "--art-aspect": `${image.width} / ${image.height}`,
    } as CSSProperties}>
      <div className="sn-work-image-layer">
        <WorkPicture image={image} alt={label} role="body" paired={paired} />
        <span className="sn-work-light" aria-hidden="true" />
        <span className="sn-work-vignette" aria-hidden="true" />
      </div>
    </div> : <LoopVideo src={asset.src} poster={asset.poster || poster} label={label}
      aspect={asset.width && asset.height ? `${asset.width} / ${asset.height}` : undefined} />}
  </figure>;
}

export default async function WorkDetail({ params }: Route) {
  const { id } = await params;
  if (workRedirects[id]) {
    const href = assetPath(workPath(workRedirects[id]));
    const target = JSON.stringify(href).replaceAll("<", "\\u003c");
    return <>
      <script dangerouslySetInnerHTML={{ __html: `location.replace(${target} + location.search + location.hash);` }} />
      <main><a href={href}>前往合并后的案例</a></main>
    </>;
  }
  const index = publishedWorks.findIndex(work => work.id === id);
  const item = publishedWorks[index];
  if (!item) notFound();

  const cover = getCaseCover(item);
  if (!cover) throw new Error(`Missing cover for ${id}`);
  const hero = getCaseHero(item);
  const body = renumberChapters(getCaseBodyMedia(item));
  const groups = groupBodyAssets(body);
  const paired = pairedHalfIds(body);
  const sameCategory = publishedWorks.filter(work => work.id !== id && work.brandName.trim().toLowerCase() !== item.brandName.trim().toLowerCase()
    && work.categories.some(category => item.categories.includes(category)));
  const following = [...publishedWorks.slice(index + 1), ...publishedWorks.slice(0, index)];
  const related = [...new Set([...sameCategory, ...following])].slice(0, 3);
  const year = years.get(id);
  const name = caseFullTitle(item);
  const category = formatCaseMetadata(item);
  const poster = getImage(hero?.src || cover.src).variants[0].webp;
  const reel = videoSlots[id];
  // Use the nearest point after the midpoint that keeps a heading and half pair intact.
  const midpoint = Math.ceil(body.length / 2);
  let reelAfter = midpoint;
  if (paired.has(body[midpoint - 1]?.id) && body[midpoint]?.layout === "half" && !body[midpoint].section) {
    let runStart = midpoint - 1;
    while (runStart > 0 && body[runStart - 1].layout === "half" && !body[runStart].section) runStart--;
    if ((midpoint - runStart) % 2) reelAfter++;
  }
  const reelBlock = reel?.src && <figure className="sn-work-figure sn-work-reel">
    <LoopVideo src={reel.src} poster={reel.poster || poster} aspect={reel.aspect} label={name} />
  </figure>;

  return <>
    <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
    <link rel="stylesheet" href={assetPath("/fonts/site-next/works.css")} precedence="site-next-fonts" />
    <main className="site-next sn-work" data-case-id={id}>
      <div className="sn-work-cover" data-media-id={cover.id}>
        <WorkPicture image={getImage(cover.src)} alt={`${name} 封面`} role="cover" />
        <a className="sn-work-back" href={worksIndexPath}><span aria-hidden="true">←</span> 作品索引</a>
      </div>
      <div className="sn-work-content">
        {!transitionFilm.pending && "avif640" in transitionFilm.poster && <div className="sn-work-transition" aria-hidden="true">
          <picture>
            <source type="image/avif" media="(max-width: 767.98px)" srcSet={assetPath(transitionFilm.poster.avif640)} />
            <source type="image/avif" srcSet={assetPath(transitionFilm.poster.avif1280)} />
            <img src={assetPath(transitionFilm.poster.webp1280)}
              srcSet={`${assetPath(transitionFilm.poster.webp640)} 640w, ${assetPath(transitionFilm.poster.webp1280)} 1280w`}
              sizes="(max-width: 767.98px) 640px, 1280px"
              width="1280" height="720" loading="lazy" decoding="async" alt="" />
          </picture>
          <SlotVideo slot={transitionFilm} />
        </div>}
        <header className="sn-work-intro">
          <h1>{item.brandName}{item.projectName && <span>{item.projectName}</span>}</h1>
          <div>
            {(category || year) && <p className="sn-work-meta">
              {category && <span>{category}</span>}
              {year && <time dateTime={String(year)}>{year}</time>}
            </p>}
            {item.deliverables?.length ? <div className="sn-work-deliverables">
              <h2>交付内容</h2>
              <ul>{item.deliverables.map((deliverable, index) => <li key={index}>{deliverable}</li>)}</ul>
            </div> : null}
            {item.intro && <p className="sn-work-summary">{item.intro}</p>}
          </div>
        </header>
        <div className="sn-work-flow">
          {hero && hero.src !== cover.src && <MediaFigure asset={hero} paired={false} name={name} poster={poster} />}
          {groups.map(({ id: groupId, section, assets }) => <Fragment key={groupId}>
            {section && <header className="mediaSectionHeading">
              {section.eyebrow && <p>{section.eyebrow}</p>}
              <h2>{section.title}</h2>
              {section.description && <span>{section.description}</span>}
            </header>}
            {assets.map(asset => <Fragment key={asset.id}>
              <MediaFigure asset={asset} paired={paired.has(asset.id)} name={name} poster={poster} />
              {asset === body[reelAfter - 1] && reelBlock}
            </Fragment>)}
          </Fragment>)}
          {!body.length && reelBlock}
        </div>
        <section className="sn-work-related" aria-labelledby="sn-work-related-title">
          <h2 id="sn-work-related-title">相关案例</h2>
          <a className="sn-work-related-index" href={worksIndexPath}>查看全部作品 <span aria-hidden="true">→</span></a>
          <div className="sn-work-related-grid">
            {related.map(work => {
              const cardCover = getCaseCover(work)!;
              return <a className="sn-work-related-card" key={work.id} href={assetPath(workPath(work.id))} data-related-id={work.id}>
                <div className="sn-work-related-image"><WorkPicture image={getImage(cardCover.src)} alt="" role="related" /></div>
                <h3><span>{work.brandName}</span></h3>
                <p>{categoryLabels(work.categories) || businessLabel(work.business)}</p>
              </a>;
            })}
          </div>
        </section>
      </div>
      <noscript><style>{".sn-work-image-layer > picture[data-deferred] { display: none; }"}</style></noscript>
      <WorkMotion />
    </main>
  </>;
}
