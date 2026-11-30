import type { Metadata } from "next";
import { assetPath, canonicalUrl } from "@/lib/site-path";
import { ContactEnding } from "../closing/closing";

export const metadata: Metadata = {
  title: "联系",
  alternates: { canonical: canonicalUrl("/contact/") },
  openGraph: { title: "CHIM 晴和｜联系", url: canonicalUrl("/contact/"), type: "website" },
};

export default function ContactPage() {
  return <main className="site-next">
    <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
    <ContactEnding />
  </main>;
}
