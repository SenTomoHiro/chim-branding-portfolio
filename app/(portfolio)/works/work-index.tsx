"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/site-path";
import { ProjectRow, type ProjectSummary } from "../project-row";
import { filters, matchesFilter, moveSharedFirstToEnd, type Filter } from "./filters";
import selection from "../selection.json";
import { useLens } from "./use-lens";

const batch = 24;
const stateKey = "chim.works";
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
  const [filterOpen, setFilterOpen] = useState(false);
  const filterPanelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const filterBox = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const perf = useRef<HTMLOutputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const pending = useRef<number | null>(null);
  const restore = useRef<ReturnState | null>(null);
  // Preserve the saved order, then show the other eligible cases in catalog order.
  const order = new Map([...new Set([...selection[filter], ...selection.featured])].map((id, i) => [id, i]));
  const results = projects.filter(project => matchesFilter(project, filter))
    .sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size));
  const allOrder = new Map([...new Set([...selection.all, ...selection.featured])].map((id, i) => [id, i]));
  const allFirstId = filter === "drinks"
    ? projects.filter(project => matchesFilter(project, "all"))
      .sort((a, b) => (allOrder.get(a.id) ?? allOrder.size) - (allOrder.get(b.id) ?? allOrder.size))[0]?.id
    : undefined;
  // Keep the first static frame distinct between the complete index and the drinks filter.
  const visibleResults = filter === "drinks" ? moveSharedFirstToEnd(results, allFirstId) : results;
  const shown = Math.min(limit, visibleResults.length);
  const currentLabel = filters.find(([value]) => value === filter)?.[1] ?? "全部";
  useLens(grid, perf);

  useEffect(() => {
    if (!filterOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!filterBox.current?.contains(event.target as Node)) setFilterOpen(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setFilterOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", onEscape);
    };
  }, [filterOpen]);

  useEffect(() => {
    if (!ready || !grid.current || !("IntersectionObserver" in window) || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const copy = entry.target as HTMLElement;
        observer.unobserve(copy);
        if (copy.dataset.revealed) continue;
        copy.dataset.revealed = "true";
        if (entry.boundingClientRect.top < innerHeight * .30) continue;
        copy.animate(
          [{ opacity: 0, transform: "translateY(28px)" }, { opacity: 1, transform: "translateY(0)" }],
          { duration: 800, easing: "cubic-bezier(.22, .72, .2, 1)" },
        );
      }
    }, { rootMargin: "0px 0px -15% 0px" });
    grid.current.querySelectorAll(".ed-project-copy:not([data-revealed])").forEach(copy => observer.observe(copy));
    return () => observer.disconnect();
  }, [ready, filter, shown]);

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
    <div className="bl-works-toolbar">
      <div className="bl-works-filter" ref={filterBox} data-open={filterOpen}>
        <button className="bl-works-filter-toggle" type="button" ref={toggle}
          data-filtered={filter !== "all"}
          aria-label={`筛选作品，当前分类${currentLabel}`}
          aria-expanded={filterOpen} aria-controls={filterPanelId}
          onClick={() => setFilterOpen(open => !open)}>
          <svg className="bl-works-filter-icon" aria-hidden="true" viewBox="0 0 20 20" fill="none">
            <path d="M2 6h5m4 0h7M2 14h9m4 0h3" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="9" cy="6" r="2" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="13" cy="14" r="2" stroke="currentColor" strokeWidth="1.4" />
          </svg>
          <span>{filter === "all" ? "全部作品" : currentLabel}</span>
          <i aria-hidden="true" />
        </button>
        <div id={filterPanelId} className="bl-works-filter-panel"
          inert={!filterOpen} aria-hidden={!filterOpen}>
          <div className="bl-works-filter-body" role="group" aria-label="筛选作品">
            {filters.map(([value, label]) => <button key={value} type="button"
              aria-pressed={value === filter} onClick={() => select(value)}>{label}</button>)}
          </div>
        </div>
      </div>
      <p className="bl-works-count" role="status">{loading ? "正在加载作品" :
        visibleResults.length === 0 ? "这个分类暂无作品" :
          shown === visibleResults.length ? `${currentLabel} · ${shown} 个作品` : `${currentLabel} · 已显示 ${shown} / ${visibleResults.length} 个作品`}</p>
    </div>
    <div ref={grid} className="bl-works-list">
      {visibleResults.slice(0, limit).map(project => <ProjectRow key={project.id} project={project} fromIndex />)}
    </div>
    <output ref={perf} className="bl-works-perf" hidden />
    {shown < visibleResults.length && <div className="ed-load" ref={sentinel}>
      <button type="button" className="ed-link" disabled={loading} onClick={loadMore}>加载更多 <span aria-hidden="true">↓</span></button>
    </div>}
    <noscript><p><a className="ed-link" href={assetPath("/legacy/")}>查看完整作品归档</a></p></noscript>
  </div>;
}
