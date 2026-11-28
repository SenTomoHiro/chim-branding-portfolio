"use client";

import { useEffect, useState } from "react";
import initial from "@/data/corridor.json";
import { assetPath } from "@/lib/site-path";
import { adminBranch, repositoryApi, writeRepositoryFile } from "./repository-file";

type Manifest = Record<string, { variants: { webp: string }[] }>;
const path = "data/corridor.json";

export function CorridorImages({ token }: { token: string }) {
  const [catalog, setCatalog] = useState<typeof initial>();
  const [sha, setSha] = useState("");
  const [manifest, setManifest] = useState<Manifest>({});
  const [bayId, setBayId] = useState("");
  const [status, setStatus] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch(repositoryApi + "/contents/" + path + "?ref=" + encodeURIComponent(adminBranch), {
        headers: { Authorization: "Bearer " + token }, signal: controller.signal, cache: "no-store",
      });
      if (!response.ok && response.status !== 404) throw new Error("读取时间轴失败（HTTP " + response.status + "）");
      const file = response.ok ? await response.json() : undefined;
      const parsed = file ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(file.content), c => c.charCodeAt(0)))) : initial;
      if (!Array.isArray(parsed.bays)) throw new Error("时间轴数据结构无法识别");
      setCatalog(parsed); setSha(file?.sha || ""); setBayId(parsed.bays[0]?.id || ""); setDirty(false); setStatus("");
    }
    async function refresh() {
      const response = await fetch(assetPath("/site-next/images/manifest.json"), { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("清单读取失败（HTTP " + response.status + "）");
      setManifest(await response.json()); setMediaError("");
    }
    const retry = () => { void refresh().catch(e => { if (!controller.signal.aborted) setMediaError(e.message); }); };
    void load().catch(e => { if (!controller.signal.aborted) setStatus(e.message); }); retry();
    const timer = window.setInterval(retry, 30000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [open, token]);
  const bay = catalog?.bays.find(item => item.id === bayId);
  const keys = Object.keys(manifest).filter(key => key.startsWith("media/cases/") && manifest[key].variants?.length);
  function change(patch: Partial<Pick<NonNullable<typeof bay>, "thumbs" | "hero">>) {
    if (!catalog || !bay) return;
    setCatalog({ ...catalog, bays: catalog.bays.map(item => item.id === bayId ? { ...item, ...patch } : item) });
    setDirty(true); setStatus("有未保存修改");
  }
  async function save() {
    if (!catalog) return;
    setSaving(true);
    try {
      const nextSha = await writeRepositoryFile({ path, branch: adminBranch, sha, headers: { Authorization: "Bearer " + token },
        message: "Update timeline", bytes: new TextEncoder().encode(JSON.stringify(catalog, null, 2) + "\n") });
      setSha(nextSha); setDirty(false); setStatus("保存成功");
    } catch (error) { setStatus("保存失败：" + (error instanceof Error ? error.message : "请重试")); }
    finally { setSaving(false); }
  }
  function picker(value: string, label: string, onChange: (key: string) => void) {
    const preview = manifest[value]?.variants[0]?.webp;
    return <label>{label}<select value={value} onChange={e => onChange(e.target.value)}>
      <option value="" disabled>选择已构建的媒体</option>
      {value && !keys.includes(value) && <option value={value} disabled>当前图片 · {value}</option>}
      {keys.map(key => <option key={key} value={key}>{key.slice("media/cases/".length)}</option>)}
    </select>{preview && <img alt={label} width={96} src={assetPath(preview)} />}</label>;
  }
  return <section className="adminSection"><details onToggle={e => { if (e.currentTarget.open) setOpen(true); }}>
    <summary>时间轴选图</summary>{open && <>
      {catalog && <fieldset disabled={saving}><label>时间轴案例<select value={bayId} onChange={e => setBayId(e.target.value)}>
        {catalog.bays.map(item => <option key={item.id} value={item.id}>{item.year} · {item.brandCn}</option>)}
      </select></label>{bay && <>
        {picker(bay.hero, "主图", hero => change({ hero }))}
        {bay.thumbs.map((value, index) => <div key={index}>{picker(value, "缩略图 " + (index + 1), key => change({ thumbs: bay.thumbs.map((v,i) => i === index ? key : v) }))}
          <button type="button" onClick={() => change({ thumbs: bay.thumbs.filter((_,i) => i !== index) })}>移除缩略图</button></div>)}
        {picker("", "添加缩略图", key => change({ thumbs: [...bay.thumbs, key] }))}
      </>}</fieldset>}
      <button type="button" disabled={!dirty || saving} onClick={save}>{saving ? "保存中…" : "保存时间轴图片"}</button>
      <p role="status">{status || (catalog ? "已保存" : "读取中…")}</p>{mediaError && <p role="alert">{mediaError}</p>}
    </>}</details></section>;
}
