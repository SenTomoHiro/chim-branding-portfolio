import { groupBodyAssets } from "@/lib/chapters";
import { pdfOrientation } from "@/lib/pdf-layout";
import { caseFullTitle, caseTitleDensity } from "@/lib/case-title";
import { resolvePortfolioPdfImages } from "@/lib/pdf-portfolio";
import { contentMediaUrl } from "@/lib/runtime-content";
import { categoryLabel, formatCaseMetadata } from "@/lib/taxonomy";
import type { Business, CaseCategory, PortfolioCase } from "@/lib/types";
import { getCaseBodyMedia, getCaseHero } from "@/lib/case-media";
import { PDF_CONTENT_WIDTH_MM } from "@/lib/pdf-masonry";
import { planPdfEditorial, planPdfEditorialGroups, type EditorialComposition } from "@/lib/pdf-editorial";

type PdfMediaInfo = { id: string; src: string; width: number; height: number; ratio: number; layout: "full" | "half" };
export type PdfMediaDimensions = ReadonlyMap<string, { width: number; height: number }>;

function mediaInfo(item: PortfolioCase["media"][number], dimensions?: PdfMediaDimensions): PdfMediaInfo {
  const resolved = dimensions?.get(item.src);
  const width = item.width || item.provenance?.width || resolved?.width;
  const height = item.height || item.provenance?.height || resolved?.height;
  if (!width || !height) throw new Error(`PDF 图片缺少真实尺寸：${item.id}`);
  return { id: item.id, src: item.src, width, height, ratio: width / height, layout: item.layout };
}

function PdfFooter({ project, page, total }: { project: string; page: number; total: number }) {
  return <footer className="pdfFooter"><span>CHIM® / {project}</span><span>{String(page).padStart(2, "0")} / {String(total).padStart(2, "0")}</span></footer>;
}

function PdfCaseContentFooter({ project, trailing, brand = "CHIM®" }: { project: string; trailing: string; brand?: string }) {
  return <footer className="pdfCaseContentFooter"><span>{brand} / {project}</span><span>{trailing}</span></footer>;
}

function PdfPage({ children, className = "", project, page, total }: { children: React.ReactNode; className?: string; project: string; page: number; total: number }) {
  return <section className={`pdfPage ${className}`} data-pdf-page={page}>{children}<PdfFooter project={project} page={page} total={total} /></section>;
}

function Picture({ image, mode = "cover" }: { image: PdfMediaInfo; mode?: "cover" | "contain" }) {
  return <img src={contentMediaUrl(image.src)} alt="" className={`pdfPicture is-${mode}`} width={image.width} height={image.height} />;
}

function EditorialTitle({ item, className = "" }: { item: PortfolioCase; className?: string }) {
  return <h1 className={`${className} ${caseTitleDensity(item)}`} aria-label={caseFullTitle(item)}><span className="pdfTitlePrimary">{item.brandName}</span>{item.projectName && <span className="pdfTitleSecondary">{item.projectName}</span>}</h1>;
}

function EditorialMedia({ images, chapter = false, portfolio = false, compositions = planPdfEditorial(images, { chapter, portfolio }) }: { images: PdfMediaInfo[]; chapter?: boolean; portfolio?: boolean; compositions?: EditorialComposition[] }) {
  return <div className="pdfEditorialMedia">{compositions.map((composition) => {
    const placements = new Map(composition.placements.map((placement) => [placement.id, placement]));
    const selected = new Set(composition.images.map(image => image.id));
    return <div key={composition.images[0].id}
      className={`pdfLongWaterfall pdfEditorialComposition is-${composition.kind}`}
      data-pdf-waterfall="true" data-pdf-composition={composition.kind} data-pdf-reason={composition.reason}
      style={{ width: `${PDF_CONTENT_WIDTH_MM}mm`, height: `${composition.height}mm` }}
    >{images.filter(image => selected.has(image.id)).map((image) => {
      const placement = placements.get(image.id)!;
      return <figure
        key={image.id}
        data-media-id={image.id}
        data-masonry-column={placement.column}
        style={{ left: `${placement.left}mm`, top: `${placement.top}mm`, width: `${placement.width}mm`, height: `${placement.height}mm` }}
      ><Picture image={image} mode="contain" /></figure>;
    })}</div>;
  })}</div>;
}

