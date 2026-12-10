"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/site-path";
import { ProjectRow, type ProjectSummary } from "../project-row";

const batch = 24;
const stateKey = "chim.works";
const filters = [
  ["all", "全部"], ["drinks", "茶饮"], ["food", "餐饮"],
  ["ip", "IP"], ["photography", "摄影"], ["other", "其他"],
] as const;
type Filter = typeof filters[number][0];
type ReturnState = { filter: Filter; limit: number; top: number; id: string };

function readFilter() {
  const value = new URLSearchParams(location.search).get("filter");
  return filters.find(([filter]) => filter === value)?.[0] ?? "all";
}

export function WorkIndex({ projects }: { projects: ProjectSummary[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(batch);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const pending = useRef<number | null>(null);
  const restore = useRef<ReturnState | null>(null);
  const results = projects.filter(project => filter === "all" ||
    (filter === "photography" ? project.business === "photography" : project.categories.includes(filter)));
  const shown = Math.min(limit, results.length);

  useLayoutEffect(() => {
    const url = new URL(location.href);
    const detailReturn = url.searchParams.has("return");
    const back = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "back_forward";
    let previous = history.state?.[stateKey] as ReturnState | undefined;
    if (detailReturn) {
      try {
        previous = JSON.parse(sessionStorage.getItem(stateKey) ?? "null") ?? undefined;
      } catch {
        previous = undefined;
      }
      url.searchParams.delete("return");
      if (previous?.filter && previous.filter !== "all") url.searchParams.set("filter", previous.filter);
      history.replaceState(history.state, "", url);
    }
    setFilter(readFilter());
    if ((back || detailReturn) && previous && previous.filter === readFilter()) {
      restore.current = previous;
      setLimit(previous.limit);
    }
    setReady(true);
  }, []);

  useLayoutEffect(() => {
    if (!ready || !restore.current) return;
    const { id, top } = restore.current;
    restore.current = null;
    const card = root.current?.querySelector<HTMLElement>(`[data-case-id="${CSS.escape(id)}"]`);
    card?.querySelector("a")?.focus({ preventScroll: true });
    if (card) window.scrollBy({ top: card.getBoundingClientRect().top - top, behavior: "instant" });
  }, [ready, limit]);

  useEffect(() => () => { if (pending.current !== null) cancelAnimationFrame(pending.current); }, []);

  function loadMore() {
    if (pending.current !== null) return;
    setLoading(true);
    pending.current = requestAnimationFrame(() => {
      pending.current = null;
      setLimit(current => current + batch);
      setLoading(false);
    });
  }

  useEffect(() => {
    const marker = sentinel.current;
    if (!ready || !marker || !("IntersectionObserver" in window)) return;
    const mobile = matchMedia("(max-width: 767px)");
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && mobile.matches) loadMore();
    }, { rootMargin: "240px 0px" });
    const observe = () => {
      observer.disconnect();
      if (mobile.matches) observer.observe(marker);
    };
    mobile.addEventListener("change", observe);
    observe();
    return () => { observer.disconnect(); mobile.removeEventListener("change", observe); };
  }, [ready, filter, shown]);

  function select(next: Filter) {
    if (next === filter) return;
    if (pending.current !== null) {
      cancelAnimationFrame(pending.current);
      pending.current = null;
      setLoading(false);
    }
    const url = new URL(location.href);
    if (next === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", next);
    history.replaceState({ ...history.state, [stateKey]: null }, "", url);
    setFilter(next);
    setLimit(batch);
  }

  return <div ref={root} className="ed-index" data-ready={ready} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target as Element;
    const card = target.closest("a")?.closest<HTMLElement>("[data-case-id]");
    if (!card?.dataset.caseId) return;
    const state: ReturnState = { filter, limit, id: card.dataset.caseId, top: card.getBoundingClientRect().top };
    history.replaceState({ ...history.state, [stateKey]: state }, "");
    try { sessionStorage.setItem(stateKey, JSON.stringify(state)); } catch { /* Browser Back still has history state. */ }
  }}>
    <div className="ed-index-bar">
      <div className="ed-filter" role="group" aria-label="筛选作品">
        {filters.map(([value, label]) => <button key={value} type="button"
          aria-pressed={value === filter} onClick={() => select(value)}>{label}</button>)}
      </div>
      <p className="ed-count" role="status">{loading ? "正在加载作品" :
        results.length === 0 ? "这个分类暂无作品" :
          shown === results.length ? `已显示全部 ${shown} 项作品` : `已显示 ${shown} / ${results.length} 项作品`}</p>
    </div>
    {results.slice(0, limit).map(project => <ProjectRow key={project.id} project={project} fromIndex />)}
    {shown < results.length && <div className="ed-load" ref={sentinel}>
      <button type="button" className="ed-link" aria-disabled={loading} onClick={loadMore}>加载更多 <span aria-hidden="true">↓</span></button>
    </div>}
    <noscript><p><a className="ed-link" href={assetPath("/legacy/")}>查看完整作品归档</a></p></noscript>
  </div>;
}
