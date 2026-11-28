"use client";

import { useSearchParams } from "next/navigation";

export function CaseId({ works }: { works: {id: string; title: string}[] }) {
  const params = useSearchParams();
  const id = params.get("id")?.toLowerCase();
  return <h1>{works.find(item => item.id.toLowerCase() === id)?.title || "找不到这个案例"}</h1>;
}
