import type { PortfolioCase } from "./types";

export type TimelineCase = { id: string; layout?: string; hero: string; thumbs: string[]; home?: boolean };
export type BrandGroup = { id: string; brandCn: string; brandEn: string; order: number; cases: TimelineCase[] };
export type TimelineYear = { year: number; groups: BrandGroup[] };
export type Timeline = { startYear: number; aboutStartYear?: number; years: TimelineYear[] };
export type TimelineView = "home" | "about";
export const defaultAboutStartYear = 2018;

export function validTimelineYear(year: unknown): year is number {
  return typeof year === "number" && Number.isInteger(year) && year >= 1;
}

export function validateTimeline(timeline: Timeline) {
  if (!validTimelineYear(timeline.startYear)) throw new Error("请输入有效的首页起始年份");
  if (timeline.aboutStartYear !== undefined && !validTimelineYear(timeline.aboutStartYear)) {
    throw new Error("请输入有效的关于页起始年份");
  }
  for (const { groups } of timeline.years) {
    for (const { cases } of groups) {
      if (cases.some(item => item.home !== undefined && typeof item.home !== "boolean")) {
        throw new Error("首页显示必须为布尔值");
      }
    }
  }
}
type LegacyBay = TimelineCase & { year: number; brandCn: string; brandEn: string };

export function migrateTimeline(source: Timeline | { bays: LegacyBay[] }, cases: PortfolioCase[]): Timeline {
  if ("years" in source) return source;
  const years: TimelineYear[] = [];
  const brands = new Map<string, string>();
  for (const bay of source.bays) {
    const { year, brandCn, brandEn, ...member } = bay;
    let column = years.find(row => row.year === year);
    if (!column) { column = { year, groups: [] }; years.push(column); }
    const brand = cases.find(item => item.id === bay.id)?.brandName || brandCn;
    const id = brands.get(brand) || "g-" + bay.id.toLowerCase();
    brands.set(brand, id);
    let group = column.groups.find(entry => entry.id === id);
    if (!group) {
      group = { id, brandCn, brandEn, order: column.groups.length + 1, cases: [] };
      column.groups.push(group);
    }
    group.cases.push(member);
  }
  return { startYear: 2020, years: years.sort((a, b) => a.year - b.year) };
}

export function chronological(timeline: Timeline) {
  return [...timeline.years].sort((a, b) => a.year - b.year).map(row => ({
    ...row, groups: [...row.groups].sort((a, b) => a.order - b.order),
  }));
}

export function timelineForView(timeline: Timeline, view: TimelineView): TimelineYear[] {
  const start = view === "home" ? timeline.startYear : timeline.aboutStartYear ?? defaultAboutStartYear;
  return chronological(timeline).filter(row => row.year >= start).map(row => ({
    ...row,
    groups: row.groups.map(group => ({
      ...group,
      cases: group.cases.filter(item => view === "about" || item.home !== false),
    })).filter(group => group.cases.length > 0),
  })).filter(row => row.groups.length > 0);
}

export function brandBooks(timeline: Timeline) {
  const books = new Map<string, { id: string; name: string; from: number; to: number; members: { id: string; year: number }[] }>();
  for (const { year, groups } of chronological(timeline)) {
    for (const group of groups) {
      const book = books.get(group.id) ?? { id: group.id, name: group.brandCn, from: year, to: year, members: [] };
      book.to = year;
      book.members.push(...group.cases.map(({ id }) => ({ id, year })));
      books.set(group.id, book);
    }
  }
  return [...books.values()];
}
export type BrandBook = ReturnType<typeof brandBooks>[number];
