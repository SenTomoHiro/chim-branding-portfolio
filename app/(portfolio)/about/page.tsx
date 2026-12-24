import { ProjectArchive } from "../project-archive";
import type { Metadata } from "next";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { familyCraft, craftDescription, craftTitle } from "../craft/copy";
import { projects } from "../project-data";
import { CollaborationFaq, ContactDetails, studioDescription } from "../studio";
import { workPath } from "../work/paths";
import { WorkPicture } from "../work/picture";

export const metadata: Metadata = {
  title: "关于晴和",
  description: studioDescription,
  alternates: { canonical: canonicalUrl("/about/") },
};

export default function AboutPage() {
  const project = projects.find(item => item.id === "N023");
  return <main id="main-content" className="ed-wrap">
    <header className="ed-page-heading">
      <h1>关于晴和</h1>
      <p>{studioDescription}</p>
    </header>
    {project?.image && <figure className="ed-about-image">
      <a href={assetPath(workPath(project.id))}>
        <WorkPicture image={project.image} alt={`查看${project.brandName}案例`} role="cover" />
      </a>
      <figcaption>{project.brandName}</figcaption>
    </figure>}
    <section className="ed-section ed-split" id="corridor">
      <h2>2018 至今</h2>
      <div><p>CHIM 晴和，一间为茶饮与餐饮做品牌设计的工作室。</p>
        <ProjectArchive view="about" /></div>
    </section>
    <section className="ed-section ed-split" id="craft">
      <h2>{craftTitle}</h2>
      <div>
        <p>{craftDescription}</p>
        {project && <>
          <p>{familyCraft.N023.description}</p>
          <a className="ed-link" href={assetPath(workPath(project.id))}>查看{project.brandName}案例 <span aria-hidden="true">↗</span></a>
        </>}
      </div>
    </section>
    <CollaborationFaq />
    <section className="ed-section" id="contact" aria-labelledby="about-contact">
      <h2 id="about-contact">联系晴和</h2>
      <ContactDetails />
    </section>
  </main>;
}
