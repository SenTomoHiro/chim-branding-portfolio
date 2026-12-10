import type { Metadata } from "next";
import { canonicalUrl } from "@/lib/site-path";
import { ContactDetails } from "../studio";

export const metadata: Metadata = {
  title: "联系晴和",
  alternates: { canonical: canonicalUrl("/contact/") },
  openGraph: { title: "CHIM 晴和｜联系", url: canonicalUrl("/contact/"), type: "website" },
};

export default function ContactPage() {
  return <main id="main-content" className="ed-wrap">
    <header className="ed-page-heading"><h1>联系晴和</h1></header>
    <section className="ed-contact-page" id="contact" aria-label="联系方式"><ContactDetails /></section>
  </main>;
}
