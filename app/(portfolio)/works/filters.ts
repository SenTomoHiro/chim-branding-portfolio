import type { ProjectSummary } from "../project-row";
import selection from "../selection.json" with { type: "json" };

export const filters = [
  ["all", "全部"], ["drinks", "茶饮"], ["food", "餐饮"],
  ["ip", "IP"], ["photography", "摄影"], ["other", "其他"],
] as const;
export type Filter = typeof filters[number][0];

export function matchesFilter(project: ProjectSummary, filter: Filter) {
  if (filter === "all") return true;
  return filter === "photography" ? project.business === "photography" : project.categories.includes(filter);
}

export function projectsForFilter(projects: ProjectSummary[], filter: Filter) {
  return projects.filter(project => matchesFilter(project, filter));
}

export function featuredOrder<T extends { id: string }>(projects: T[], ids = selection.featured) {
  const selected = new Set(ids);
  return projects.filter(project => selected.has(project.id));
}
