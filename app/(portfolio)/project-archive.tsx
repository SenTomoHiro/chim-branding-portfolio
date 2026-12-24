import { caseFullTitle } from "@/lib/case-title";
import { assetPath } from "@/lib/site-path";
import { featuredProjects } from "./project-data";
import { workPath } from "./work/paths";

export function ProjectArchive() {
  if (!featuredProjects.length) return null;
  return <details className="ed-archive" id="corridor">
    <summary>历年项目 <span>{featuredProjects.length}</span></summary>
    <ol>{featuredProjects.map(item => <li key={item.id}>
      <a href={assetPath(workPath(item.id))} data-featured-id={item.id}>
        <span>{caseFullTitle(item)}</span>
        {item.year && <time dateTime={String(item.year)}>{item.year}</time>}
        <span aria-hidden="true">↗</span>
      </a>
    </li>)}</ol>
  </details>;
}
