import original from "../../../app/(portfolio)/selection.json";
import screen from "./screenings.json";
import retired from "../../../data/retired-works.json";
import { openPortfolio, commitPortfolio } from "../portfolio-git";
import { openTeam, commitTeam, teamRevision } from "../portfolio-team";
import { publishedContent } from "../portfolio-data";

const roles = ["cover", "hero"];
const ids = Object.keys(original);
const copy = (a) => structuredClone(a);
const safe = (s) => typeof s === "string" && /^[A-Za-z0-9_-]+$/.test(s) && !(s in Object.prototype);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fail = () => {
  throw new Error("团队草稿的案例、图片或插入位置不完整。请核对草稿版本，未覆盖任何资料。");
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
      !["b", "p", "h", "v", "d"].every((k) => typeof c[k] === "string") ||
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
      if (!ids.includes(k)) fail();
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
async function fingerprint(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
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
      if (keep && dyn[r] && screen.posters.includes(i))
        posters[r] = asset("/motion/cases-r282/" + i + "-" + r + ".webp");
    }
    const stars = (screen.stars[i] || []).map((m) => mid.indexOf(m) + 1).filter(Boolean);
    cat[i] = {
      b: item.brandName,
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
      posters,
      images,
      originals,
    };
  }
  return cat;
}
function publication(data, draft, order) {
  const next = publishedContent(data, draft, order);
  const old = new Map(data.cases.map((c) => [c.id, c]));
  const affected = next.content.cases.filter((c) => !same(old.get(c.id), c));
  const offline = affected.filter((c) => old.get(c.id)?.published && !c.published);
  const online = affected.filter((c) => !old.get(c.id)?.published && c.published);
  const names = (items) => items.map((c) => c.brandName).join("、");
  const changed = affected.filter(
    (c) => c.published && old.get(c.id)?.published && !same({ ...old.get(c.id), libraryRank: c.libraryRank }, c),
  );
  if (same(data, next.content))
    throw new Error("没有需要发布的网站变更。未制作的影片、动效和未勾选展示的新案例请同步团队草稿。");
  const summary = [
    "确认发布到 GitHub Pages 和阿里云？",
    "会公开发布所选案例的资料和 " + Object.keys(next.paths).length + " 张新增原图。未制作的动效继续留在清单。",
    online.length ? "上线　" + names(online) : "",
    offline.length ? "下线　" + names(offline) : "",
    changed.length ? "更新　" + names(changed) : "",
    draft.orderEdited ? "作品列表顺序将更新。" : "",
    !same(data.featuredIds, next.content.featuredIds) ? "首页精选顺序或名单将更新。" : "",
  ];
  return { ...next, summary: summary.filter(Boolean).join("\n\n") };
}
export async function connectDesk(auth, { asset, media, reload, edit, newCase }) {
  const session = await openPortfolio(auth, true);
  const { head, login, canPublish, content } = session;
  const shared = await openTeam(auth);
  let teamHead = shared.head;
  const cat = makeCatalog(content, asset, media);
  const ranks = new Map(content.cases.map((c) => [c.id, c.libraryRank ?? Number.MAX_SAFE_INTEGER]));
  const order = [...new Set([...content.defaultOrder, ...content.photographyCaseOrder, ...Object.keys(cat)])]
    .filter((i) => !!cat[i])
    .sort((a, b) => ranks.get(a) - ranks.get(b));
  const sel = copy(original),
    seen = copy(screen.seen);
  sel.featured = seen.featured = (content.featuredIds ?? original.featured).filter((i) => cat[i]?.pub);
  for (const k of ids) sel[k] = sel[k].filter((i) => cat[i]?.pub);
  const hash = await fingerprint(content);
  const caseHashes = async (data) =>
    Object.fromEntries(await Promise.all(data.cases.map(async (c) => [c.id, await fingerprint(c)])));
  const hashes = await caseHashes(content);
  const draft = shared.draft;
  let conflict = "",
    rebased = false;
  const overlap = [];
  // Old drafts contain only overrides. Unedited cases always use the live catalog.
  // Replay non-conflicting additions and leave conflicting edits for a human decision.
  if (draft) {
    if (draft.contentHash !== hash) {
      for (const i of order) if (!draft.order.includes(i)) draft.order.push(i);
      const touched = Object.keys(hashes).filter((i) => hashes[i] !== draft.caseHashes?.[i]);
      for (const i of touched) {
        if (draft.changes[i] || draft.removed.includes(i)) overlap.push(i);
      }
      if (!draft.orderEdited) {
        const pending = draft.order.filter((i) => !cat[i]);
        draft.order = [...pending, ...order];
      } else if (!same(order, draft.siteOrder)) overlap.push("案例排序");
      const previous = draft.siteFeatured;
      if (!same(previous, sel.featured)) {
        if (same(draft.groups.featured, previous))
          draft.groups.featured = sel.featured.filter((i) => !draft.removed.includes(i));
        else if (!same(draft.groups.featured, sel.featured)) overlap.push("首页精选");
      }
      if (overlap.length) conflict = "网站和团队草稿都改动了 " + overlap.join("、") + "。请先核对，已暂停提交。";
      else rebased = true;
    }
    validateDesk(draft, cat);
  }
  const platform = {
    cat,
    order,
    sel,
    seen,
    shots: screen.shots,
    base: head,
    login,
    canPublish,
    teamEnabled: true,
    conflict,
    rebased,
    message: rebased ? "已合并网站新版本，未改动团队选片。请核对后同步草稿。" : "",
    reconcile() {
      if (
        !conflict ||
        !window.confirm(
          "请先导出交接包并核对网站上的 " +
            overlap.join("、") +
            "。继续会保留本页草稿中的修改，再次发布时可能覆盖这些项目。现在允许编辑和同步吗？",
        )
      )
        return false;
      conflict = "";
      return true;
    },
    draft,
    files: shared.files,
    edit,
    newCase,
    reload,
    old: asset("/admin-tone-reference.webp"),
    preview: (d) => publication(content, d, order).summary,
    async submit(kind, d, files) {
      if (conflict) throw new Error(conflict);
      validateDesk(d, cat);
      d.base = head;
      d.contentHash = hash;
      d.caseHashes = hashes;
      d.siteFeatured = sel.featured;
      d.siteOrder = order;
      if (kind === "sync") {
        teamHead = await commitTeam(auth, teamHead, d, files);
        return { message: "已同步私有团队草稿 · " + teamHead.slice(0, 7) + "。成员重新读取即可接续。网站未改动。" };
      }
      if (!canPublish || kind !== "publish") throw new Error("当前账户仅能编辑草稿。");
      const next = publication(content, d, order);
      const uploads = Object.fromEntries(Object.entries(next.paths).map(([id, path]) => [path, files[id]]));
      const current = await teamRevision(auth);
      if (current !== teamHead) throw new Error("同事已同步新版本。请先导出本页交接包，然后读取团队草稿。");
      const revision = await commitPortfolio(auth, head, next.content, uploads);
      let message = "已提交 " + revision.slice(0, 7) + "，正在部署到 GitHub Pages 和阿里云。";
      try {
        d.base = revision;
        d.orderEdited = false;
        d.contentHash = await fingerprint(next.content);
        d.caseHashes = await caseHashes(next.content);
        d.siteFeatured = next.content.featuredIds ?? sel.featured;
        d.siteOrder = d.order.filter((i) => Object.hasOwn(d.caseHashes, i));
        // Preserve production requests and private drafts. An uploaded photo now
        // present in the public repository no longer needs a second upload.
        for (const item of next.content.cases) {
          const c = d.changes[item.id];
          if (!c || !item.published || d.removed.includes(item.id)) continue;
          delete c.explicit;
          for (const m of item.media)
            if (d.uploads[m.id] && next.paths[m.id]) {
              delete d.uploads[m.id];
              delete files[m.id];
            }
          if (
            roles.every(
              (r) =>
                c.dyn[r] ===
                (item[r + "Animated"] ??
                  (screen.delivered.includes(item.id) &&
                    (!item[r + "MediaId"] || item[r === "hero" ? "keepCurrentHeroPoster" : "keepCurrentCoverPoster"]))),
            )
          )
            delete d.changes[item.id];
        }
        teamHead = await commitTeam(auth, teamHead, d, files);
        message += " 团队草稿已同步。";
      } catch {
        message += " 团队草稿未同步，请导出交接包并核对同事的版本，勿重复发布。";
      }
      return { message };
    },
  };
  return { platform, content, login, canPublish };
}
