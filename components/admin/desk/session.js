import { inOrder, libraryOrder } from "../../../lib/sort-cases";
import { openStorage } from "./drafts.js";
import { motionLocked } from "./motion.js";
import original from "../../../app/(portfolio)/selection.json";
import screen from "./screenings.json";
import retired from "../../../data/retired-works.json";
import { openPortfolio, commitPortfolio } from "../portfolio-git";
import { publishedContent } from "../portfolio-data";

const roles = ["cover", "hero"];
const ids = Object.keys(original);
const copy = (a) => structuredClone(a);
const safe = (s) => typeof s === "string" && /^[A-Za-z0-9_-]+$/.test(s) && !(s in Object.prototype);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fail = () => {
  throw new Error("案例、图片或排序信息不完整。请核对网站版本，未覆盖任何资料。");
};
function list(a, test) {
  if (!Array.isArray(a) || new Set(a).size !== a.length || !a.every(test)) fail();
}
function object(a) {
  if (!a || typeof a !== "object" || Array.isArray(a) || Object.keys(a).some((k) => k in Object.prototype)) fail();
}
export function validateDesk(d, cat) {
  if (d.version !== 4) fail();
  for (const k of ["changes", "groups", "picks", "uploads"]) object(d[k]);
  list(d.order, (i) => safe(i) && (cat[i] || d.changes[i]));
  const active = (i) => d.order.includes(i) && !cat[i]?.ret;
  if (Object.keys(cat).some((i) => !d.order.includes(i))) fail();
  list(d.removed, active);
  if (Object.keys(d.groups).some((k) => !ids.includes(k))) fail();
  for (const k of ids) list(d.groups[k], (i) => active(i) && !d.removed.includes(i));
  for (const [i, c] of Object.entries(d.changes)) {
    if (
      !active(i) ||
      !c ||
      !["b", "p", "h", "v", "d", "year"].every((k) => typeof c[k] === "string") ||
      typeof c.pub !== "boolean"
    )
      fail();
    if (!["branding", "photography"].includes(c.t)) fail();
    list(c.c, (k) => ["drinks", "food", "ip", "other"].includes(k));
    list(c.photos, (m) => typeof m === "string" && (cat[i]?.mid.includes(m) || Object.hasOwn(d.uploads, m)));
    for (const r of roles) {
      if (
        typeof c.dyn?.[r] !== "boolean" ||
        typeof c[r] !== "string" ||
        (c[r] && !c.photos.includes(c[r])) ||
        (!c[r] && c.dyn[r])
      )
        fail();
    }
  }
  const required = (i, obj) => {
    object(obj);
    for (const [k, pics] of Object.entries(obj)) {
      if (!ids.includes(k) && k !== "shared") fail();
      list(pics, (m) => (d.changes[i]?.photos || cat[i]?.mid || []).includes(m));
    }
  };
  for (const [i, obj] of Object.entries(d.picks)) {
    if (!active(i)) fail();
    required(i, obj);
  }
  if (d.restore) {
    object(d.restore);
    for (const [i, info] of Object.entries(d.restore)) {
      if (!d.removed.includes(i) || !info) fail();
      required(i, info.picks);
      object(info.idx);
      for (const [k, n] of Object.entries(info.idx)) if (!ids.includes(k) || !Number.isSafeInteger(n) || n < 0) fail();
    }
  }
}
async function fingerprint(content) {
  const bytes = new TextEncoder().encode(JSON.stringify(content));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}

