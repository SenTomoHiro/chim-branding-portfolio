import type { PortfolioCase } from "./types";

export type TimelineCase = { id: string; layout?: string; hero: string; thumbs: string[] };
export type BrandGroup = { id: string; brandCn: string; brandEn: string; order: number; cases: TimelineCase[] };
export type TimelineYear = { year: number; groups: BrandGroup[] };
export type Timeline = { startYear: number; years: TimelineYear[] };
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
