import type { Metadata } from "next";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { homeServices } from "../home-services";
import { questions } from "../closing/copy";
import { CollaborationFaq, ContactPrompt, studioDescription } from "../studio";

export const metadata: Metadata = {
  title: "设计服务",
  description: studioDescription,
  alternates: { canonical: canonicalUrl("/services/") },
};

export default function ServicesPage() {
  return <main id="main-content">
    <div className="ed-wrap">
      <header className="ed-page-heading"><h1>设计服务</h1><p>{studioDescription}</p></header>
      <section className="ed-section ed-split">
        <h2>品牌设计</h2>
        <ul className="ed-services-list">{homeServices.map(service =>
          <li key={service.title}><strong>{service.title}</strong><span>{service.description}</span></li>)}</ul>
      </section>
      <section className="ed-section ed-split">
        <h2>商业摄影</h2>
        <p><a className="ed-link" href={assetPath("/works/?filter=photography")}>查看商业摄影项目 <span aria-hidden="true">↗</span></a></p>
      </section>
      <section className="ed-section ed-split">
        <h2>合作流程</h2>
        <ol className="ed-process">{questions[2][1].map(line => <li key={line}>{line.replace(/^\d+\. /, "")}</li>)}</ol>
      </section>
      <CollaborationFaq />
    </div>
    <ContactPrompt />
  </main>;
}
