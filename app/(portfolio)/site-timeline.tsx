import catalog from "@/data/corridor.json";
import images from "@/public/site-next/images/manifest.json";
import { timelineForView, validateTimeline, type TimelineView } from "@/lib/timeline";
import { works } from "./catalog";
import { Corridor, type Bay, type Plate } from "./corridor";
import "./corridor.css";

const manifest: Record<string, Plate> = images;
const covers = new Map(works.map(item => [item.id, item.media
  .filter(asset => asset.type === "image").map(asset => asset.src.replace(/^\//, ""))]));

export function SiteTimeline({ view }: { view: TimelineView }) {
  validateTimeline(catalog);
  const bays: Bay[] = timelineForView(catalog, view).flatMap(({ year, groups }) =>
    groups.flatMap(group => {
      const members = group.cases.flatMap(item => {
        const media = covers.get(item.id);
        if (!media) return [];
        const key = [item.hero, ...media].find(key => manifest[key]?.variants.length);
        return key ? [{ item, plate: manifest[key] }] : [];
      });
      const first = members[0];
      if (!first) return [];
      const cluster = members.length > 1;
      return [{
        id: first.item.id, year, brandCn: group.brandCn, brandEn: group.brandEn,
        layout: cluster ? "cluster" : first.item.layout || "plate", hero: first.plate,
        thumbs: cluster ? members.slice(1).map(member => member.plate) : first.item.thumbs.map(key => manifest[key]).filter(Boolean),
        memberIds: members.map(member => member.item.id),
      }];
    }));
  return <Corridor bays={bays} />;
}
