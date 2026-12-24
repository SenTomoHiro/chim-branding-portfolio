import type { MotionAsset } from "./motion/revision";
import { CaseMotion } from "./motion/case-motion";
import { assetPath } from "@/lib/site-path";
import { formatCaseMetadata } from "@/lib/taxonomy";
import type { PortfolioCase } from "@/lib/types";
import { workPath } from "./work/paths";
import { WorkPicture, type WorkImage } from "./work/picture";

export type ProjectSummary = Pick<PortfolioCase,
  "id" | "brandName" | "projectName" | "intro" | "deliverables" | "business" | "categories" | "primaryIndustry" | "libraryRank"> & {
  motion?: MotionAsset;
  year?: number;
  image?: WorkImage;
  thumbnail?: {
    cropWidth: number;
    portrait?: boolean;
    height: number;
    variants: { width: number; avif: string; webp: string }[];
  };
};

const sizes = "(max-width: 767px) calc(100vw - 32px), (max-width: 1199px) calc(100vw - 48px), min(66vw, 900px)";

function ProjectCover({ project, portrait }: { project: ProjectSummary; portrait: boolean }) {
  const thumbnail = project.thumbnail;
  if (portrait || !thumbnail?.variants.length) {
    return project.image && <WorkPicture image={{...project.image, animatedSrc: undefined}} alt="" role="related" sizes={portrait ? "(max-width: 767px) 68vw, 500px" : sizes} />;
  }
  const src = (name: string) => assetPath(`/site-next/works/${name}`);
  return <picture>
    {(["avif", "webp"] as const).map(format => <source key={format} type={`image/${format}`} sizes={sizes}
      srcSet={thumbnail.variants.map(variant => `${src(variant[format])} ${variant.width}w`).join(", ")} />)}
    <img src={src(thumbnail.variants[0].webp)} alt="" width={thumbnail.cropWidth} height={thumbnail.portrait ? thumbnail.height : Math.round(thumbnail.cropWidth / 1.5)}
      loading="lazy" decoding="async" />
  </picture>;
}

export function ProjectRow({ project, fromIndex = false }: { project: ProjectSummary; fromIndex?: boolean }) {
  const metadata = formatCaseMetadata(project);
  const sameName = project.brandName.trim() === project.projectName?.trim();
  const portrait = !project.motion?.poster && !!project.image && project.image.width < project.image.height;
  return <article className="ed-project" data-case-id={project.id}>
    <a href={assetPath(workPath(project.id)) + (fromIndex ? "?from=works" : "")} className="ed-project-link" data-brandlic-cursor={fromIndex ? "查看" : undefined} aria-labelledby={`project-${project.id}`}>
      <div className="ed-project-copy">
        {!fromIndex && <p className="ed-project-meta">{metadata}{metadata && project.year && " · "}{project.year && <time dateTime={String(project.year)}>{project.year}</time>}</p>}
        <h3 id={`project-${project.id}`}>{project.brandName}
          {project.projectName && !sameName && <span>{project.projectName}</span>}
        </h3>
        {project.intro && <p className="ed-project-intro">{project.intro}</p>}
        {fromIndex ? <p className="ed-project-meta">
          {project.deliverables?.length ? project.deliverables.join(" · ") : metadata}
          {project.year && <>{(project.deliverables?.length || metadata) ? " · " : null}<time dateTime={String(project.year)}>{project.year}</time></>}
        </p> : !!project.deliverables?.length && <p>{project.deliverables.join(" · ")}</p>}
        <span className="ed-link ed-project-action" aria-hidden="true">查看案例 <span>↗</span></span>
      </div>
      <div className="ed-project-image" data-portrait={portrait}>
        {project.image && project.motion ? <>
          <WorkPicture poster={project.motion.poster} image={{...project.image, animatedSrc: undefined}} alt="" role="related" sizes={sizes} />
          <CaseMotion id={project.id} source={project.motion.src} />
        </> : <ProjectCover project={project} portrait={portrait} />}
      </div>
    </a>
  </article>;
}
