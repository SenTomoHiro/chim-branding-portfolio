import type { Metadata } from "next";
import { assetPath } from "@/lib/site-path";
import { ContactEnding } from "../closing/closing";
import "../site-next.css";

export const metadata: Metadata = { title: "联系" };

export default function ContactPage() {
  return <main className="site-next">
    <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
    <ContactEnding />
  </main>;
}
