import { Suspense } from "react";
import { works } from "../catalog";
import { caseFullTitle } from "@/lib/case-title";
import { CaseId } from "./case-id";
import "../site-next.css";

export const metadata = { title: "案例详情" };

export default function WorkPlaceholder() {
  return <main className="site-next" style={{ minHeight: "100dvh", padding: "var(--gutter)" }}>
    <Suspense><CaseId works={works.map(item => ({ id: item.id, title: caseFullTitle(item) }))} /></Suspense>
  </main>;
}
