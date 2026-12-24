// Historical brand groupings retained for the separate print renderer.
export type TimelineCase = { id: string; layout?: string; hero: string; thumbs: string[]; home?: boolean };
export type BrandGroup = { id: string; brandCn: string; brandEn: string; order: number; cases: TimelineCase[] };
export type TimelineYear = { year: number; groups: BrandGroup[] };
export type Timeline = { startYear: number; aboutStartYear?: number; years: TimelineYear[] };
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