function CaseArticle({ item, dimensions, book }: { item: PortfolioCase; dimensions?: PdfMediaDimensions; book?: { year: number; index: number } }) {
  const heroAsset = getCaseHero(item)!;
  const hero = mediaInfo(heroAsset, dimensions);
  // N069 opens on its first chapter. Preserve the existing masthead for other casebooks.
  const openingChapter = item.id === "N069" ? heroAsset.section : undefined;
  const groups = groupBodyAssets(getCaseBodyMedia(item));
  const resolvedGroups = groups.map((group) => ({
    ...group,
    images: group.assets.filter((asset) => asset.type === "image").map((asset) => mediaInfo(asset, dimensions)),
  }));
  return <article className="pdfLongCase" data-portfolio-case-page={book?.index}>
      <header className="pdfLongHero">
        <div className="pdfLongHeroMeta" data-single-case-edge-meta="true"><b>{book ? "CHIM 晴和" : "CHIM®"}</b>
          {openingChapter && <span className="pdfHeroChapter">{openingChapter.eyebrow} · {openingChapter.title}
            {openingChapter.description && <small>{openingChapter.description}</small>}</span>}
          <span>{book && book.year + " / "}Project / {item.id}</span></div>
        <Picture image={hero} mode="contain" />
      </header>
      <section className="pdfLongCaseInfo" data-single-case-info="true">
        <div><p>{formatCaseMetadata(item, true)}</p><EditorialTitle item={item} /></div>
        <p>{item.intro}</p>
      </section>
      <div className="pdfLongContent">
        {resolvedGroups.map((group) => <section className={`pdfLongChapter ${group.section ? "" : "isUnsectioned"}`} key={group.id}>
          {group.section && <header><div><p>{group.section.eyebrow}</p><h2>{group.section.title}</h2></div>{group.section.description && <p>{group.section.description}</p>}</header>}
          <EditorialMedia images={group.images} chapter={Boolean(group.section)} />
        </section>)}
      </div>
      <PdfCaseContentFooter project={caseFullTitle(item)} brand={book && "CHIM 晴和"} trailing={book ? String(book.year) : "Project casebook"} />
    </article>;
}

export function CasePdfDocument({ item, dimensions }: { item: PortfolioCase; dimensions?: PdfMediaDimensions }) {
  return <main className="pdfDocument pdfLongDocument" data-pdf-ready="true"><CaseArticle item={item} dimensions={dimensions} /></main>;
}

export function BrandPdfDocument({ book, cases, dimensions }: { book: import("@/lib/timeline").BrandBook; cases: PortfolioCase[]; dimensions: PdfMediaDimensions }) {
  return <main className="pdfDocument pdfPortfolioDocument pdfBrandDocument" data-pdf-ready="true">
    <section className="pdfPage pdfPortfolioFrontPage pdfPortfolioCover"><div className="pdfPortfolioMark">CHIM 晴和</div>
      <div><p>品牌组作品集</p><h1>{book.name}</h1></div>
      <div className="pdfPortfolioYear">{book.from === book.to ? book.from : book.from + "–" + book.to} · {cases.length} 个案例</div>
      <footer className="pdfFooter"><span>CHIM 晴和</span><span>01 / {String(cases.length + 1).padStart(2,"0")}</span></footer>
    </section>
    {cases.map((item,index) => <CaseArticle key={item.id} item={item} dimensions={dimensions} book={{index, year: book.members[index].year}} />)}
  </main>;
}

