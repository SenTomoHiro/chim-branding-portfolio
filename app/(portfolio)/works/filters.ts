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
  // The existing six editorial orders stay unchanged until the library is explicitly reordered.
  const fallback = new Map([...new Set([...selection[filter], ...selection.featured])].map((id, i) => [id, i]));
  return projects.filter(project => matchesFilter(project, filter))
    .sort((a, b) => (a.libraryRank ?? Number.MAX_SAFE_INTEGER) - (b.libraryRank ?? Number.MAX_SAFE_INTEGER)
      || (fallback.get(a.id) ?? fallback.size) - (fallback.get(b.id) ?? fallback.size));
}

export function featuredOrder<T extends { id: string }>(projects: T[], ids = selection.featured) {
  const byId = new Map(projects.map(project => [project.id, project]));
  return [...new Set(ids)].flatMap(id => byId.get(id) ?? []);
}
