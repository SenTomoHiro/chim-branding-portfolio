import type { Metadata } from "next";
import { canonicalUrl } from "@/lib/site-path";
import { projects } from "../project-data";
import { ContactPrompt } from "../studio";
import { WorkIndex } from "./work-index";
import "./brandlic-works.css";

export const metadata: Metadata = {
  title: "作品索引",
  alternates: { canonical: canonicalUrl("/works/") },
  openGraph: { title: "CHIM 晴和｜作品索引", url: canonicalUrl("/works/"), type: "website" },
};

export default function WorksPage() {
  return <main id="main-content" className="bl-works">
    <div className="ed-wrap">
      <header className="bl-works-heading">
        <p className="bl-works-label">精选项目</p>
        <h1 className="bl-works-title" aria-label="作品">
          <span className="bl-works-title-mask" aria-hidden="true">
            <span>作</span><span>品</span>
          </span>
          <i aria-hidden="true" />
        </h1>
        <div className="bl-works-introduction">
          <h2>设计从一张菜单<br />走进一家店。</h2>
          <p>从品牌创立到视觉焕新，做茶饮与餐饮品牌设计、包装和商业摄影。</p>
        </div>
      </header>
      <WorkIndex projects={projects} />
    </div>
    <ContactPrompt />
  </main>;
}
