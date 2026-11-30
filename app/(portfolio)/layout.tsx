import { SiteHeader } from "./site-header";
import "./site-next.css";
import "./site-header.css";

export default function SiteNextLayout({ children }: { children: React.ReactNode }) {
  return <><SiteHeader />{children}</>;
}
