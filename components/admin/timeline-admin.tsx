"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { caseFullTitle } from "@/lib/case-title";
import { getCaseCover } from "@/lib/case-media";
import { retiredWorkPath } from "@/lib/retired-works";
import { moveIdOver } from "@/lib/reorder";
import { contentMediaUrl } from "@/lib/runtime-content";
import { assetPath } from "@/lib/site-path";
import { CASE_CATEGORIES, formatCaseMetadata } from "@/lib/taxonomy";
import { chronological, defaultAboutStartYear, timelineForView, validTimelineYear, type Timeline, type TimelineCase, type TimelineView, type TimelineYear, type BrandGroup } from "@/lib/timeline";
import type { PortfolioCase } from "@/lib/types";
import { CaseSearch, matchesCaseSearch } from "./case-search";
import { useLiveSortable } from "./use-live-sortable";

type Manifest = Record<string, { variants: { webp: string }[] }>;
type Placement = { year: number; group: BrandGroup; member: TimelineCase };

function MediaEditor({ member, manifest, change }: { member: TimelineCase; manifest: Manifest; change: (patch: Partial<TimelineCase>) => void }) {
  const [open, setOpen] = useState(false);
  const keys = Object.keys(manifest).filter(key => key.startsWith("media/cases/") && manifest[key].variants.length);
  function picker(label: string, value: string, choose: (value: string) => void) {
    const preview = manifest[value]?.variants[0]?.webp;
    return <label>{label}<select value={value} onChange={e => choose(e.target.value)}>
      <option value="" disabled>选择已构建的媒体</option>
      {value && !keys.includes(value) && <option value={value}>{value}</option>}
      {keys.map(key => <option key={key} value={key}>{key.slice(11)}</option>)}
    </select>{preview && <img src={assetPath(preview)} width={96} alt={label} />}</label>;
  }
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>时间轴选图</summary>{open && <>
    {picker("主图", member.hero, hero => change({ hero }))}
    {member.thumbs.map((key, i) => <div key={i}>{picker("缩略图 " + (i + 1), key, next => change({ thumbs: member.thumbs.map((v,j) => i === j ? next : v) }))}
      <button type="button" onClick={() => change({ thumbs: member.thumbs.filter((_,j) => j !== i) })}>移除缩略图</button></div>)}
    {picker("添加缩略图", "", key => change({ thumbs: [...member.thumbs, key] }))}
  </>}</details>;
}

function locate(timeline: Timeline) {
  return new Map(timeline.years.flatMap(({ year, groups }) => groups.flatMap(group =>
    group.cases.map(member => [member.id, { year, group, member }] as const))));
}

