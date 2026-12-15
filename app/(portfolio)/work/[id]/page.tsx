import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fragment, type CSSProperties } from "react";
import reels from "@/data/reels.json";
import { getCaseBodyMedia, getCaseCover, getCaseHero } from "@/lib/case-media";
import { caseFullTitle } from "@/lib/case-title";
import { groupBodyAssets } from "@/lib/chapters";
import { pairedHalfIds } from "@/lib/media-layout";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { formatCaseMetadata } from "@/lib/taxonomy";
import type { CaseMedia } from "@/lib/types";
import { works } from "../../catalog";
import { imageFor, years } from "../../project-data";
import { ContactPrompt } from "../../studio";
import { workCanonical, workPath, workRedirects, worksIndexPath } from "../paths";
import { WorkPicture } from "../picture";
import { WorkGallery, WorksBack } from "../work-motion";
import "../work.css";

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

function SectionHeading({ section }: { section: NonNullable<CaseMedia["section"]> }) {
  return <header className="ed-media-heading">
    <h2>{section.title}</h2>
    {section.description && <p>{section.description}</p>}
  </header>;
}

// Keep both forms of shared links when similar packet designs are consolidated.
const packetAnchors: Readonly<Record<string, readonly string[]>> = {
  "SL002-CL-129": ["new-year-packets", "CL-129", ...[130, 131, 132, 133, 134].flatMap(id => [`CL-${id}`, `SL002-CL-${id}`])],
  "SL002-CL-135": ["CL-135", "CL-136", "SL002-CL-136"],
};

function MediaFigure({ asset, paired = false, name, poster, hero = false }: {
  asset: CaseMedia & { poster?: string };
  paired?: boolean;
  name: string;
  poster?: string;
  hero?: boolean;
}) {
  const image = asset.type === "image" ? imageFor(asset.src) : undefined;
  const label = asset.section?.title ? `${name} · ${asset.section.title}` : name;
  return <figure id={asset.id} className={`ed-work-figure${paired ? " ed-work-half" : ""}${hero ? " ed-work-hero" : ""}`}
    data-media-id={asset.id} data-layout={asset.layout} data-media-role={hero ? "hero" : undefined}>
    {packetAnchors[asset.id]?.map(anchor =>
      <span className="ed-media-anchor" id={anchor} key={anchor} aria-hidden="true" />
    )}
    {image ? <a className="ed-enlarge" href={assetPath(image.variants.at(-1)!.webp)}
      data-enlarge={label} data-animated={image.animatedSrc && assetPath(image.animatedSrc)}
      aria-label={`放大图片 · ${label}`} style={{ "--ed-image-width": `${image.width}px` } as CSSProperties}>
      <WorkPicture image={image} alt={label} role={hero ? "cover" : "body"} paired={paired} />
      <span aria-hidden="true">⤢</span>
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
  const used = new Set(hero ? [hero.src] : []);
  const groups = groupBodyAssets(getCaseBodyMedia(item)).map(group => ({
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
  const year = years.get(id);
  const name = caseFullTitle(item);
  const category = formatCaseMetadata(item, true);
  const poster = hero && imageFor(hero.src).variants[0].webp;
  const reel = videoSlots[id];
  const body = groups.flatMap(group => group.assets);
  let reelAfter = Math.ceil(body.length / 2);
  while (paired.has(body[reelAfter - 1]?.id) && paired.has(body[reelAfter]?.id)) reelAfter++;
  const reelBlock = reel?.src && !used.has(reel.src) && <figure className="ed-work-figure">
    <LoopVideo src={reel.src} poster={reel.poster || poster} aspect={reel.aspect} label={name} />
  </figure>;

  return <main id="main-content" className="ed-work" data-case-id={id}>
    <div className="ed-wrap">
      <WorksBack href={worksIndexPath} />
      <header className="ed-work-title">
        <h1>{item.brandName}
          {item.projectName && item.projectName.trim() !== item.brandName.trim() && <span>{item.projectName}</span>}
        </h1>
        {(category || year) && <p className="ed-work-meta">
          {category}{category && year && " · "}{year && <time dateTime={String(year)}>{year}</time>}
        </p>}
      </header>
      <WorkGallery>
        {hero && <MediaFigure asset={hero} name={name} poster={poster} hero />}
        {(item.intro || id === "N043" || !!item.deliverables?.length) && <div className="ed-work-intro">
            {item.intro && <p className="ed-work-summary">{item.intro}</p>}
            {id === "N043" && <p className="ed-work-meta">手机样机中的商户资料、评分、价格及销量均为展示示意。</p>}
            {!!item.deliverables?.length && <div className="ed-deliverables">
              <h2>交付内容</h2>
              <ul>{item.deliverables.map((deliverable, index) => <li key={index}>{deliverable}</li>)}</ul>
            </div>}
        </div>}
        <div className="ed-work-flow">
          {cover?.section && cover.id !== hero?.id && <SectionHeading section={cover.section} />}
          {hero?.section && <SectionHeading section={hero.section} />}
          {groups.map(group => <Fragment key={group.id}>
            {group.section && <SectionHeading section={group.section} />}
            {group.assets.map(asset => <Fragment key={asset.id}>
              <MediaFigure asset={asset} paired={paired.has(asset.id)} name={name} poster={poster} />
              {asset === body[reelAfter - 1] && reelBlock}
            </Fragment>)}
          </Fragment>)}
          {!body.length && reelBlock}
        </div>
      </WorkGallery>
      {related.length > 0 && <section className="ed-section ed-related" aria-labelledby="related-title">
        <header className="ed-section-heading">
          <h2 id="related-title">相关案例</h2>
          <a className="ed-link" href={worksIndexPath}>全部作品 <span aria-hidden="true">↗</span></a>
        </header>
        <div className="ed-related-grid">{related.map(work => {
          const cardCover = getCaseCover(work);
          return <a key={work.id} href={assetPath(workPath(work.id))} data-related-id={work.id}>
            {cardCover && <WorkPicture image={imageFor(cardCover.src)} alt="" role="related" />}
            <h3>{work.brandName}</h3>
            {work.projectName && work.projectName.trim() !== work.brandName.trim() && <p>{work.projectName}</p>}
          </a>;
        })}</div>
      </section>}
    </div>
    <ContactPrompt />
  </main>;
}
