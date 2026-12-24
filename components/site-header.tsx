import { ChimWordmark } from "@/components/chim-wordmark";
import Link from "next/link";
import { DetailCloseButton } from "./detail-close-button";
import { BUSINESSES, CASE_CATEGORIES } from "@/lib/taxonomy";
import type { Business, CaseCategory } from "@/lib/types";

export function SiteHeader({ business = "branding", category, detail = false }: { business?: Business; category?: CaseCategory; detail?: boolean }) {
  return <header className={`siteHeader ${detail ? "detailHeader" : ""}`}>
    <Link className="wordmark" href="/legacy/" aria-label="CHIM 晴和 首页"><ChimWordmark /></Link>
    <div className="headerActions">
      <div className="siteNavigation">
        <nav className="businessNav" aria-label="所属业务">
          {BUSINESSES.map((item) => <Link key={item.value} className={business === item.value ? "active" : ""} href={item.value === "branding" ? "/legacy/" : "/legacy/photo/"}><strong>{item.zh}</strong><span>{item.en}</span></Link>)}
        </nav>
        {business === "branding" && <nav className="categoryNav" aria-label="品牌设计分类">
          {CASE_CATEGORIES.map((item) => <Link key={item.value} className={category === item.value ? "active" : ""} href={`/legacy/${item.value}/`}><strong>{item.zh}</strong><span>{item.en}</span></Link>)}
        </nav>}
      </div>
    </div>
    {detail && <DetailCloseButton fallback={business === "photography" ? "/photo" : "/"} />}
  </header>;
}
