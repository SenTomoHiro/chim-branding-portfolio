import type { Metadata } from "next";
import { canonicalUrl } from "@/lib/site-path";
import { projects } from "../project-data";
import { ContactPrompt } from "../studio";
import { WorkIndex } from "./work-index";

export const metadata: Metadata = {
  title: "作品索引",
  alternates: { canonical: canonicalUrl("/works/") },
  openGraph: { title: "CHIM 晴和｜作品索引", url: canonicalUrl("/works/"), type: "website" },
};

export default function WorksPage() {
  return <main id="main-content">
    <div className="ed-wrap">
      <header className="ed-page-heading">
        <h1>作品索引</h1>
        <p>茶饮、餐饮品牌设计与商业摄影。</p>
      </header>
      <WorkIndex projects={projects} />
    </div>
    <ContactPrompt />
  </main>;
}
