import type { Metadata } from "next";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { getCaseCover, getCaseHero } from "@/lib/case-media";
import { caseFullTitle } from "@/lib/case-title";
import { ScrollHero } from "../brandlic-home";
import { works } from "../catalog";
import { caseMotion } from "../motion/revision";
import { ProjectArchive } from "../project-archive";
import { featuredProjects, imageFor } from "../project-data";
import { SlotVideo } from "../slot-video";
import { CollaborationFaq, ContactDetails, studioDescription } from "../studio";
import type { VideoSlot } from "../video-slots";
import { workPath } from "../work/paths";
import { WorkPicture } from "../work/picture";
import "../brandlic-home.css";
import "./about.css";

export const metadata: Metadata = {
  title: "关于晴和",
  description: studioDescription,
  alternates: { canonical: canonicalUrl("/about/") },
};

function film(src: string): VideoSlot {
  return { slot: "about", mp4: src, mobileMp4: src, webm: null, mobileWebm: null,
    loop: true, holdLastFrame: false, fallbackOnly: false, pending: false, poster: { background: "transparent" } };
}

function AboutHero() {
  const item = works.find(work => work.id === featuredProjects[0]?.id);
  const hero = item && caseMotion(item, "hero");
  const cover = item && caseMotion(item, "cover");
  const motion = hero || cover;
  const still = item && ((hero && getCaseHero(item)) || getCaseCover(item) || getCaseHero(item));
  if (!item || !still) return <header className="ed-wrap ed-page-heading">
    <h1>关于晴和</h1><p>{studioDescription}</p>
  </header>;
  return <ScrollHero about description={studioDescription}
    title={<h1 id="bl-home-title" className="bl-hero-title"><span className="bl-hero-reveal"><span>关于晴和</span></span></h1>}
    film={<>
      <WorkPicture image={{ ...imageFor(still.src), animatedSrc: undefined }} poster={motion?.poster}
        alt="" role="cover" sizes="100vw" />
      {motion && <SlotVideo slot={film(motion.src)} fallback={hero && cover ? film(cover.src) : undefined}
        language="zh" resolved />}
      <a className="about-case" href={assetPath(workPath(item.id))} data-about-id={item.id}
        aria-label={"查看案例 · " + caseFullTitle(item)} data-brandlic-cursor="查看">
        <span>{caseFullTitle(item)} <i aria-hidden="true">↗</i></span>
      </a>
    </>} />;
}

export default function AboutPage() {
  return <main id="main-content">
    <AboutHero />
    <div className="ed-wrap">
      <section className="ed-section ed-split" id="studio-history">
        <h2>2018 至今</h2>
        <div><p>CHIM 晴和，一间为茶饮与餐饮做品牌设计的工作室。</p>
          <ProjectArchive /></div>
      </section>
      <CollaborationFaq />
      <section className="ed-section" id="contact" aria-labelledby="about-contact">
        <h2 id="about-contact">联系晴和</h2>
        <ContactDetails />
      </section>
    </div>
  </main>;
}