// Drafts may be incomplete. They are never passed to the public projection until
// explicitly staged or published and checked by the normal case validator.
function validateWorkspace(workspace, cat, digest) {
  if (!workspace) return;
  if (workspace.version !== 1 || !Number.isFinite(Date.parse(workspace.savedAt))) fail();
  object(workspace.drafts);
  object(workspace.uploads);
  if (workspace.work && workspace.digest === digest) validateDesk(workspace.work, cat);
  for (const [i, entry] of Object.entries(workspace.drafts)) {
    if (!safe(i) || !entry?.c || !Number.isFinite(Date.parse(entry.updatedAt))) fail();
    const { c, zs, req } = entry;
    if (!["b", "p", "h", "v", "d", "year", "cover", "hero"].every(k => typeof c[k] === "string") ||
        !["branding", "photography"].includes(c.t) || !roles.every(k => typeof c.dyn?.[k] === "boolean")) fail();
    list(c.c, k => ["drinks", "food", "ip", "other"].includes(k));
    list(c.photos, m => typeof m === "string" && !(m in Object.prototype));
    list(zs, k => ids.includes(k));
    object(req);
    for (const [k, picks] of Object.entries(req)) {
      if (k !== "shared" && k !== "showreel") fail();
      list(picks, m => c.photos.includes(m));
    }
  }
}
function makeCatalog(content, asset, media) {
  const cat = Object.create(null);
  for (const item of content.cases) {
    const i = item.id;
    if (!safe(i) || cat[i]) fail();
    const images = Object.create(null),
      originals = Object.create(null),
      posters = {},
      dyn = {},
      available = {},
      initial = {};
    const mid = item.media
      .filter((m) => m.type === "image")
      .map((m) => {
        if (!m.src.startsWith("/media/") || m.src.includes("..")) fail();
        images[m.id] = media(m.src);
        originals[m.id] = "https://raw.githubusercontent.com/SenTomoHiro/chim-branding-portfolio/main/public" + m.src;
        return m.id;
      });
    for (const [n, r] of roles.entries()) {
      initial[r] = item[r + "MediaId"] || mid[n] || "";
      const keep = item[n ? "keepCurrentHeroPoster" : "keepCurrentCoverPoster"] ?? !item[r + "MediaId"];
      dyn[r] = item[r + "Animated"] ?? (keep && screen.delivered.includes(i));
      available[r] = dyn[r] || (keep && screen.delivered.includes(i)) ||
        (!!initial[r] && content.curation?.paused?.[i]?.[r] === initial[r]);
      if (keep && available[r] && screen.posters.includes(i))
        posters[r] = asset("/motion/cases-r282/" + i + "-" + r + ".webp");
    }
    const stars = (screen.stars[i] || []).map((m) => mid.indexOf(m) + 1).filter(Boolean);
    cat[i] = {
      b: item.brandName,
      year: String(item.year ?? ""),
      p: item.projectName,
      d: item.intro,
      v: item.deliverables || [],
      h: item.primaryIndustry,
      c: item.categories,
      t: item.business,
      pub: item.published,
      ret: Object.hasOwn(retired, i),
      mid,
      stars,
      initial,
      dyn,
      available,
      preferences: Object.fromEntries(roles.filter((r) => content.curation?.automatic?.[i]?.includes(r)).map((r) => [r, false])),
      requests: Object.fromEntries(
        roles
          .filter((r) => !dyn[r] && initial[r] && content.curation?.motion?.[i]?.[r] === initial[r])
          .map((r) => [r, true]),
      ),
      posters,
      images,
      originals,
    };
  }
  return cat;
}
// The site repository is public. Only save references to existing cases and
// images here. Never copy editor state, unpublished uploads or notes.
const lockedIn = (groups, i) => motionLocked(ids.filter((k) => groups[k].includes(i)));
const manualRole = (draft, cat, i, r) =>
  draft.changes[i]?.dyn[r] ?? cat[i]?.preferences[r] ?? cat[i]?.requests[r] ?? cat[i]?.dyn[r] ?? false;

