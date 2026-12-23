import type { ProjectSummary } from "../project-row";

export const filters = [
  ["all", "全部"], ["drinks", "茶饮"], ["food", "餐饮"],
  ["ip", "IP"], ["photography", "摄影"], ["other", "其他"],
] as const;
export type Filter = typeof filters[number][0];

export function matchesFilter(project: ProjectSummary, filter: Filter) {
  if (filter === "all") return true;
  return filter === "photography" ? project.business === "photography" : project.categories.includes(filter);
}

export function moveSharedFirstToEnd<T extends { id: string }>(results: T[], referenceFirstId?: string) {
  return referenceFirstId && results.length > 1 && results[0]?.id === referenceFirstId
    ? [...results.slice(1), results[0]]
    : results;
}
