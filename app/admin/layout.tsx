import { Suspense } from "react";
import { GitHubAdmin } from "@/components/admin/github-pages-admin";

export const metadata = { title: "后台管理", robots: "noindex, nofollow", referrer: "no-referrer" } as const;

export default function Layout() {
  return <div className="adminRoot"><Suspense><GitHubAdmin /></Suspense></div>;
}