function curation(content, draft, cat) {
  const live = new Set(content.cases.filter((c) => c.published).map((c) => c.id));
  const groups = {},
    picks = {},
    motion = {},
    automatic = {},
    paused = {},
    restore = {};
  for (const k of ids) {
    if (k === "featured") continue;
    const target = inOrder(draft.order, draft.groups[k]).filter((i) => live.has(i));
    if (
      !same(
        target,
        inOrder(draft.order, original[k]).filter((i) => live.has(i)),
      )
    )
      groups[k] = target;
  }
  for (const item of content.cases) {
    const i = item.id;
    const images = item.media.filter((m) => m.type === "image").map((m) => m.id);
    const required = (byGroup) => {
      const selected = {};
      for (const k of ["shared", "showreel"]) {
        const refs = byGroup?.[k]?.filter((m) => images.includes(m));
        if (refs?.length) selected[k] = refs;
      }
      return selected;
    };
    if (draft.removed.includes(i)) {
      const snapshot = draft.restore[i];
      restore[i] = { pub: !!snapshot.pub, idx: snapshot.idx, picks: required(snapshot.picks) };
    }
    if (!item.published) continue;
    const chosen = required(draft.picks[i]);
    if (Object.keys(chosen).length) picks[i] = chosen;
    const locked = lockedIn(draft.groups, i);
    for (const [n, r] of roles.entries()) {
      const manual = manualRole(draft, cat, i, r);
      const requested = locked || manual;
      const keep = item[n ? "keepCurrentHeroPoster" : "keepCurrentCoverPoster"] ?? !item[r + "MediaId"];
      const active = item[r + "Animated"] ?? (keep && screen.delivered.includes(i));
      if (!requested && !keep && cat[i]?.available[r] && !draft.changes[i]?.explicit?.[r] &&
          cat[i].initial[r] === (item[r + "MediaId"] || images[n])) {
        (paused[i] ??= {})[r] = cat[i].initial[r];
      }
      // The original selection already implies these requests. Don't manufacture
      // a repository change just because the editor opened the existing site.
      const implicit = !manual && !active && !draft.changes[i] && !content.curation?.automatic?.[i] &&
        lockedIn(original, i);
      if (implicit) continue;
      if (locked && !manual) (automatic[i] ??= []).push(r);
      if (requested && !active) {
        motion[i] ??= {};
        motion[i][r] = item[r + "MediaId"] || images[n];
      }
    }
  }
  if ([groups, picks, motion, automatic, paused, restore].some((part) => Object.keys(part).length))
    content.curation = { groups, picks, motion, restore, ...(Object.keys(automatic).length ? { automatic } : {}),
      ...(Object.keys(paused).length ? { paused } : {}) };
  else delete content.curation;
}
function publication(data, draft, order, cat) {
  validateDesk(draft, cat);
  const changes = { ...draft.changes };
  for (const [i, c] of Object.entries(changes)) {
    if (lockedIn(draft.groups, i))
      changes[i] = { ...c, dyn: { cover: true, hero: true } };
  }
  const next = publishedContent(data, { ...draft, changes }, order);
  // A placement alone can start or stop an existing film. Never reactivate
  // a movie for a changed image, including an explicit poster replacement.
  for (const [index, item] of next.content.cases.entries()) {
    const i = item.id;
    if (!item.published || !cat[i]) continue;
    for (const r of roles) {
      if (!cat[i].available[r] || changes[i]?.explicit?.[r] ||
          (changes[i] && changes[i][r] !== cat[i].initial[r])) continue;
      const wanted = lockedIn(draft.groups, i) || manualRole(draft, cat, i, r);
      if (wanted !== cat[i].dyn[r])
        next.content.cases[index] = { ...next.content.cases[index], [r + "Animated"]: wanted };
    }
  }
  curation(next.content, draft, cat);
  const localOnly = Object.entries(draft.changes).some(([i, c]) => !c.pub && !draft.removed.includes(i));
  const old = new Map(data.cases.map((c) => [c.id, c]));
  const affected = next.content.cases.filter((c) => !same(old.get(c.id), c));
  const offline = affected.filter((c) => old.get(c.id)?.published && !c.published);
  const online = affected.filter((c) => !old.get(c.id)?.published && c.published);
  const names = (items) => items.map((c) => c.brandName).join("、");
  const changed = affected.filter(
    (c) => c.published && old.get(c.id)?.published && !same({ ...old.get(c.id), libraryRank: c.libraryRank }, c),
  );
  if (same(data, next.content)) throw new Error("没有需要发布的变更。请在草稿中选择「保存并发布」或「加入待发布」。");
  const summary = [
    "确认发布到 GitHub Pages 和阿里云？",
    "会公开发布所选案例的资料和 " + Object.keys(next.paths).length + " 张新增原图。未制作的动效继续留在清单。",
    !same(data.curation, next.content.curation) ? "选片、动效需求和回收站的相关编号将保存到公开网站仓库。" : "",
    localOnly ? "已取消展示的案例将下线。草稿仍保留。" : "",
    online.length ? "上线　" + names(online) : "",
    offline.length ? "下线　" + names(offline) : "",
    changed.length ? "更新　" + names(changed) : "",
    draft.orderEdited ? "作品、精选、关于页及影片目标顺序将同步更新。已剪好的影片需按清单更新。" : "",
    !same(data.featuredIds, next.content.featuredIds) ? "首页精选和关于页项目将同步更新。" : "",
  ];
  return { ...next, localOnly, summary: summary.filter(Boolean).join("\n\n") };
}
export async function connectDesk(auth, { asset, media, reload, edit, newCase }) {
  const { head, content, login } = await openPortfolio(auth);
  const cat = makeCatalog(content, asset, media);
  const order = libraryOrder(content);
  const sel = copy(original),
    seen = copy(screen.seen);
  sel.featured = seen.featured = inOrder(order, content.featuredIds ?? original.featured).filter((i) => cat[i]?.pub);
  const { groups = {}, picks = {}, restore = {} } = content.curation || {};
  object(groups);
  for (const k of ids) {
    if (k === "featured") continue;
    const target = groups[k] ?? original[k];
    list(target, safe);
    sel[k] = inOrder(order, target).filter((i) => cat[i]?.pub);
  }
  object(restore);
  validateDesk(
    {
      version: 4,
      changes: {},
      uploads: {},
      groups: sel,
      order,
      picks,
      restore,
      removed: Object.keys(restore),
    },
    cat,
  );
  // Merge only explicit requests. Screened shots and historical stars are
  // evidence/reference, not new instructions to use every frame everywhere.
  function unifiedPicks(byZone) {
    const shared = [...new Set(Object.entries(byZone).filter(([k]) => k !== "showreel").flatMap(([, refs]) => refs))];
    return { ...(shared.length ? { shared } : {}), ...(byZone.showreel?.length ? { showreel: byZone.showreel } : {}) };
  }
  const [storage, digest] = await Promise.all([openStorage(auth, login), fingerprint(content)]);
  validateWorkspace(storage.draft, cat, digest);
  const platform = {
    storage, digest,
    cat,
    order,
    sel,
    seen,
    picks: Object.fromEntries(Object.entries(picks).map(([i, refs]) => [i, unifiedPicks(refs)])),
    restore: Object.fromEntries(Object.entries(restore).map(([i, entry]) =>
      [i, { ...entry, picks: unifiedPicks(entry.picks) }])),
    shots: screen.shots,
    base: head,
    edit,
    newCase,
    reload,
    old: asset("/admin-tone-reference.webp"),
    preview: (d) => publication(content, d, order, cat).summary,
    async submit(d, files) {
      const next = publication(content, d, order, cat);
      const uploads = Object.fromEntries(Object.entries(next.paths).map(([id, path]) => [path, files[id]]));
      const revision = await commitPortfolio(auth, head, next.content, uploads);
      return {
        revision, digest: await fingerprint(next.content),
        message:
          "已提交 " +
          revision.slice(0, 7) +
          "，正在部署到 GitHub Pages 和阿里云。",
      };
    },
  };
  return { platform, content };
}
