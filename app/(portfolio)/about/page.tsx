import type { Metadata } from "next";
import images from "@/public/site-next/images/manifest.json";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { ContactSection, SiteFooter } from "../closing/closing";
import { questions } from "../closing/copy";
import { Craft } from "../craft/craft";
import { craftDescription, craftTitle } from "../craft/copy";
import { SiteTimeline } from "../site-timeline";
import { AboutMotion } from "./about-motion";
import "./about.css";

const titleLines = ["2018 至今，", "只做品牌这一件事"];
const description = "茶饮与餐饮品牌的设计与落地，从标志到包装，从开业到长期维护。";
const pageTitle = `关于 · ${craftTitle}`;
const pageDescription = `${description}${craftTitle}。${craftDescription}`;

export const metadata: Metadata = {
  title: pageTitle,
  alternates: { canonical: canonicalUrl("/about/") },
  description: pageDescription,
  openGraph: { title: `CHIM 晴和｜${pageTitle}`, description: pageDescription, url: canonicalUrl("/about/"), type: "website" },
};

export default function AboutPage() {
  return <>
    <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
    <main className="site-next sn-about" lang="zh-CN">
      <header className="sn-about-hero">
        <p className="sn-about-kicker">关于</p>
        <h1 aria-label={titleLines.join("")}>{titleLines.map(line =>
          <span key={line} className="sn-about-line" aria-hidden="true">
            <span>{line}</span><i />
          </span>)}</h1>
        <p className="sn-about-description">{description}</p>
      </header>
      <SiteTimeline view="about" />
      <Craft manifest={images} />
      <div className="sn-about-veil" aria-hidden="true" />
      <section className="sn-about-process sn-ending" aria-labelledby="about-process-title">
        <h2 id="about-process-title">合作流程</h2>
        <ol>{questions[2][1].map(line => {
          const number = line.slice(0, 2);
          return <li key={line}><span className="sn-about-step-number" aria-hidden="true">{number}</span><span>{line.slice(2)}</span></li>;
        })}</ol>
      </section>
      <div className="sn-ending">
        <ContactSection />
        <SiteFooter />
      </div>
      <AboutMotion />
    </main>
  </>;
}
