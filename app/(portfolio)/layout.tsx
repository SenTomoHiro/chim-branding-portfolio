import { assetPath } from "@/lib/site-path";
import { BrandlicPointer } from "./brandlic-pointer";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./studio";
import "./editorial.css";
import "./brandlic-shell.css";

export default function PortfolioLayout({ children }: { children: React.ReactNode }) {
  return <div className="ed-site bl-site" id="top">
    <link rel="stylesheet" href={assetPath("/fonts/site-next/faces.css")} precedence="site-next-fonts" />
    <a className="ed-skip" href="#main-content">跳至正文</a>
    <SiteHeader />
    {children}
    <SiteFooter />
    <BrandlicPointer />
  </div>;
}
