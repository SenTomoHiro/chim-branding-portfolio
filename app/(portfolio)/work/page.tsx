import { assetPath, canonicalUrl } from "@/lib/site-path";
import { works } from "../catalog";
import { workPath, workRedirects } from "./paths";
import { WorkUnavailable } from "./unavailable";

export const metadata = {
  title: "案例详情",
  alternates: { canonical: canonicalUrl("/works/") },
  robots: { index: false },
};

export default function WorkEntry() {
  // A static host serves the same HTML for every query string. Only public IDs
  // can resolve to the detail documents generated from the path segment.
  const destinations = works.filter(item => item.published === true)
    .map(({ id }) => [id.toLowerCase(), assetPath(workPath(id))]);
  destinations.push(...Object.entries(workRedirects)
    .map(([id, target]) => [id.toLowerCase(), assetPath(workPath(target))]));
  const lookup = JSON.stringify(destinations).replaceAll("<", "\\u003c");
  const oldEntry = JSON.stringify(assetPath("/site-next/work/"));
  return <>
    <script dangerouslySetInnerHTML={{ __html: `
      (() => {
        let id = new URLSearchParams(location.search).get("id");
        if (!id && document.referrer) {
          const source = new URL(document.referrer);
          if (source.origin === location.origin && source.pathname === ${oldEntry}) {
            id = source.searchParams.get("id");
          }
        }
        const destination = id && new Map(${lookup}).get(id.toLowerCase());
        if (destination) {
          const target = new URL(destination, location.href);
          const search = new URLSearchParams(location.search);
          search.delete("id");
          target.search = search.toString();
          target.hash = location.hash;
          location.replace(target.href);
        }
      })();
    ` }} />
    <WorkUnavailable />
  </>;
}
