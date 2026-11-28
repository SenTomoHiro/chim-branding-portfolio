import type { Metadata, Viewport } from "next";
import { assetPath } from "@/lib/site-path";
import "./globals.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  title: { default: "CHIM 晴和｜品牌设计", template: "CHIM 晴和｜%s" },
  description: "CHIM 晴和品牌设计案例作品集。",
  openGraph: { title: "CHIM 晴和｜品牌设计", description: "CHIM 晴和品牌设计案例作品集。", type: "website" },
  icons: { icon: assetPath("/favicon.svg") },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN" data-scroll-behavior="smooth"><body>{children}</body></html>;
}