export function PortfolioPdfDocument({ cases, kind, category, dimensions }: { cases: PortfolioCase[]; kind: Business; category?: CaseCategory; dimensions?: PdfMediaDimensions }) {
  const portfolioLabel = kind === "photography" ? "Photography Portfolio" : category ? `Design / ${categoryLabel(category)} Portfolio` : "Design Portfolio";
  const coverTitle = kind === "photography" ? <>Photography<br />Portfolio</> : category ? <>{categoryLabel(category)}<br />Portfolio</> : <>Design<br />Portfolio</>;
  const resolved = cases.map((item) => ({ item, images: resolvePortfolioPdfImages(item).map((image) => mediaInfo(item.media.find((asset) => asset.id === image.id)!, dimensions)) }));
  const directoryPageCount = Math.max(1, Math.ceil(cases.length / 20));
  const firstCasePage = 2 + directoryPageCount;
  const entries = resolved.map(({ item, images }, index) => ({ item, images, startPage: firstCasePage + index }));
  const total = 1 + directoryPageCount + entries.length;
  const directoryPages = Array.from({ length: directoryPageCount }, (_, index) => entries.slice(index * 20, (index + 1) * 20));
  return <main className="pdfDocument pdfPortfolioDocument" data-pdf-ready="true">
    <PdfPage className={`pdfPortfolioFrontPage pdfPortfolioCover portfolio-${kind}`} project={portfolioLabel} page={1} total={total}><div className="pdfPortfolioMark">CHIM®</div><div><p>{kind === "photography" ? "Commercial photography · Guangzhou" : "Independent design practice · Guangzhou"}</p><h1>{coverTitle}</h1></div><div className="pdfPortfolioYear">{portfolioLabel} / {new Date().getFullYear()}</div></PdfPage>
    {directoryPages.map((pageEntries, directoryIndex) => <PdfPage className="pdfPortfolioFrontPage pdfDirectory" project={portfolioLabel} page={directoryIndex + 2} total={total} key={directoryIndex}><div className="pdfKicker">Index / {String(directoryIndex + 1).padStart(2, "0")}</div><h2>Contents</h2><ol start={directoryIndex * 20 + 1}>{pageEntries.map(({ item, startPage }) => <li key={item.id}><span>{caseFullTitle(item)}</span><i /><b>{String(startPage).padStart(2, "0")}</b></li>)}</ol></PdfPage>)}
    {entries.map(({ item, images, startPage }, caseIndex) => {
      const lead = images[0];
      const leadOrientation = pdfOrientation(lead.ratio);
      const groups = groupBodyAssets(item.media).map(group => ({ ...group, images: images.slice(1).filter(image => group.assets.some(asset => asset.id === image.id)) })).filter(group => group.images.length);
      const editorial = planPdfEditorialGroups(groups.map(group => ({ images: group.images, chapter: Boolean(group.section) })), { portfolio: true });
      return <section className="pdfPortfolioLongCase pdfPortfolioEditorialCase" data-portfolio-case-page={caseIndex} data-portfolio-case-id={item.id}
        data-pdf-height-guard={editorial.assessment.guarded} data-pdf-initial-body-height={editorial.assessment.initialHeight.toFixed(2)} data-pdf-reference-body-height={editorial.assessment.masonryHeight.toFixed(2)} key={item.id}>
        <header className={`pdfPortfolioCaseLead pdfPortfolioLongLead pdfPortfolioEditorialLead hero-${leadOrientation}`}>
          <div className="pdfPortfolioCaseIndex" data-portfolio-case-index-label="true">{String(caseIndex + 1).padStart(2, "0")}</div>
          <div className="pdfPortfolioCaseCopy"><p data-portfolio-case-meta="true">{formatCaseMetadata(item, true)}</p><h2 aria-label={caseFullTitle(item)} className={`${caseTitleDensity(item)} ${/^[\x00-\x7F]+$/.test(item.brandName) ? "isLatinTitle" : ""}`}><span>{item.brandName}</span>{item.projectName && <small>{item.projectName}</small>}</h2><p>{item.intro}</p></div>
          <figure data-media-id={lead.id} style={{ height: `${Math.min(165, 210 / lead.ratio)}mm` }}><Picture image={lead} mode="cover" /></figure>
        </header>
        {images.length > 1 && <div className="pdfPortfolioLongBody">{groups.map((group, i) =>
          <div className="pdfPortfolioEditorialGroup" data-pdf-chapter-group={group.id} style={i ? { marginTop: `${editorial.gapMm}mm` } : undefined} key={group.id}>
            <EditorialMedia images={group.images} portfolio compositions={editorial.plans[i]} />
          </div>)}</div>}
        <PdfCaseContentFooter project={caseFullTitle(item)} trailing={`${String(startPage).padStart(2, "0")} / ${String(total).padStart(2, "0")}`} />
      </section>;
    })}
  </main>;
}
