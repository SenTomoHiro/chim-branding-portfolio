import { Suspense } from "react";
import type { Metadata } from "next";
import { RuntimeBrandPrintPage } from "@/components/runtime-print-page";
import { RuntimeLoading } from "@/components/runtime-state";

export const metadata: Metadata = { title: "品牌组 PDF", robots: { index: false, follow: false } };
export default function Page() { return <Suspense fallback={<RuntimeLoading label="正在准备 PDF 案例…" />}><RuntimeBrandPrintPage /></Suspense>; }
