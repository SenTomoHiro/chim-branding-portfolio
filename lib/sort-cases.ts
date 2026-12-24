import type { Business, CaseCategory, ContentData, PortfolioCase } from "./types";

export const isPhotographyCase = (item: PortfolioCase) => item.business === "photography";
export const getBrandingCases = (cases: PortfolioCase[]) => cases.filter((item) => item.business === "branding");
export const getPhotographyCases = (cases: PortfolioCase[]) => cases.filter(isPhotographyCase);

export function sortPublishedCases(
  cases: PortfolioCase[],
  defaultOrder: string[],
) {
  const published = new Map(cases.filter((item) => item.published).map((item) => [item.id, item]));
  const seen = new Set<string>();
  const ordered: PortfolioCase[] = [];

  for (const id of defaultOrder) {
    const item = published.get(id);
    if (item && !seen.has(id)) {
      ordered.push(item);
      seen.add(id);
    }
  }

  for (const item of cases) {
    if (item.published && !seen.has(item.id)) {
      ordered.push(item);
      seen.add(item.id);
    }
  }
  return ordered;
}

export function getPublishedCases(
  cases: PortfolioCase[],
  orders: Pick<import("./types").ContentData, "defaultOrder" | "photographyCaseOrder">,
  { business, category }: { business: Business; category?: CaseCategory },
) {
  const order = business === "photography" ? orders.photographyCaseOrder : orders.defaultOrder;
  return sortPublishedCases(
    cases.filter((item) => item.business === business && (!category || item.categories.includes(category))),
    order,
  );
}

// The desk and both public builds use the same cross-business order.
// Old snapshots without ranks keep their original library positions.
export function libraryOrder(data: ContentData) {
  const ranks = new Map(data.cases.map(c => [c.id, c.libraryRank ?? Number.MAX_SAFE_INTEGER]));
  return [...new Set([...data.defaultOrder, ...data.photographyCaseOrder, ...ranks.keys()])]
    .filter(id => ranks.has(id))
    .sort((a, b) => ranks.get(a)! - ranks.get(b)!);
}

export function publicLibrary(data: ContentData) {
  return sortPublishedCases(data.cases, libraryOrder(data));
}

export function inOrder(order: string[], members: string[]) {
  const selected = new Set(members);
  return order.filter(id => selected.has(id));
}

// A filtered move permutes only the visible slots, including across pages.
export function moveWithin(order: string[], visible: string[], from: number, to: number) {
  const subset = inOrder(order, visible);
  if (from === to || !subset[from] || !subset[to]) return order;
  const members = new Set(subset);
  subset.splice(to, 0, subset.splice(from, 1)[0]);
  let index = 0;
  return order.map(id => members.has(id) ? subset[index++] : id);
}
