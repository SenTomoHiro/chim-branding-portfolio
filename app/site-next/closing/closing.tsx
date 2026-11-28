import { assetPath } from "@/lib/site-path";
import { email, questions, wechat } from "./copy";
import { ContactCode } from "./contact-code";
import "./closing.css";

export function ContactEnding() {
  return <div className="sn-ending" lang="zh-CN">
    <section id="contact" className="ending-contact" aria-labelledby="contact-title">
      <h2 id="contact-title">聊聊你的品牌</h2>
      <ContactCode />
      <p>微信号 <span lang="en">{wechat}</span>　·　长按识别</p>
      <p>昆明　/　市内可面谈</p>
    </section>
    <section className="ending-faq" aria-labelledby="faq-title">
      <header><span lang="en">FAQ</span><h2 id="faq-title">合作问答</h2></header>
      <div>{questions.map(([question, lines], i) =>
        <details key={question} name="project-faq">
          <summary><span className="faq-number" aria-hidden="true">_0{i + 1}</span><span>{question}</span><i aria-hidden="true" /></summary>
          <div className="faq-answer">{lines.map(line => <p key={line}>{line}</p>)}</div>
        </details>)}</div>
    </section>
    <footer className="ending-footer" id="colophon">
      <div className="colophon-columns">
        <div className="colophon-brand"><strong>CHIM 晴和</strong><span lang="en">Branding Works</span></div>
        <nav aria-label="页脚导航"><h3>分栏导航</h3><a href={assetPath("/site-next/works/")}>作品</a><a href="#site-info">关于</a><a href="#contact">联系</a></nav>
        <div id="site-info"><h3>本站信息</h3><p>思源宋体 / 思源黑体<br />Instrument Serif / Space Grotesk</p><p>图片　Sharp · AVIF / WebP</p><p>动效　GSAP / Lenis / Three.js</p></div>
        <address><h3>联系方式</h3><p>微信　{wechat}</p><p>城市　昆明</p><a href={"mailto:" + email}>{email}</a></address>
      </div>
      <div className="colophon-imprint"><p>© 2026 CHIM 晴和　昆明</p><p>为认真做品牌的人工作</p></div>
      <small>本站不使用 Cookie 追踪。</small>
    </footer>
  </div>;
}

export function Closing() {
  return <>
    <section className="ending-pause" lang="zh-CN"><h2>十年，还在继续</h2></section>
    <div data-placeholder="craft" aria-hidden="true" />
    <ContactEnding />
  </>;
}
