import timeline from "@/data/corridor.json";
import images from "@/public/site-next/images/manifest.json";
import thumbnails from "@/public/site-next/works/thumbs.json";
import { getCaseCover } from "@/lib/case-media";
import { timelineForView } from "@/lib/timeline";
import { works } from "./catalog";
import type { WorkImage } from "./work/picture";
import type { ProjectSummary } from "./project-row";

export const years = new Map(timeline.years.flatMap(row =>
  row.groups.flatMap(group => group.cases.map(item => [item.id, row.year] as const))));

export function imageFor(src: string): WorkImage {
  const image = (images as Record<string, WorkImage>)[src.replace(/^\//, "")];
  if (!image?.variants.length) throw new Error(`Missing responsive image for ${src}`);
  return image;
}

const thumbs = thumbnails as Record<string, NonNullable<ProjectSummary["thumbnail"]> & { source: string; cover: string }>;

export const projects: ProjectSummary[] = works.map(item => {
  const cover = getCaseCover(item);
  const thumbnail = thumbs[item.id];
  return {
    id: item.id, brandName: item.brandName, projectName: item.projectName,
    business: item.business, categories: item.categories, primaryIndustry: item.primaryIndustry, intro: item.intro,
    deliverables: item.deliverables, year: years.get(item.id),
    thumbnail: thumbnail?.source === cover?.src && thumbnail?.cover === cover?.src ? thumbnail : undefined,
    image: cover ? imageFor(cover.src) : undefined,
  };
});

const homeIds = new Set(timelineForView(timeline, "home")
  .flatMap(row => row.groups.flatMap(group => group.cases.map(item => item.id))));
export const featuredProjects = projects.filter(project => homeIds.has(project.id)).slice(0, 6);
