import destinations from "../data/retired-works.json" with { type: "json" };

// Targets are root-relative. The caller adds the deployment prefix once.
export const workRedirects: ReadonlyMap<string, string> = new Map(Object.entries(destinations));
export const retiredWorkPath = (id: string) => workRedirects.get(id.toUpperCase());
