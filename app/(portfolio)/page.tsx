import { ProjectArchive } from "./project-archive";
import type { Metadata } from "next";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { homeServices } from "./home-services";
import { featuredProjects } from "./project-data";
import { ProjectRow } from "./project-row";
import { ContactPrompt, studioDescription } from "./studio";
import { workPath } from "./work/paths";
import { WorkPicture } from "./work/picture";

export const metadata: Metadata = {
  title: "茶饮与餐饮品牌设计",
  description: studioDescription,
  alternates: { canonical: canonicalUrl("/") },
  openGraph: { title: "CHIM 晴和｜茶饮与餐饮品牌设计", description: studioDescription, url: canonicalUrl("/"), type: "website" },
};

export default function HomePage() {
  const hero = featuredProjects.find(project => project.image && project.image.width / project.image.height >= 4 / 3)
    ?? featuredProjects.find(project => project.image);

  return <main id="main-content">
    <div className="ed-wrap">
      <header className="ed-page-heading ed-home-heading">
        <h1>为茶饮与餐饮<br />做品牌设计</h1>
        <div>
          <p>从一张菜单，到一家店。</p>
          <a className="ed-link" href={assetPath("/works/")}>浏览作品 <span aria-hidden="true">↗</span></a>
        </div>
      </header>
      {hero?.image && <figure className="ed-home-hero">
        <a href={assetPath(workPath(hero.id))}>
          <WorkPicture image={hero.image} alt={`查看${hero.brandName}案例`} role="cover" sizes="(max-width: 767px) calc(100vw - 32px), min(100vw - 80px, 960px)" />
        </a>
        <figcaption>{[hero.brandName, hero.projectName].filter(Boolean).join(" · ")}</figcaption>
      </figure>}
      <section className="ed-section" id="works" aria-labelledby="featured-title">
        <header className="ed-section-heading"><h2 id="featured-title">精选作品</h2>
          <a className="ed-link" href={assetPath("/works/")}>全部作品 <span aria-hidden="true">↗</span></a>
        </header>
        {featuredProjects.map(project => <ProjectRow key={project.id} project={project} />)}
        <ProjectArchive view="home" />
      </section>
      <section className="ed-section ed-split" id="services" aria-labelledby="home-services-title">
        <div><h2 id="home-services-title">设计服务</h2>
          <a className="ed-link" href={assetPath("/services/")}>查看服务 <span aria-hidden="true">↗</span></a>
        </div>
        <ul className="ed-services-list">
          {homeServices.map(service => <li key={service.title}><strong>{service.title}</strong><span>{service.description}</span></li>)}
          <li><strong>商业摄影</strong></li>
        </ul>
      </section>
    </div>
    <ContactPrompt />
  </main>;
}
