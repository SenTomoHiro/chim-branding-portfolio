import { ChimWordmark } from "@/components/chim-wordmark";
import { assetPath } from "@/lib/site-path";
import { email, questions, wechat } from "./closing/copy";
import { CopyButton } from "./copy-button";
import { navigation } from "./navigation";

export const studioDescription = "茶饮与餐饮品牌的设计与落地，从标志到包装，从开业到长期维护。";

export function ContactPrompt() {
  return <section className="ed-wrap ed-contact-prompt" id="contact">
    <h2>聊聊你的品牌</h2>
    <a className="ed-link" href={assetPath("/contact/")}>联系晴和 <span aria-hidden="true">↗</span></a>
  </section>;
}

export function ContactDetails() {
  return <div className="ed-contact-details">
    <div>
      <dl>
        <dt>邮箱</dt>
        <dd><a href={`mailto:${email}`}>{email}</a> <CopyButton value={email} label="邮箱" /></dd>
        <dt>微信</dt>
        <dd><span>{wechat}</span> <CopyButton value={wechat} label="微信号" /></dd>
        <dt>城市</dt>
        <dd>昆明 · 市内可面谈</dd>
      </dl>
    </div>
    <figure id="wechat">
      <img src={assetPath("/qr/wechat.png")} alt={`微信号 ${wechat} 的二维码`} width={192} height={192} />
      <figcaption>微信扫一扫或长按识别</figcaption>
    </figure>
  </div>;
}

export function CollaborationFaq() {
  return <section className="ed-section ed-split" aria-labelledby="faq-title">
    <h2 id="faq-title">合作问答</h2>
    <div className="ed-faq">{questions.map(([question, lines]) =>
      <details key={question}>
        <summary>{question}</summary>
        {lines.map(line => <p key={line}>{line}</p>)}
      </details>)}</div>
  </section>;
}

export function SiteFooter() {
  return <footer className="bl-footer" id="colophon">
    <div className="ed-wrap">
      <div className="bl-footer-main">
        <a className="bl-footer-logo" href={assetPath("/")} aria-label="CHIM 晴和首页"><ChimWordmark /></a>
        <address>
          <a href={`mailto:${email}`}>{email}</a>
          <a href={assetPath("/contact/#wechat")}>微信 {wechat}</a>
          <span>昆明</span>
        </address>
        <nav aria-label="页脚导航">{navigation.map(([label, path]) =>
          <a key={path} href={assetPath(path)}>{label}</a>)}</nav>
      </div>
      <div className="bl-footer-credit">
        <small>© {new Date().getFullYear()} CHIM 晴和</small>
        <a href="#top">回到顶部 <span aria-hidden="true">↑</span></a>
      </div>
    </div>
  </footer>;
}
