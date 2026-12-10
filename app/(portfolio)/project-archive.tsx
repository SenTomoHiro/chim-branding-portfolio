import timeline from "@/data/corridor.json";
import { caseFullTitle } from "@/lib/case-title";
import { assetPath } from "@/lib/site-path";
import { timelineForView, type TimelineView } from "@/lib/timeline";
import { works } from "./catalog";
import { workPath } from "./work/paths";

const byId = new Map(works.map(item => [item.id, item]));

export function ProjectArchive({ view }: { view: TimelineView }) {
  const years = timelineForView(timeline, view).flatMap(year => {
    const entries = year.groups.flatMap(group => group.cases.flatMap(({ id }) => byId.get(id) ?? []));
    return entries.length ? [{ year: year.year, entries }] : [];
  });
  if (!years.length) return null;

  return <details className="ed-archive" id={view === "home" ? "corridor" : undefined}>
    <summary>历年项目</summary>
    {years.map(({ year, entries }) => <div className="ed-archive-year" key={year}>
      <h3>{year}</h3>
      <ul>{entries.map(item => <li key={item.id}>
        <a href={assetPath(workPath(item.id))}>{caseFullTitle(item)}</a>
      </li>)}</ul>
    </div>)}
  </details>;
}
