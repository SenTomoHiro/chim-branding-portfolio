import type { Metadata } from "next";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { BrandlicHomeHero, HomeFilm } from "./brandlic-home";
import { ProjectArchive } from "./project-archive";
import { featuredProjects, projects } from "./project-data";
import { ProjectRow } from "./project-row";
import { ContactPrompt, studioDescription } from "./studio";
import { filters, matchesFilter } from "./works/filters";
import "./brandlic-home.css";

export const metadata: Metadata = {
  title: "茶饮与餐饮品牌设计",
  description: studioDescription,
  alternates: { canonical: canonicalUrl("/") },
  openGraph: { title: "CHIM 晴和｜茶饮与餐饮品牌设计", description: studioDescription, url: canonicalUrl("/"), type: "website" },
};

export default function HomePage() {
  const brandProjects = projects.filter(project => project.business === "branding");
  const statistics = [
    { value: brandProjects.length, name: "个品牌作品" },
    { value: brandProjects.filter(project => project.categories.includes("drinks")).length, name: "个茶饮作品" },
    { value: brandProjects.filter(project => project.categories.includes("food")).length, name: "个餐饮作品" },
    { value: projects.length - brandProjects.length, name: "个摄影作品" },
  ];

  return <main id="main-content" className="bl-home">
    <BrandlicHomeHero description={studioDescription} />
    <section className="bl-home-facts" id="studio-facts" aria-labelledby="bl-facts-title">
      <div className="ed-wrap bl-facts-inner">
        <h2 id="bl-facts-title">数字与事实</h2>
        <dl className="bl-facts-grid">
          {statistics.filter(item => item.value > 0).map(item => <div key={item.name}>
            <dt>{item.name}</dt>
            <dd>{item.value}</dd>
          </div>)}
        </dl>
        <div className="bl-facts-about">
          <span>关于晴和</span>
          <a href={assetPath("/about/")} data-brandlic-cursor="了解">了解工作室 <span aria-hidden="true">↗</span></a>
        </div>
      </div>
    </section>
    <section id="services" className="ed-wrap bl-home-services" aria-labelledby="bl-home-services-title">
      <h2 id="bl-home-services-title" className="bl-home-label">作品分类</h2>
      {filters.map(([filter, label]) => <a className="bl-service-row" key={filter}
        href={assetPath(filter === "all" ? "/works/" : `/works/?filter=${filter}`)} data-brandlic-cursor="查看">
        <div className="bl-service-copy">
          <h3>{label}<span aria-hidden="true">↗</span></h3>
          <p>{projects.filter(project => matchesFilter(project, filter)).length} 个作品</p>
        </div>
        <div className="bl-service-film" aria-hidden="true">
          <HomeFilm name={filter} />
        </div>
      </a>)}
    </section>
    <section className="ed-wrap bl-home-work" id="works" aria-labelledby="featured-title">
      <header className="bl-home-work-heading">
        <h2 id="featured-title" className="bl-home-label">精选作品</h2>
        <p>从一张菜单，<br />到一家店。</p>
      </header>
      {featuredProjects.map(project => <ProjectRow key={project.id} project={project} />)}
      <ProjectArchive view="home" />
      <a className="bl-home-more ed-link" href={assetPath("/works/")}>全部作品 <span aria-hidden="true">↗</span></a>
    </section>
    <ContactPrompt />
  </main>;
}