export function TimelineAdmin({ initial, cases, save }: { initial: Timeline; cases: PortfolioCase[]; save: (next: Timeline) => Promise<void> }) {
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState("已保存");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [category, setCategory] = useState("");
  const [membership, setMembership] = useState("");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<TimelineView>("home");
  const [defaultYear, setDefaultYear] = useState(new Date().getFullYear());
  const [manifest, setManifest] = useState<Manifest>({});
  const [mediaError, setMediaError] = useState("");
  const [options, setOptions] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");
  const saved = useMemo(() => locate(initial), [initial]);
  const memory = useRef(new Map<string, Placement>());
  const assigned = useMemo(() => locate(draft), [draft]);
  const byId = useMemo(() => new Map(cases.map(item => [item.id, item])), [cases]);
  const groups = draft.years.flatMap(row => row.groups);
  const library = new Map(groups.map(group => [group.id, group]));
  const latest = Math.max(new Date().getFullYear(), ...draft.years.map(row => row.year));
  const earliest = Math.min(defaultAboutStartYear, ...draft.years.map(row => row.year));
  const years = Array.from({ length: latest - earliest + 1 }, (_, i) => i + earliest);
  const visible = cases.filter(item => !retiredWorkPath(item.id) && (!category || item.categories.some(c => c === category)) &&
    (!membership || assigned.has(item.id) === (membership === "in")) &&
    matchesCaseSearch(item, query));
  const preview = timelineForView(draft, view);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      const r = await fetch(assetPath("/site-next/images/manifest.json"), { cache: "no-store", signal: controller.signal });
      if (!r.ok) throw Error("图片清单读取失败（HTTP " + r.status + "）");
      setManifest(await r.json()); setMediaError("");
    }
    const run = () => { void refresh().catch(e => { if (!controller.signal.aborted) setMediaError(e.message); }); };
    run(); const timer = setInterval(run, 30000);
    return () => { controller.abort(); clearInterval(timer); };
  }, []);

  function edit(change: (next: Timeline) => void) {
    setDraft(previous => {
      const next = structuredClone(previous);
      change(next);
      next.years = next.years.map(row => ({ ...row, groups: row.groups.filter(g => g.cases.length)
        .map((g,i) => ({ ...g, order: i + 1 })) })).filter(row => row.groups.length).sort((a,b) => a.year - b.year);
      return next;
    });
    setStatus("有未保存修改");
  }
  function place(item: PortfolioCase, year?: number, groupId?: string, newName?: string) {
    const old = assigned.get(item.id);
    if (old) memory.current.set(item.id, old);
    const prior = old || memory.current.get(item.id) || saved.get(item.id);
    const matches = (g: BrandGroup) => g.brandCn === item.brandName || g.cases.some(m => byId.get(m.id)?.brandName === item.brandName);
    const sameYear = draft.years.find(row => row.year === year)?.groups || [];
    const target = groupId ? library.get(groupId) : sameYear.find(matches) || (prior && prior.year === year ? prior.group : groups.find(matches));
    const identity = newName ? crypto.randomUUID() : target?.id || "g-" + item.id.toLowerCase();
    const member = prior?.member || { id: item.id, layout: "plate", hero: item.media.map(a => a.src.replace(/^\//,"")).find(k => manifest[k]?.variants.length) || "", thumbs: [] };
    edit(next => {
      if (old) {
        const oldGroup = next.years.find(row => row.year === old.year)!.groups.find(g => g.id === old.group.id)!;
        oldGroup.cases = oldGroup.cases.filter(m => m.id !== item.id);
      }
      if (year === undefined) return;
      let row = next.years.find(row => row.year === year);
      if (!row) { row = { year, groups: [] }; next.years.push(row); }
      let group = row.groups.find(g => g.id === identity);
      if (!group) {
        group = { id: identity, brandCn: newName || target?.brandCn || item.brandName, brandEn: newName ? "" : target?.brandEn || "", order: row.groups.length + 1, cases: [] };
        row.groups.push(group);
      }
      group.cases.push(member);
    });
  }
  function updateGroup(year: number, id: string, change: (g: BrandGroup, row: TimelineYear) => void) {
    edit(next => { const row = next.years.find(row => row.year === year)!; change(row.groups.find(g => g.id === id)!, row); });
  }
  const dragGroups = useLiveSortable((a,b) => {
    const [year,id] = a.split("/"); const [to,target] = b.split("/");
    if (year === to) updateGroup(Number(year), id, (_,row) => { row.groups = moveIdOver(row.groups,id,target); });
  });
  const dragMembers = useLiveSortable((a,b) => {
    const p = assigned.get(a), q = assigned.get(b);
    if (p && q && p.year === q.year && p.group.id === q.group.id) updateGroup(p.year,p.group.id,g => { g.cases = moveIdOver(g.cases,a,b); });
  });
  function merge(year: number, id: string) {
    updateGroup(year, id, (g,row) => {
      const destination = row.groups.find(entry => entry.id === mergeTarget);
      if (destination && destination.id !== id) { destination.cases.push(...g.cases); g.cases = []; }
    });
    setOptions(""); setMergeTarget("");
  }
  async function submit() {
    if (busy.current) return;
    busy.current = true; setSaving(true); setStatus("保存中…");
    try { await save(draft); setStatus("保存成功"); }
    catch (e) { setStatus("保存失败：" + (e instanceof Error ? e.message : "请重试")); }
    finally { busy.current = false; setSaving(false); }
  }
  return <main className="adminPage timelineAdmin"><fieldset disabled={saving}>
    <section className="adminTitle"><div><p>Content / Timeline</p><h1>时间轴</h1></div>
      <div><span role="status">{status}</span> <button className="primaryButton" disabled={draft === initial || !validTimelineYear(draft.startYear) || !validTimelineYear(draft.aboutStartYear ?? defaultAboutStartYear)} onClick={submit}>保存时间轴</button></div></section>
    <section className="formSection"><label>首页起始年份<input type="number" min={1} value={draft.startYear || ""} onChange={e => edit(next => { next.startYear = Number(e.target.value); })} /></label><p>早于该年份的案例不显示，数据保留。</p>
      <label>关于页起始年份<input type="number" min={1} value={draft.aboutStartYear === 0 ? "" : draft.aboutStartYear ?? defaultAboutStartYear}
        onChange={event => edit(next => { next.aboutStartYear = Number(event.target.value); })} /></label>
      <p>关于页显示该年份及之后的全部案例。</p>
    </section>
    <section className="formSection"><div className="pdfAdminFilters timelineFilters">
      <label>品类<select value={category} onChange={e => setCategory(e.target.value)}><option value="">全部</option>{CASE_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.value === "drinks" ? "茶饮" : c.zh}</option>)}</select></label>
      <label>时间轴状态<select value={membership} onChange={e => setMembership(e.target.value)}><option value="">全部</option><option value="in">已加入</option><option value="out">未加入</option></select></label>
      <CaseSearch value={query} onChange={setQuery} />
      <label>默认年份<select value={defaultYear} onChange={e => setDefaultYear(+e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></label></div>
      {mediaError && <p role="alert">{mediaError}</p>}
      {visible.map(item => {
        const p = assigned.get(item.id), cover = getCaseCover(item);
        const rowYear = p?.year ?? memory.current.get(item.id)?.year ?? saved.get(item.id)?.year ?? defaultYear;
        const local = draft.years.find(row => row.year === rowYear)?.groups || [];
        return <article className="timelineRow" key={item.id} data-case={item.id}>
          <div className="timelineMembership">
            <label><input type="checkbox" checked={!!p} onChange={e => place(item, e.target.checked ? rowYear : undefined)} />进入时间轴</label>
            <label><input type="checkbox" checked={(p?.member ?? memory.current.get(item.id)?.member ?? saved.get(item.id)?.member)?.home !== false}
              disabled={!p} onChange={event => {
                const home = event.target.checked;
                if (p) updateGroup(p.year, p.group.id, group => { group.cases.find(member => member.id === item.id)!.home = home; });
              }} />首页显示</label>
          </div>
          {cover && <img loading="lazy" src={contentMediaUrl(cover.src)} alt="" />}
          <div><strong>{caseFullTitle(item)}</strong><small>{formatCaseMetadata(item)} · {item.published ? "已发布" : "草稿"}</small></div>
          <label>年份<select disabled={!p} value={rowYear} onChange={e => place(item,+e.target.value)}>{[...new Set([rowYear,...years])].sort().map(y => <option key={y}>{y}</option>)}</select></label>
          <label>品牌组<select disabled={!p} value={p?.group.id || ""} onChange={e => {
            if (e.target.value === "+") { const name = window.prompt("新组名称",item.brandName)?.trim(); if (name) place(item,rowYear,undefined,name); }
            else place(item,rowYear,e.target.value);
          }}><option hidden value="">选择组</option>{local.map(g => <option key={g.id} value={g.id}>{g.brandCn}</option>)}
          <optgroup label="复用其他年份品牌组">{[...library.values()].filter(g => !local.some(x => x.id === g.id)).map(g => <option key={g.id} value={g.id}>{g.brandCn}</option>)}</optgroup><option value="+">＋ 新建组</option></select></label>
          {p && <MediaEditor member={p.member} manifest={manifest} change={patch => updateGroup(p.year,p.group.id,g => Object.assign(g.cases.find(m => m.id === item.id)!,patch))} />}
        </article>;
      })}{!visible.length && <p>没有符合条件的案例。</p>}</section>
    <section className="formSection">
      <h2>时间轴预览</h2>
      <div className="timelineViewOptions" role="group" aria-label="预览视图">
        <button type="button" aria-pressed={view === "home"} onClick={() => setView("home")}>首页视图</button>
        <button type="button" aria-pressed={view === "about"} onClick={() => setView("about")}>关于页视图</button>
      </div>
      <div className="timelinePreview" data-view={view}>
        {preview.map(row => <section key={row.year} data-year={row.year}>
          <h3>{row.year} · {row.groups.length} 组 · {row.groups.reduce((total, group) => total + group.cases.length, 0)} 案例</h3>
          {row.groups.map(group => <div key={group.id} className="timelineGroup">
            <strong>{group.brandCn}</strong>
            <ul>{group.cases.map(member => <li key={member.id} data-member={member.id}>{byId.has(member.id) ? caseFullTitle(byId.get(member.id)!) : member.id + "（已删除）"}</li>)}</ul>
          </div>)}
        </section>)}
        {!preview.length && <p>没有符合条件的案例。</p>}
      </div>
      <details className="timelineManage"><summary>管理全部分组</summary>
        <div className="timelinePreview">{chronological(draft).map(row => {
      return <details key={row.year} open={row.year >= draft.startYear}><summary>{row.year} · {row.groups.length} 组 · {row.groups.reduce((n,g) => n + g.cases.length,0)} 案例</summary>
        {row.groups.length > 4 && <p className="timelineWarning">本年超过 4 个品牌组</p>}
        {row.groups.map(g => {
          const key = row.year + "/" + g.id;
          return <article className="timelineGroup" key={g.id} {...dragGroups.rowProps(key)}>
            <header><button aria-label={"拖动组 " + g.brandCn} {...dragGroups.handleProps(key)}>⠿</button><strong>{g.brandCn}</strong>
              <button aria-label={g.brandCn + " 组操作"} onClick={() => { setOptions(options === key ? "" : key); setMergeTarget(""); }}>⋯</button></header>
            {options === key && <div><label>组名<input defaultValue={g.brandCn} onBlur={e => {
              const name = e.target.value.trim(); if (name && name !== g.brandCn) edit(next => next.years.forEach(y => y.groups.filter(group => group.id === g.id).forEach(group => { group.brandCn = name; })));
            }} /></label><label>合并到其他组<select value={mergeTarget} onChange={e => setMergeTarget(e.target.value)}><option value="">选择目标组</option>{row.groups.filter(x => x.id !== g.id).map(x => <option value={x.id} key={x.id}>{x.brandCn}</option>)}</select></label><button disabled={!mergeTarget} onClick={() => merge(row.year,g.id)}>合并</button></div>}
            {g.cases.length > 4 && <p className="timelineWarning">组内超过 4 个案例</p>}
            <div className="timelineMembers">{g.cases.map(m => <div key={m.id} {...dragMembers.rowProps(m.id)}><button {...dragMembers.handleProps(m.id)} aria-label={"拖动案例 " + m.id}>⠿</button>{byId.has(m.id) ? caseFullTitle(byId.get(m.id)!) :
              <>{m.id}（已删除）<button type="button" onClick={() => updateGroup(row.year, g.id, group => { group.cases = group.cases.filter(member => member.id !== m.id); })}>从时间轴移除</button></>}</div>)}</div>
          </article>;
        })}</details>;
    })}</div></details></section>
  </fieldset></main>;
}
