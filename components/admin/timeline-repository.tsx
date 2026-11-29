"use client";

import { useEffect, useState, type ReactNode } from "react";
import initial from "@/data/corridor.json";
import { migrateTimeline, validateTimeline, type Timeline } from "@/lib/timeline";
import type { PortfolioCase } from "@/lib/types";
import { repositoryApi, adminBranch, writeRepositoryFile } from "./repository-file";

const path = "data/corridor.json";
type Snapshot = { timeline: Timeline; sha?: string };
export function TimelineRepository({ token, cases, children }: {
  token: string; cases: PortfolioCase[];
  children: (timeline: Timeline, save: (next: Timeline) => Promise<void>) => ReactNode;
}) {
  const [file, setFile] = useState<Snapshot>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch(repositoryApi + "/contents/" + path + "?ref=" + encodeURIComponent(adminBranch), {
        headers: { Authorization: "Bearer " + token }, signal: controller.signal, cache: "no-store",
      });
      if (response.status === 404) { setFile({ timeline: initial }); return; }
      if (!response.ok) throw new Error("读取时间轴失败（HTTP " + response.status + "）");
      const body = await response.json();
      const json = new TextDecoder().decode(Uint8Array.from(atob(body.content), c => c.charCodeAt(0)));
      const timeline = migrateTimeline(JSON.parse(json), cases);
      validateTimeline(timeline);
      setFile({ timeline, sha: body.sha });
    }
    setError("");
    void load().catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [token, cases, attempt]);
  async function save(next: Timeline) {
    validateTimeline(next);
    const { sha } = await writeRepositoryFile({ branch: adminBranch, path, headers: { Authorization: "Bearer " + token },
      bytes: new TextEncoder().encode(JSON.stringify(next, null, 2) + "\n"), message: "Update timeline", sha: file?.sha });
    setFile({ timeline: next, sha });
  }
  if (error) return <p role="alert">{error} <button onClick={() => setAttempt(n => n + 1)}>重试</button></p>;
  return file ? children(file.timeline, save) : <p role="status">正在读取时间轴…</p>;
}
