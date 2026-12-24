import { inOrder, moveWithin } from "../../../lib/sort-cases";
import { createBatch } from "./batch.js";
import { motionLocked, motionWanted } from "./motion.js";
import { autosave } from "./drafts.js";
import { pack } from "./pack.js";

// All state is isolated to this mount. Credentials stay in the host's request closures.
export function mountDesk(root, platform) {
  const { sel, seen, cat, shots, order, base, old } = platform;
  const BR = String.fromCharCode(10),
    roles = ["cover", "hero"];
  const lifecycle = new AbortController();
  let changed = false,
    submitting = false,
    submitted = false,
    lastMessage = "";
  const on = (node, name, handler) => node.addEventListener(name, handler, { signal: lifecycle.signal });
  const delivered = (i, r) => !!cat[i]?.available[r];
  const labels = {
    featured: "首页精选",
    showreel: "首屏影片",
    all: "全部",
    drinks: "茶饮",
    food: "餐饮",
    ip: "IP",
    photography: "摄影",
    other: "其他",
  };
  const zones = Object.keys(labels),
    types = ["drinks", "food", "ip", "other"],
    tag = (k) =>
      k === "showreel" ? "首屏电脑" : k === "compact" ? "首屏手机" : k === "featured" ? labels[k] : labels[k] + "片";
  const lab = (r) => (r === "cover" ? "封面" : "Hero"),
    cp = (v) => JSON.parse(JSON.stringify(v)),
    eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const esc = (t) =>
    String(t ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  const btn = (cmd, text, cls = "", attr = "") =>
    '<button type="button" class="cursor-interaction ' +
    cls +
    '" data-cmd="' +
    esc(cmd) +
    '" ' +
    attr +
    ">" +
    text +
    "</button>";
  const checked = (v) => (v ? " checked" : ""),
    selected = (v) => (v ? " selected" : ""),
    press = (v) => 'aria-pressed="' + !!v + '"',
    off = (v) => (v ? " disabled" : "");
  const idgen = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const validZone = (c, k) =>
    ["featured", "showreel", "all"].includes(k) || (k === "photography" ? c.t === "photography" : c.c.includes(k));
  const record = (i) => {
    const x = cat[i];
    return x
      ? {
          b: x.b,
          year: x.year,
          p: x.p,
          d: x.d,
          v: x.v.join(BR),
          t: x.t,
          c: [...x.c],
          h: x.h,
          photos: [...x.mid],
          pub: x.pub,
          cover: x.initial.cover,
          hero: x.initial.hero,
          dyn: { ...x.dyn, ...x.requests, ...x.preferences },
        }
      : {
          pub: false,
          b: "",
          year: "",
          p: "",
          d: "",
          v: "",
          t: "branding",
          c: [],
          h: "",
          photos: [],
          cover: "",
          hero: "",
          dyn: { cover: false, hero: false },
        };
  };
  let state = {
    version: 4,
    base,
    orderEdited: false,
    changes: {},
    removed: Object.keys(platform.restore),
    restore: cp(platform.restore),
    order: [...order],
    groups: cp(sel),
    picks: cp(platform.picks),
    uploads: {},
  };
  let files = {},
    urls = {},
    history = [],
    editor = null,
    modal = null,
    view = "cases",
    lastView = "cases",
    query = "",
    filter = "live",
    category = "",
    page = 0,
    focus = "",
    zone = "featured",
    zpage = 0,
    slot = "shared",
    gallery = false,
    photoPage = 0,
    imagePage = 0,
    showPicker = false,
    status = "",
    errors = "",
    locationId = "",
    drag = null,
    busy = false,
    notice = "",
    backPage = null;
  const activeItem = (i) => state.changes[i] || record(i);
  const exists = (i) => state.order.includes(i) && !state.removed.includes(i);
  const group = (k) => state.groups[k];
  const areas = (i) => zones.filter((k) => group(k).includes(i));
  const desired = (i, c, r) => motionWanted(c, editor?.c === c ? editor.zs : areas(i), r);
  const pendingRole = (i, c, r) => desired(i, c, r) && (!delivered(i, r) || anyChanged(c, i, r));
  const title = (c) => [c.b, c.p !== c.b ? c.p : ""].filter(Boolean).join(" · ") || "未命名案例";
  const name = (i) => title(activeItem(i));
  const statusOf = (i) =>
    cat[i]?.ret ? "归档" : activeItem(i).pub ? (submitted || (cat[i]?.pub && !state.changes[i]) ? "已发布" : "待发布") : cat[i]?.pub ? "待下线" : "草稿";
  const labelPhoto = (i, m, c = activeItem(i)) =>
    !m ? "未指定图片" : state.uploads[m]?.name || editor?.added[m]?.name || "#" + (c.photos.indexOf(m) + 1);
  const pickKey = (k) => k === "showreel" ? "showreel" : "shared";
  const savedPick = (i, k) => state.picks[i]?.[pickKey(k)] || [];
  const liveOrder = () => state.order.filter(i => canEdit(i) && activeItem(i).pub);
  const globalRank = (i) => liveOrder().indexOf(i) + 1;
  function alignGroups() {
    for (const k of zones) state.groups[k] = inOrder(state.order, group(k));
  }
  const canEdit = (i) => exists(i) && !cat[i]?.ret;
  const allPhotos = (k, i) => shots[k]?.[i] || [];
  const filmMissing = (i, k) => !seen[k].includes(i) || (k === "showreel" && !seen.compact.includes(i));
  const anyChanged = (c, i, r) => c[r] !== record(i)[r] || !!c.explicit?.[r];
  const poster = (i, c, r) => !!cat[i]?.posters[r] && !anyChanged(c, i, r) && desired(i, c, r);

  // A cached page can outlive its responsive image filenames.
  root.addEventListener(
    "error",
    (e) => {
      const el = e.target;
      if (!(el instanceof HTMLImageElement)) return;
      const src = el.dataset.original;
      if (src) {
        delete el.dataset.original;
        el.src = src;
        return;
      }
      if (el.classList.contains("thumb")) {
        const blank = document.createElement("span");
        blank.className = "blank";
        blank.textContent = "图片暂不可用";
        el.replaceWith(blank);
      }
    },
    { capture: true, signal: lifecycle.signal },
  );
  const image = (i, m, style = "", display = "") => {
    const item = cat[i];
    if (!m) return '<span class="blank">待选图片</span>';
    const url =
      (display && item?.posters[display] && m === item.initial[display] ? item.posters[display] : null) ||
      urls[m] ||
      item?.images[m];
    if (!url) return '<span class="blank">素材未载入</span>';
    return (
      '<img class="thumb ' +
      style +
      '" draggable="false" alt="" src="' +
      esc(url) +
      '" data-original="' +
      esc(item?.originals?.[m] || "") +
      '">'
    );
  };
  function attached() {
    const o = {};
    for (const i of state.order) if (exists(i)) for (const m of activeItem(i).photos) if (files[m]) o[m] = files[m];
    return o;
  }
  const original = cp(state);
  const { storage } = platform;
  const restored = storage.draft;
  let digest = platform.digest;
  const drafts = restored?.drafts || {};
  const metadata = restored?.uploads || {};
  const priorWork = restored?.work && restored.digest !== digest ? restored.work : restored?.priorWork;
  if (restored?.work && restored.digest === digest) {
    state = { ...restored.work, base };
    changed = true;
  }
  files = storage.files;
  for (const [id, file] of Object.entries(files)) urls[id] = URL.createObjectURL(file);
  const time = value => {
    const date = new Date(value);
    const day = date.toDateString() === new Date().toDateString() ? "" : date.toLocaleDateString("zh-CN") + " ";
    return day + date.toLocaleTimeString("zh-CN", { hour12: false });
  };
  const journal = autosave(storage, workspace, storageText);
  if (storage.recovered) notice = "已恢复本机备份，请核对后再发布。";
  else if (changed) notice = "已恢复待发布的修改，请在发布前核对。";
  function workspace() {
    const uploads = {}, originals = {};
    const work = changed ? cp(state) : null;
    function include(c, target) {
      for (const m of c.photos) {
        if (!metadata[m] || !files[m]) continue;
        originals[m] = files[m];
        uploads[m] = metadata[m];
        if (target) target[m] = metadata[m];
      }
    }
    for (const entry of Object.values(drafts)) include(entry.c);
    if (work) {
      work.uploads = {};
      for (const c of Object.values(work.changes)) include(c, work.uploads);
    }
    if (priorWork) for (const c of Object.values(priorWork.changes)) include(c);
    return { draft: { version: 1, digest, drafts: cp(drafts), work, priorWork, uploads }, files: originals };
  }
  function rememberEditor(force = false) {
    if (!editor || submitting || submitted || busy) return;
    const { id, c, req, zs } = editor;
    const signature = JSON.stringify([c, zs, req]);
    if (!force && signature === editor.initial) return;
    editor.initial = signature;
    Object.assign(metadata, editor.added);
    drafts[id] = { ...cp({ c, req, zs }), updatedAt: new Date().toISOString() };
    journal.mark();
  }
  function save() {
    changed = !eq(state, original);
    lastMessage = "";
    errors = "";
    journal.mark();
  }
  function storageText(info = journal.status()) {
    const n = root.querySelector("[data-storage]");
    if (!n) return;
    const at = drafts[editor?.id]?.updatedAt || info.confirmed;
    const stamp = at ? " · " + time(at) : "";
    const current = editor && !drafts[editor.id];
    n.textContent = submitted ? "已发布" + stamp : submitting && !info.pending ? "正在发布…" :
      busy ? "未保存 · 读取图片中" : info.saving ? "保存中…" :
      info.pending ? "未保存" + (info.confirmed ? " · 上次保存 " + time(info.confirmed) : "") :
      current && !state.changes[editor.id] ? (cat[editor.id]?.pub ? "已发布" : "未保存") :
      info.confirmed ? (info.local ? "仅本机已保存" : "云端已保存") + stamp :
      storage.cloud ? "云端已连接" : "仅本机";
    n.classList.toggle("error", !!info.problem || !!info.pending && !info.saving);
    const tip = root.querySelector("[data-sync]");
    const warnings = [storage.warning, priorWork ? "网站数据已变化，旧版待发布调整已隔离，可下载核对。" : "",
      info.problem && (info.problem + (info.local ? " 已在本机备份，尚未同步。" : " 请勿关闭本页。"))].filter(Boolean);
    tip.hidden = !warnings.length;
    tip.querySelector("span").textContent = warnings.join(" ");
    tip.querySelector('[data-cmd="backup"]').hidden = !info.problem && !priorWork && !storage.blocked;
    tip.querySelector('[data-cmd="retry"]').hidden = !info.problem || !!storage.blocked;
  }
  async function saveDraft() {
    const i = editor.id;
    rememberEditor(true);
    filter = "draft";
    query = category = "";
    page = 0;
    locationId = i;
    goto("cases");
    notice = "草稿「" + title(drafts[i].c) + "」不会改变网站。打开后可继续编辑或发布。";
    render();
    await journal.flush().catch(() => {});
  }
  function place(target, { id: i, c, zs, req }) {
    if (!target.order.includes(i)) target.order.unshift(i);
    for (const m of c.photos) if (metadata[m]) target.uploads[m] = metadata[m];
    for (const k of zones) {
      const rest = target.groups[k].filter(j => j !== i);
      target.groups[k] = inOrder(target.order, zs.includes(k) ? [...rest, i] : rest);
    }
    if (Object.keys(req).length) target.picks[i] = cp(req);
    else delete target.picks[i];
    target.changes[i] = { ...cp(c), pub: true };
  }
  async function submit(single = false) {
    if (submitting || busy || submitted || !!editor !== single) return;
    const draft = cp(single ? original : state);
    if (single) place(draft, editor);
    try {
      const pending = tasks().filter((t) => t.kind === "motion" || t.kind === "film" || t.kind === "check");
      // Surface missing cases before optional reorders or image substitutions.
      const priority = (t) =>
        t.text.includes("成片漏镜") ? 0 : t.kind === "check" || t.text.includes("新增入镜") ? 1 : 2;
      pending.sort((a, b) => priority(a) - priority(b));
      const note = pending.length
        ? "\n\nAgent 清单仍有 " +
          pending.length +
          " 项影片或动效待处理。本次发布不会生成视频。\n" +
          pending
            .slice(0, 4)
            .map((t) => t.text + " · " + name(t.i))
            .join("\n") +
          (pending.length > 4 ? "\n其余请查看清单。" : "")
        : "";
      const plan = platform.preview(draft) + (single ? "\n\n仅发布当前案例。其他草稿和待发布调整保留。" : note);
      if (!window.confirm(plan)) return;
      submitting = true;
      lastMessage = "正在提交网站变更…";
      errors = "";
      render();
      await journal.flush();
      await storage.check();
      const result = await platform.submit(draft, files);
      lastMessage = result.message;
      submitted = true;
      digest = result.digest;
      const publishedId = editor?.id;
      if (single) {
        const i = editor.id;
        delete drafts[i];
        if (changed) {
          place(state, editor);
          delete state.changes[i];
          state.base = result.revision;
        }
        editor = null;
        view = "cases";
        filter = "live";
      } else changed = false;
      notice = "发布已提交。读取最新版本后可继续编辑。";
      journal.mark();
      try { await journal.flush(); }
      catch { lastMessage += " 网站已提交，草稿状态未同步。请先核对网站，勿重复发布。"; }
      // The completed view must show what was actually submitted. The private
      // queue above retains any other work for the next session.
      if (single) {
        state = draft;
        category = query = "";
        locationId = publishedId;
        page = Math.floor(Math.max(0, filtered().indexOf(publishedId)) / 12);
      }
    } catch (e) {
      errors = e instanceof Error ? e.message : "未能完成提交，请导出交接包后重试。";
    } finally {
      submitting = false;
      render();
    }
  }
  function snapshot(staged) {
    history.push({ state: cp(state), staged, entry: staged && cp(drafts[staged]) });
    if (history.length > 40) history.shift();
  }
  function apply(fn, msg = "") {
    snapshot();
    fn();
    alignGroups();
    notice = msg;
    save();
    render();
  }
  function picksFor(i, k, pics) {
    state.picks[i] ??= {};
    if (pics.length) state.picks[i][k] = pics;
    else delete state.picks[i][k];
    if (!Object.keys(state.picks[i]).length) delete state.picks[i];
  }
  function switchArea(i, k) {
    if (!canEdit(i) || (!group(k).includes(i) && !validZone(activeItem(i), k))) return;
    const members = group(k);
    state.groups[k] = members.includes(i)
      ? members.filter(id => id !== i)
      : inOrder(state.order, [...members, i]);
  }
  function tasks() {
    const a = [];
    const add = (kind, i, text, detail, key, media = [], type = "") =>
      a.push({ kind, i, text, detail, key, media, type });
    const lead = group("featured").find((i) => canEdit(i) && activeItem(i).pub);
    for (const i of state.order) {
      if (!canEdit(i)) continue;
      const c = activeItem(i);
      for (const r of roles) {
        const orig = delivered(i, r),
          changed = anyChanged(c, i, r),
          source = c[r];
        if (pendingRole(i, c, r)) {
          const action = !source ? "待选图" : orig ? "重做动态" : "制作动态";
          add(
            "motion",
            i,
            action + lab(r),
            source
              ? "用图 " +
                  labelPhoto(i, source) +
                  " · " +
                  (r === "cover" ? "案例卡片 3:2" : "详情首图 16:9") +
                  " · 静音循环，附静态回退图"
              : "请先指定" + lab(r) + "图片，提交制作前补齐。",
            r,
            source ? [source] : [],
            !source ? "blocked" : orig ? "remake" : "make",
          );
        } else if (desired(i, c, r) && !cat[i]?.dyn[r]) {
          add("display", i, "恢复动态" + lab(r), "沿用原视频，无需重新制作。", r, [source], "resume");
        } else if (!desired(i, c, r) && cat[i]?.dyn[r]) {
          add(
            "display",
            i,
            lab(r) + "改为静态",
            "停用此处动效，保留原视频。" + (source ? "显示 " + labelPhoto(i, source) : "需补图"),
            r,
            source ? [source] : [],
            "disable",
          );
        } else if (!desired(i, c, r) && changed && cat[i]) {
          add(
            "display",
            i,
            "更换静态" + lab(r),
            source ? "更新至 " + labelPhoto(i, source) + "，无需制作视频" : "请先补充静态图片",
            r,
            source ? [source] : [],
            "still",
          );
        }
      }
      if (i === lead && !roles.some((r) => desired(i, c, r) && delivered(i, r) && !anyChanged(c, i, r))) {
        add("check", i, "关于页首屏 · 缺少视频",
          "动效交付前显示本案静帧，交付后优先使用 Hero。", "featured");
      }
      if (areas(i).length === 1 && areas(i)[0] === "featured")
        add("check", i, "待指定影片", "此案例只进了首页精选，请指定至少一条影片。", "featured");
    }
    for (const k of zones) {
      const target = group(k);
      for (const v of k === "showreel" ? ["showreel", "compact"] : [k]) {
        const have = seen[v],
          where = tag(v),
          kind = k === "featured" ? "display" : "film";
        for (const i of target) {
          const pics = k === "featured" ? [] : savedPick(i, k),
            missing = !have.includes(i),
            diff = pics.some((m) => !allPhotos(v, i).includes(m));
          const known = i === "N011" && k === "drinks" && missing;
          if (!missing && !diff) continue;
          const action =
            k === "featured"
              ? "加入精选"
              : known
                ? "成片漏镜"
                : missing
                  ? "新增入镜"
                  : diff
                    ? "补指定图"
                    : "核实必用图";
          const note = pics.length
            ? "必用 " +
              pics.map((m) => labelPhoto(i, m)).join("、") +
              (missing || diff ? "" : "，已登记分镜，核实可见后沿用")
            : k === "featured"
              ? "使用当前案例封面"
              : known
                ? "旧版第 3、12、4 图仅供选材参考"
                : "由 Agent 提议选图";
          add(
            kind,
            i,
            where + " · " + action,
            "第 " +
              (target.indexOf(i) + 1) +
              " 位，" +
              note +
              (known ? "。旧版 41.60–44.90 秒可供参考，按新顺序剪辑，保留独立海报。" : ""),
            k,
            pics,
            v,
          );
        }
        for (const i of have)
          if (!target.includes(i))
            add(
              kind,
              i,
              where + (k === "featured" ? " · 移出精选" : " · 撤下镜头"),
              "保留无关内容，核对更新后的名单。",
              k,
              [],
              v,
            );
        for (const i of sel[k])
          if (k !== "featured" && !target.includes(i) && !have.includes(i))
            add("display", i, where + " · 移出名单", "本片未出现该案，无需剪片。", k, [], v);
        const first = have.filter((i) => target.includes(i)),
          next = target.filter((i) => have.includes(i));
        if (!eq(first, next))
          add(
            kind,
            next.find((i, j) => i !== first[j]),
            where + " · 调整次序",
            k === "featured" ? "只调整精选列表，不剪片。" : "成片 " + have.join(" → ") + "。目标 " + target.join(" → ") + "。按目标顺序剪辑。",
            k,
            [],
            v,
          );
      }
    }
    return a;
  }
  function exportData() {
    const items = tasks(),
      ids = state.order.filter((i) => exists(i) && state.changes[i]);
    const details = ids.map((i) => {
      const c = activeItem(i);
      return {
        id: i,
        brandName: c.b,
        year: c.year ? Number(c.year) : undefined,
        projectName: c.p,
        intro: c.d,
        primaryIndustry: c.h,
        business: c.t,
        categories: c.c,
        deliverables: c.v.split(BR).filter(Boolean),
        orderedMediaIds: c.photos,
        coverMediaId: c.cover,
        heroMediaId: c.hero,
        coverAnimated: desired(i, c, "cover"),
        heroAnimated: desired(i, c, "hero"),
        keepCurrentCoverPoster: poster(i, c, "cover"),
        keepCurrentHeroPoster: poster(i, c, "hero"),
        status: statusOf(i),
      };
    });
    const data = {
      actualFilms: seen,
      actualShotMediaIds: shots,
      version: "CHIM-draft-v5",
      sourceCommit: base,
      createdAt: new Date().toISOString(),
      publish: false,
      scope: "仅供本地制作。未经明确确认，不删除线上记录，不发布或部署。",
      changes: details,
      removedFromLocalDraft: state.removed.filter((i) => cat[i]),
      libraryOrder: liveOrder(),
      targets: state.groups,
      motionTargets: Object.fromEntries(state.order.filter(canEdit).map((i) => {
        const c = activeItem(i);
        return [i, { cover: desired(i, c, "cover"), hero: desired(i, c, "hero"), locked: motionLocked(areas(i)) }];
      })),
      requiredImages: state.picks,
      imageScope: Object.fromEntries([...zones, "compact"].map(k => [k, k === "compact" ? "showreel" : pickKey(k)])),
      uploaded: Object.fromEntries(Object.keys(attached()).map((k) => [k, state.uploads[k]])),
      tasks: items.map((x) => ({ ...x, caseName: name(x.i) })),
    };
    const lines = [
      "CHIM 晴和 / 案例制作清单",
      "网站基准 " + base + "。先核对最新素材。保留未列明的内容，不删除原文件，不发布。",
      "",
    ];
    for (const [j, x] of items.entries()) {
      lines.push(j + 1 + ". " + x.text + " ｜ " + name(x.i) + " · " + x.i, x.detail);
      for (const m of x.media) lines.push("   " + m + "  " + (state.uploads[m]?.name || "按案例媒体 ID 匹配原图"));
    }
    if (!items.length) lines.push("没有待制作或待核对的动效。");
    const affected = zones.filter((k) => items.some((x) => x.key === k));
    for (const k of affected) lines.push(labels[k] + "目标名单  " + (group(k).join(" → ") || "空"));
    if (details.length) lines.push("", "案例资料变更");
    for (const x of details) {
      lines.push(
        (cat[x.id] ? "编辑" : "新建") +
          " " +
          x.brandName +
          "（" +
          x.id +
          "）" +
          " · " +
          x.orderedMediaIds.length +
          " 张图",
      );
      for (const r of roles)
        lines.push(
          "   " +
            lab(r) +
            " · " +
            (x[r + "Animated"] ? "动态" : "静态") +
            " · " +
            (poster(x.id, activeItem(x.id), r) ? "保留现用海报" : x[r + "MediaId"] || "未选图"),
        );
    }
    if (details.length) lines.push("按 manifest.json 核对最新文案、图序和展示角色。图库排序不改变封面或 Hero。");
    if (data.removedFromLocalDraft.length)
      lines.push("草稿移除  " + data.removedFromLocalDraft.join("、") + "。不授权删除网站文件或记录。");
    lines.push("全站按案例总序筛选。首屏电脑与手机共用首屏选图，其余使用共用选图。镜头去重交给剪辑 Agent，不得遗漏入选案例。");
    for (const i of state.order.filter(canEdit)) {
      const { shared = [], showreel = [] } = state.picks[i] || {};
      if (shared.length) lines.push(i + " 共用选图  " + shared.join("、"));
      if (showreel.length) lines.push(i + " 首屏独立选图  " + showreel.join("、"));
    }
    lines.push("仅制作明确勾选的动效。按片核对必选案例和必用图，交回成片、独立海报或沿用说明、截图与时间码。");
    if (Object.keys(data.uploaded).length)
      lines.push("请同时提供交接包。新增原图按 uploads.json 对应，未经提供不得猜图。");
    return { items, data, text: lines.join(BR) };
  }
  function changeItem(i, c) {
    if (cat[i] && eq(record(i), c)) delete state.changes[i];
    else state.changes[i] = cp(c);
  }
  function validateCase() {
    const { id: i, c, zs } = editor;
    c.b = c.b.trim();
    c.year = c.year.trim();
    if (c.year && !/^[1-9][0-9]{3}$/.test(c.year)) return "项目年份请填四位数字或留空";
    c.p = c.p.trim();
    if (!c.b) return "请填写品牌名";
    if (state.removed.includes(i)) return "此案例在回收站，请先恢复后再发布。";
    if (state.order.some((j) => j !== i && exists(j) && activeItem(j).b === c.b && activeItem(j).p === c.p))
      return "品牌名与项目名重复，请补充项目名";
    if (c.t === "branding" && !c.c.length) return "请至少选一个作品分类";
    if (c.v.split(BR).filter(Boolean).length > 12 || c.v.split(BR).some((s) => Array.from(s).length > 20))
      return "交付内容最多 12 项，每项不超过 20 字";
    if (c.photos.length < 2) return "已发布或参与编排的案例至少要有两张图，供封面与 Hero 使用";
    if (c.photos.length >= 2 && (!c.cover || !c.hero)) return "请指定封面和 Hero 的图片";
    if ((c.dyn.cover && !c.cover) || (c.dyn.hero && !c.hero)) return "已勾选动态，请先指定对应图片";
    if (zs.some((k) => !validZone(c, k))) return "所属分类已变化，请先移除不再匹配的展示位置";
    return "";
  }
  function stageCase() {
    const { id: i, c } = editor;
    const fresh = !state.order.includes(i);
    snapshot(i);
    place(state, editor);
    delete drafts[i];
    editor = null;
    modal = null;
    imagePage = 0;
    if (!fresh && backPage === "batch") view = "batch";
    else if (fresh || backPage !== "home") {
      view = "cases";
      filter = "live";
      category = "";
      query = "";
      page = Math.floor(Math.max(0, filtered().indexOf(i)) / 12);
    } else {
      view = "home";
      focus = i;
      slot = pickKey(zone);
    }
    locationId = i;
    const count = tasks().filter((x) => x.i === i && x.kind === "motion").length;
    notice = "已加入待发布「" + c.b + "」" + (count ? " · " + count + " 项动效待制作" : "") + " · 点发布网站生效";
    save();
    render();
    return "";
  }

  function draftIds() {
    return [...new Set([...Object.keys(drafts).sort((a,b) => drafts[b].updatedAt.localeCompare(drafts[a].updatedAt)),
      ...state.order.filter(i => canEdit(i) && !activeItem(i).pub)])];
  }
  function filtered() {
    const q = query.trim().toLowerCase();
    if (filter === "draft") return draftIds().filter(i => {
      const c = drafts[i]?.c || activeItem(i);
      return (!category || validZone(c, category)) && (!q || [i,c.b,c.p,c.h].join(" ").toLowerCase().includes(q));
    });
    return state.order.filter((i) => {
      const c = activeItem(i);
      return (
        (filter === "trash"
          ? state.removed.includes(i)
          : exists(i) &&
            (filter === "archived"
              ? cat[i]?.ret
              : !cat[i]?.ret &&
                (filter === "active" ||
                  (filter === "live" && activeItem(i).pub) ||
                  (filter === "draft" && !activeItem(i).pub) ||
                  (filter === "motion" && roles.some((r) => desired(i, c, r)))))) &&
        (!category || validZone(c, category)) &&
        (!q || [i, c.b, c.p, c.h].join(" ").toLowerCase().includes(q))
      );
    });
  }
  function pages(list, p, cmd, n = 12) {
    return list.length <= n
      ? ""
      : '<div class="row between mt"><span class="mini">' +
          (p * n + 1) +
          "–" +
          Math.min(list.length, p * n + n) +
          " / " +
          list.length +
          '</span><div class="row">' +
          btn(cmd + ":" + (p - 1), "上一页", "", off(!p)) +
          btn(cmd + ":" + (p + 1), "下一页", "", off(p * n + n >= list.length)) +
          "</div></div>";
  }
  function card(i, n, mode) {
    const privateCard = mode === "cases" && filter === "draft" && drafts[i];
    const c = privateCard ? privateCard.c : activeItem(i),
      lib = mode === "cases",
      add = mode === "add",
      trash = lib && filter === "trash",
      can = !!privateCard || canEdit(i),
      missing = !lib && !add && (filmMissing(i, zone) || (zone === "featured" && areas(i).length === 1));
    const dragOK = !privateCard && !trash && !add && (!lib || (can && !query.trim()));
    const msg = lib
      ? [c.p, c.h].filter(Boolean).join(" · ") || i
      : add
        ? i
        : missing
          ? zone === "featured"
            ? areas(i).length === 1
              ? "待指定影片"
              : "待加入"
            : sel[zone].includes(i)
              ? "已选 · 漏镜"
              : "新增 · 待入镜"
          : c.p || i;
    const requested = r => privateCard ? motionWanted(c, privateCard.zs, r) : desired(i,c,r);
    const pending = roles.filter(r => requested(r) && (!delivered(i,r) || anyChanged(c,i,r))).map(lab);
    const s = roles.filter(requested).map(lab);
    const command = trash ? "restore:" + i : add ? "add:" + i : lib ? (can ? "open:" : "look:") + i : "pick:" + i;
    const imageLabel = trash ? "恢复" : add ? "加入" : lib ? (can ? "编辑" : "查看归档") : "查看编排";
    return (
      '<article class="tile ' +
      (missing ? "issue " : "") +
      ((lib && locationId === i) || (!lib && !add && i === focus) ? "selected" : "") +
      '" data-id="' +
      esc(i) +
      '" ' +
      (dragOK ? 'data-sort="' + mode + '" data-rank="' + n + '"' : "") +
      ">" +
      btn(
        command,
        image(i, c.cover, "", poster(i, c, "cover") ? "cover" : "") +
          '<span class="pin ' +
          (dragOK ? "grip" : "") +
          '">' +
          (add ? "＋" : (dragOK ? "⠿ " : "") + String(n + 1).padStart(2, "0")) +
          "</span>",
        "media",
        'aria-label="' + imageLabel + " " + esc(title(c)) + '" draggable="false"',
      ) +
      '<div class="meta"><div><span class="title">' +
      esc(c.b || "未命名案例") +
      '</span><div class="cap ' +
      (missing ? "warn" : "") +
      '">' +
      (!privateCard && can && !add && (!lib || category || filter !== "live" || query) && c.pub ? "总序 " + globalRank(i) + " · " : "") +
      esc(msg) +
      "</div></div>" +
      "</div>" +
      (lib
        ? '<div class="buttons row"><span class="tiny">' +
          (trash ? "已移除" : privateCard ? "草稿 · " + time(privateCard.updatedAt) :
            statusOf(i) + (drafts[i] ? " · 有草稿" : "")) +
          "</span>" +
          (s.length
            ? '<span class="flag ' +
              (pending.length ? "warn" : "") +
              '">' +
              (pending.length ? pending : s).join(" + ") +
              (pending.length ? " 待制" : " 动态") +
              "</span>"
            : '<span class="tiny">静态</span>') +
          '</div><div class="card-actions row">' +
          btn(command, trash ? "恢复" : can ? "编辑" : "查看", "line") +
          (privateCard ? btn("discard:" + i, "删除草稿", "line danger right") : "") +
          (dragOK ? btn("pos:cases:" + i, "移位", "line right", 'aria-label="移动到指定位置"') : "") +
          "</div>"
        : "") +
      "</article>"
    );
  }
  function library() {
    const a = filtered(),
      all = state.order.filter(exists);
    const tabs = [
      ["live", "作品总序", liveOrder().length],
      ["active", "案例库", all.filter(canEdit).length],
      ["draft", "草稿", draftIds().length],
      ["motion", "动态", all.filter((i) => canEdit(i) && roles.some((r) => desired(i, activeItem(i), r))).length],
      ["archived", "归档", all.filter((i) => cat[i]?.ret).length],
      ["trash", "回收站", state.removed.length],
    ];
    page = Math.max(0, Math.min(page, Math.ceil(a.length / 12) - 1));
    const start = page * 12;
    return (
      '<div class="pad"><div class="row between"><div><h1>案例管理</h1><div class="mini" style="margin-top:4px">拖动缩略图或点「移位」，同步作品页、首页精选和影片顺序。筛选后只调组内位置。</div></div>' +
      btn("new", "＋ 新建案例", "main") +
      "</div>" +
      '<div class="row between mt"><div class="segment library-filters">' +
      tabs.map(([k, t, n]) => btn("filter:" + k, t + " " + n, "flat", press(k === filter))).join("") +
      '</div><div class="row"><select id="cm-category" aria-label="作品分类">' +
      ["all", ...types, "photography"].map(k =>
        '<option value="' + k + '"' + selected(k === (category || "all")) + '>' +
        (k === "all" ? "全部分类" : labels[k]) + '</option>').join("") +
      '</select><input type="search" class="search" placeholder="搜索品牌、项目或编号" id="cm-find" aria-label="搜索案例" value="' +
      esc(query) +
      '"></div></div>' +
      (query.trim() ? '<p class="mini mt">找到 ' + a.length + " 个案例，清空搜索后可排序。</p>" : "") +
      '<div class="grid space library-cards">' +
      a
        .slice(start, start + 12)
        .map((i, j) => card(i, j + start, "cases"))
        .join("") +
      "</div>" +
      (a.length
        ? ""
        : '<div class="empty">' + (filter === "trash" ? "回收站为空" : "这里还没有匹配的案例") + "</div>") +
      pages(a, page, "page") +
      "</div>"
    );
  }
  function dual(i, c, r, inline = false) {
    const dyn = desired(i, c, r),
      m = c[r],
      pos = c.photos.indexOf(m) + 1,
      existsMotion = delivered(i, r),
      changed = anyChanged(c, i, r);
    const chip = dyn
      ? !m
        ? "待选图"
        : !existsMotion
          ? "保存后加入清单"
          : changed
            ? "保存后重做"
            : "已有动效"
      : cat[i]?.dyn[r]
        ? "转为静态"
        : "静态展示";
    return (
      '<div class="rolebox ' +
      (dyn ? "active" : "") +
      '">' +
      btn(
        "source:" + r,
        image(i, m, "fit", poster(i, c, r) ? r : "") +
          '<span class="pin">' +
          (poster(i, c, r) ? "现用海报" : pos ? "图 " + pos : "选择图片") +
          "</span>",
        "picture",
        'aria-label="更换' + lab(r) + '图片"',
      ) +
      '<label class="check"><input type="checkbox" data-motion="' +
      r +
      '"' +
      checked(dyn) + off(motionLocked(editor.zs)) +
      ">动态" +
      (r === "hero" ? " Hero" : "封面") +
      '</label><div class="mini ' +
      (dyn ? "success" : "") +
      '" >' +
      chip +
      "</div>" +
      (dyn && cat[i]?.posters[r] && changed && c.photos.includes(record(i)[r])
        ? btn("poster:" + r, "恢复现用海报", "line")
        : "") +
      "</div>"
    );
  }
  function destinations(i, c, zs, editing = false) {
    return zones
      .filter((k) => validZone(c, k) || zs.includes(k))
      .map((k) =>
        btn(
          (editing ? "assign:" : "toggle:") + k,
          (zs.includes(k) ? "✓ " : "＋ ") +
            (k === "featured" ? "精选" : k === "showreel" ? "首屏" : tag(k)) +
            (!validZone(c, k) ? " · 需移除" : ""),
          "tag",
          press(zs.includes(k)),
        ),
      )
      .join("");
  }
  function photoGrid(i, c, p, mode, role, picked) {
    const edit = mode === "edit",
      n = edit ? 12 : 8,
      start = p * n;
    return (
      '<div class="photos ' +
      (edit ? "" : "picker") +
      ' mt">' +
      c.photos
        .slice(start, start + n)
        .map((m, j) => {
          const num = start + j,
            idx = cat[i]?.mid.indexOf(m) ?? -1,
            star = idx >= 0 && cat[i].stars.includes(idx + 1),
            key = roles
              .filter((r) => c[r] === m && !poster(i, c, r))
              .map(lab)
              .join(" + "),
            marked = picked.includes(m);
          return (
            '<div class="tile ' +
            (marked ? "selected" : "") +
            '" ' +
            (edit ? 'data-sort="media" data-rank="' + num + '"' : "") +
            ">" +
            btn(
              (edit ? "photo:" : "must:") + num,
              image(i, m, "fit") +
                '<span class="pin ' +
                (edit ? "grip" : "") +
                '">' +
                (edit ? "⠿ " : "") +
                (num + 1) +
                (star ? " ★" : "") +
                "</span>" +
                (marked ? '<span class="checked">' + (edit ? "✓" : picked.indexOf(m) + 1) + "</span>" : ""),
              "media",
              'aria-label="' + (edit ? "选择图片 " : "指定必用图 ") + (num + 1) + '" ' + press(marked),
            ) +
            (edit
              ? '<div class="cap">' +
                (key ? '<span class="mark">' + key + "</span> " : "") +
                (editor.req.shared?.includes(m) ? '<span class="mark">共用 ' + (editor.req.shared.indexOf(m) + 1) + '</span> ' : "") +
                (editor.req.showreel?.includes(m) ? '<span class="mark">首屏</span> ' : "") +
                esc(state.uploads[m]?.name || editor?.added[m]?.name || (!key ? "图 " + (num + 1) : "")) +
                "</div>"
              : "") +
            "</div>"
          );
        })
        .join("") +
      "</div>" +
      pages(c.photos, p, edit ? "imgpage" : "picpage", n)
    );
  }
  function startEdit(i) {
    const c = record(i);
    const saved = drafts[i];
    const item = saved ? cp(saved.c) : i ? cp(activeItem(i)) : c;
    backPage = ["home", "sheet", "batch"].includes(view) ? view : "cases";
    const q = i || idgen("C");
    editor = {
      id: q,
      c: item,
      added: Object.fromEntries(item.photos.filter(m => metadata[m]).map(m => [m, metadata[m]])),
      zs: saved ? [...saved.zs] : i ? areas(i) : [],
      req: cp(saved?.req || state.picks[q] || {}),
      selected: item.cover || item.photos[0] || "",
      pick: "",
      error: "",
      new: !i || !exists(i),
    };
    editor.initial = JSON.stringify([editor.c, editor.zs, editor.req]);
    imagePage = Math.floor(Math.max(0, item.photos.indexOf(item.cover)) / 12);
    view = "editor";
    modal = null;
    render();
  }
  function mediaEditor() {
    const { id: i, c, selected: m, pick } = editor,
      j = c.photos.indexOf(m);
    const a = roles
      .map((r) =>
        btn(
          "set:" + r,
          c[r] === m && !poster(i, c, r) ? "✓ " + lab(r) : "设为" + lab(r),
          "",
          off(!m) + press(c[r] === m && !poster(i, c, r)),
        ),
      )
      .join("");
    return (
      '<section class="space sep" id="cm-library"><div class="row between"><h2>案例图片 <span class="mini">' +
      c.photos.length +
      ' 张</span></h2><div class="row">' +
      (j >= 0
        ? '<span class="mini">已选第 ' +
          (j + 1) +
          " 张</span>" +
          a +
          btn("use:shared", "共用图", "tag", press(editor.req.shared?.includes(m))) +
          btn("use:showreel", "首屏图", "tag", press(editor.req.showreel?.includes(m))) +
          btn("shift:-1", "←", "line", 'aria-label="图片前移"' + off(j === 0)) +
          btn("shift:1", "→", "line", 'aria-label="图片后移"' + off(j === c.photos.length - 1)) +
          btn("pos:media:" + m, "移位", "line") +
          btn("remove-photo", "移除图片", "flat danger")
        : "") +
      "</div></div>" +
      '<div class="mini mt">共用图 ' + (editor.req.shared?.length || 0) + ' 张 · 首屏图 ' + (editor.req.showreel?.length || 0) +
      ' 张。首张共用图作首页和作品封面，全部共用图用于分类片。首屏单独选，Hero 可在图库指定。★ 为历史参考。</div>' +
      (pick
        ? '<div class="tip mt" style="background:var(--mint)">点下方图片设为' +
          lab(pick) +
          "　" +
          btn("endpick", "取消选择", "line") +
          "</div>"
        : "") +
      (c.photos.length
        ? photoGrid(i, c, imagePage, "edit", pick, [m])
        : '<div class="empty">上传图片后，第一张默认做封面，第二张默认做 Hero，可分别更换。</div>') +
      "</section>"
    );
  }
  function form() {
    const { id: i, c, zs, error } = editor;
    const inp = (k, t, placeholder = "", long = false) =>
      '<label class="field">' +
      t +
      (long
        ? '<textarea rows="3" data-field="' +
          k +
          '" placeholder="' +
          esc(placeholder) +
          '">' +
          esc(c[k]) +
          "</textarea>"
        : '<input data-field="' + k + '" value="' + esc(c[k]) + '" placeholder="' + esc(placeholder) + '">') +
      "</label>";
    const choices = types
      .map(
        (k) =>
          '<label class="check"><input type="checkbox" data-cat="' +
          k +
          '"' +
          checked(c.c.includes(k)) +
          ">" +
          labels[k] +
          "</label>",
      )
      .join("");
    const controls =
      btn("cancel", "返回", "flat", off(busy)) + btn("save", busy ? "读取图片中…" : "保存草稿", "", off(busy)) +
      btn("stage", "加入待发布", "", off(busy)) + btn("publish-case", "保存并发布", "main", off(busy));
    return (
      '<div class="actionbar row between"><div class="row"><h1>' +
      (editor.new ? "新建案例" : "编辑案例") +
      '</h1><span class="mini">' +
      (editor.new ? "新草稿" : esc(i) + (drafts[i] ? " · 编辑草稿" : "")) +
      '</span></div><div class="row">' +
      controls +
      '</div></div><div class="pad">' +
      (error ? '<div role="alert" class="tip warn" style="margin-bottom:12px">' + esc(error) + "</div>" : "") +
      '<div class="editor"><section class="fields stack"><h2>基本信息</h2><div class="pair">' +
      inp("b", "品牌名", "必填") +
      inp("p", "项目名", "可选") +
      '</div><div class="pair"><label class="field">所属业务<select data-field="t"><option value="branding"' +
      selected(c.t === "branding") +
      '>品牌设计</option><option value="photography"' +
      selected(c.t === "photography") +
      ">商业摄影</option></select></label>" +
      inp("h", "行业", "例如咖啡") +
      "</div>" +
      (c.t === "branding" ? '<div class="row"><span class="mini">作品分类</span>' + choices + "</div>" : "") +
      inp("year", "项目年份", "选填，留空则不显示") +
      inp("d", "案例简介", "填写案例介绍", true) +
      "<details " +
      (c.v ? "open" : "") +
      "><summary>交付内容（可选）</summary><div>" +
      inp("v", "每行一项", "如品牌设计、包装设计", true) +
      '</div></details><span class="mini">编辑中自动存草稿，不影响线上内容。选「加入待发布」可与排序、精选一起发布。</span></section>' +
      '<section class="mediafields stack"><div class="row between"><h2>封面与 Hero</h2><span class="mini">' + (motionLocked(zs) ? "首页已锁定两项动效" : "可分别勾选，保存后更新清单") + '</span></div>' +
      '<div class="drop" id="cm-drop"><input type="file" accept="image/png,image/jpeg,image/webp,image/avif" multiple id="cm-files" class="vis">' +
      btn("upload", "＋ 上传图片", "deep", off(busy)) +
      '<span class="mini">' +
      (busy ? "读取中…" : "可多选或拖入图片") +
      "</span></div>" +
      '<div class="pair roles">' +
      roles.map((r) => dual(i, c, r)).join("") +
      "</div>" +
      '<div><div class="row between"><h3>首页展示位置</h3><span class="mini">移出全部位置后恢复原动效设置</span></div><div class="row mt">' +
      destinations(i, c, zs, true) +
      "</div></div></section></div>" +
      mediaEditor() +
      '<div class="space sep row between">' +
      (editor.new
        ? '<span class="mini">发布前请指定封面和 Hero</span>'
        : btn("delete:" + i, "删除案例", "danger", off(busy))) +
      '<div class="row">' +
      controls +
      "</div></div></div>"
    );
  }
  function selectCase(i, k = zone) {
    zone = k;
    focus = i || "";
    zpage = Math.floor(Math.max(0, group(k).indexOf(i)) / 12);
    slot = pickKey(k);
    photoPage = 0;
    showPicker = false;
    view = "home";
    gallery = false;
  }
  function sidebar() {
    const i = focus;
    if (!i || !exists(i)) return '<aside><div class="empty">添加案例后可在此选图</div></aside>';
    const c = activeItem(i),
      ks = areas(i),
      at = group(zone).indexOf(i),
      hole = i === "N011" && zone === "drinks" && at >= 0 && filmMissing(i, zone);
    const pics = savedPick(i, slot);
    const required =
      '<section><div class="row between"><h2>案例选图</h2>' +
      btn("picker", showPicker ? "收起" : "选图 · " + c.photos.length, "line") +
      '</div><div class="row mt">' +
      btn("scope:shared", "共用图 " + savedPick(i, "shared").length, "tag", press(slot === "shared")) +
      btn("scope:showreel", "首屏图 " + savedPick(i, "showreel").length, "tag", press(slot === "showreel")) +
      '</div><div class="mini mt">' +
      (slot === "shared" ? "第 1 张作精选和作品封面，所有分类片共用。更换封面会更新动效清单。" :
        "仅用于首屏电脑和手机版。" + (ks.includes("showreel") ? "" : "本案未入选首屏，可提前选图。")) +
      '</div><div class="mini mt">' +
      (pics.length ? "已选 " + esc(pics.map(m => labelPhoto(i, m)).join("、")) :
        "未指定时保留现有素材，缺镜由 Agent 选图。") +
      "</div>" +
      (showPicker ? photoGrid(i, c, photoPage, "picker", slot, pics) : "") +
      "</section>";
    return (
      '<aside id="cm-aside"><div class="row between"><h2>' +
      esc(name(i)) +
      "</h2>" +
      btn("open:" + i, "编辑案例", "line") +
      "</div>" +
      (hole
        ? '<img class="old" alt="旧版豚豚冰屋" src="' +
          old +
          '"><div class="tip warn">茶饮片缺少此案。旧版第 13 镜可供参考，已列入清单。</div>'
        : "") +
      '<section><h3>展示位置</h3><div class="row mt">' +
      destinations(i, c, ks) +
      "</div>" +
      (ks.length === 1 && ks[0] === "featured" ? '<div class="tip warn mt">还需至少选一条影片</div>' : "") +
      "</section>" +
      (at >= 0
        ? '<section class="row between"><span>' +
          labels[zone] +
          " · 第 " +
          (at + 1) +
          ' 位</span><div class="row">' +
          btn("pos:home:" + i, "移位", "line") +
          btn("move:-1", "↑ 前移", "line", off(!at)) +
          btn("move:1", "↓ 后移", "line", off(at === group(zone).length - 1)) +
          "</div></section>"
        : "") +
      required +
      '<section><div class="row between"><h3>案例动效</h3><span class="mini">' + (motionLocked(ks) ? "首页已锁定两项动效" : "可独立设置") + '</span></div><div class="row mt">' +
      roles
        .map(
          (r) =>
            '<label class="check"><input type="checkbox" data-quick="' +
            r +
            '"' +
            checked(desired(i, c, r)) + off(motionLocked(ks)) +
            ">动态 " +
            lab(r) +
            "</label>",
        )
        .join("") +
      "</div></section></aside>"
    );
  }
  function home(a) {
    const list = group(zone),
      delta = a.filter((x) => x.key === zone);
    const nav =
      '<div class="row zone">' +
      zones
        .map(
          (k, j) =>
            (j === 2 ? '<span class="pipe"></span><span class="tiny">分类片</span>' : "") +
            btn(
              "zone:" + k,
              labels[k] + (a.some((x) => x.key === k) ? ' <span class="warning">●</span>' : ""),
              "flat",
              press(k === zone),
            ),
        )
        .join("") +
      "</div>";
    if (gallery) {
      const candidates = state.order.filter(
        (i) => canEdit(i) && !list.includes(i) && validZone(activeItem(i), zone) && activeItem(i).photos.length >= 2,
      );
      return (
        nav +
        '<div class="pad"><div class="row between"><h2>加入' +
        labels[zone] +
        " · " +
        candidates.length +
        " 个可选案例</h2>" +
        btn("closegallery", "返回编排") +
        '</div><div class="grid space">' +
        candidates
          .slice(photoPage * 12, photoPage * 12 + 12)
          .map((i, j) => card(i, j, "add"))
          .join("") +
        "</div>" +
        pages(candidates, photoPage, "picpage") +
        "</div>"
      );
    }
    zpage = Math.min(Math.max(0, Math.ceil(list.length / 12) - 1), zpage);
    const start = zpage * 12;
    return (
      nav +
      '<div class="split"><div class="pad"><div class="row between"><div><h1>' +
      (zone === "featured" || zone === "showreel" ? labels[zone] : labels[zone] + "分类片") +
      '</h1><div class="mini mt">' +
      list.length +
      " 案入选" +
      (zone === "featured" ? " · 同步关于页，首位展示视频" : " · " + list.filter((i) => !filmMissing(i, zone)).length + " 案有分镜") +
      (delta.length ? ' · <span class="warning">' + delta.length + " 项差异</span>" : "") +
      "</div></div>" +
      btn("gallery", "＋ 添加案例") +
      '</div><p class="mini mt">按作品总序排列。拖动会同步全站，组外案例位置不变。</p><div class="grid space">' +
      list
        .slice(start, start + 12)
        .map((i, j) => card(i, j + start, "home"))
        .join("") +
      "</div>" +
      pages(list, zpage, "zpage") +
      "</div>" +
      sidebar() +
      "</div>"
    );
  }
  function sheet() {
    const { items: a, data, text } = exportData();
    return (
      '<div class="pad"><div class="row between"><div><h1>Agent 清单 <span class="mini">' +
      a.length +
      ' 项</span></h1><div class="mini mt">按案例和用途核对入选名单与实际成片</div></div><div class="row">' +
      btn("copy", "复制清单", "") +
      btn("pack", "导出交接包", "main") +
      "</div></div>" +
      '<div class="mini mt" id="cm-copy" aria-live="polite">' +
      (Object.keys(data.uploaded).length
        ? "交接包包含本次新增的原图、制作清单与数据。"
        : "已完成且没有换图的动效自动沿用。") +
      "</div>" +
      (a.length
        ? a
            .map((x) => {
              const c = activeItem(x.i),
                pic = x.media[0] || c.cover;
              return (
                '<div class="task"><div class="preview">' +
                (x.i === "N011" && x.key === "drinks" && !x.media.length && x.text.includes("漏镜")
                  ? '<img class="thumb" src="' + old + '" alt="">'
                  : image(x.i, pic, "fit", !x.media.length && poster(x.i, c, "cover") ? "cover" : "")) +
                '</div><div><div class="row"><span class="flag ' +
                (x.kind === "display" ? "" : "warn") +
                '">' +
                esc(x.text) +
                "</span><b>" +
                esc(title(c)) +
                '</b><span class="tiny">' +
                esc(x.i) +
                '</span></div><div class="body">' +
                esc(x.detail) +
                "</div></div>" +
                btn("jump:" + x.i + ":" + x.key, exists(x.i) ? "查看" : "恢复", "line") +
                "</div>"
              );
            })
            .join("")
        : '<div class="empty">没有待处理的制作任务</div>') +
      '<div class="row between mt"><span class="mini">案例资料变更 ' +
      data.changes.length +
      " · 草稿移除 " +
      state.removed.length +
      " · 新图 " +
      Object.keys(data.uploaded).length +
      "</span>" +
      btn("back", "返回", "flat") +
      '</div><textarea class="brief mt" id="cm-text" readonly aria-label="Agent 清单内容" rows="6">' +
      esc(text) +
      "</textarea></div>"
    );
  }
  function confirmBox() {
    const i = modal.i;
    let h = "删除案例",
      msg = "",
      action = "移入回收站";
    if (modal.type === "pos") {
      return (
        '<div class="pad"><section class="confirm" role="dialog" aria-label="调整位置"><h2>调整顺序</h2><div class="mt">' +
        (modal.mode === "media" ? "所选图片" : esc(name(i))) +
        " · 当前第 " +
        (modal.from + 1) +
        " 位，共 " +
        modal.size +
        ' 位</div>' +
        (modal.mode === "media" ? "" : '<p class="mini mt">按当前列表移位，同步全站排序。列表外的案例保留原位。</p>') +
        '<div class="row mt"><label>移至第 <input type="number" id="cm-rank" min="1" max="' +
        modal.size +
        '" required step="1" value="' +
        (modal.from + 1) +
        '" style="width:78px"> 位</label>' +
        btn("dismiss", "取消") +
        btn("reposition", "确定", "main") +
        "</div></section></div>"
      );
    }
    if (modal.type === "leave" && modal.next === "sheet")
      return (
        '<div class="pad"><section class="confirm" role="alertdialog" aria-label="保存后查看清单"><h2>先保存这次修改？</h2><div class="mt">加入待发布后，清单会按最新选图和勾选项更新。</div><div class="row mt">' +
        btn("dismiss", "继续编辑") +
        btn("savesheet", "加入待发布并查看清单", "main") +
        "</div></section></div>"
      );
    if (modal.type === "remove") {
      const where = areas(i);
      h = "移除「" + esc(name(i)) + "」？";
      msg =
        (where.length ? "将从" + where.map((k) => labels[k]).join("、") + "移除，并生成受影响的更新清单。" : "") +
        "可在回收站恢复。不会删除原图或修改线上内容。";

    } else if (modal.type === "photo") {
      h = "移除这张图片？";
      msg = "将同时移除这张图在草稿里的用途，保存前可重新选图。";
      action = "移除图片";
    } else if (modal.type === "look") {
      const c = activeItem(i);
      return (
        '<div class="pad"><div class="row between"><h2>' +
        esc(title(c)) +
        " · 已归档</h2>" +
        btn("dismiss", "返回") +
        '</div><p class="mt">' +
        esc(c.d) +
        '</p><div class="photos mt">' +
        c.photos.map((m) => '<div class="tile"><div class="media">' + image(i, m, "fit") + "</div></div>").join("") +
        "</div></div>"
      );
    }
    return (
      '<div class="pad"><section class="confirm" role="alertdialog" aria-label="' +
      h +
      '"><h2>' +
      h +
      '</h2><div class="mt">' +
      msg +
      '</div><div class="row mt">' +
      btn("dismiss", "取消") +
      btn("confirm", action, "alert") +
      "</div></section></div>"
    );
  }
  const batch = createBatch({
    root, rows: liveOrder,
    item: activeItem, areas, group, validZone, pending: pendingRole, toggle: switchArea,
    changeItem, apply, render, labels, zones, roles, lab, title, btn, esc, off, press,
    thumb: (i, c) => image(i, c.cover, "", poster(i, c, "cover") ? "cover" : "").replace("<img ", '<img loading="lazy" '),
  });
  let batchTop = 0;
  function render() {
    rememberEditor();
    const panel = root.querySelector(".batch-scroll");
    if (panel) batchTop = panel.scrollTop;
    const focused = view === "batch" ? document.activeElement : null;
    const focusCmd = focused?.dataset?.cmd;
    if (drag) stopDrag();
    const a = tasks(),
      editing = !!editor;
    const top =
      '<header class="row top">' +
      btn("cases", "案例管理", "flat", press(view === "cases" || editing)) +
      btn("batch", "批量编排", "flat", press(view === "batch")) +
      btn("home", "首页编排", "flat", press(view === "home")) +
      '<span class="storage right" data-storage role="status" aria-live="polite"></span>' +
      btn("undo", "撤销", "flat", off(!history.length || editing || modal)) +
      btn("sheet", 'Agent 清单 <span class="count">' + a.length + "</span>", "main", off(busy)) +
      (!editing && !modal && !submitted ? btn("publish", "发布网站", "deep", off(busy || submitting)) : "") +
      "</header>";
    const body = modal
      ? confirmBox()
      : editing
        ? form()
        : view === "cases"
          ? library()
          : view === "home"
            ? home(a)
            : view === "batch" ? batch.draw(a) : sheet();
    const footer =
      editor || modal
        ? ""
        : '<footer class="row between bottom"><span class="mini" role="status">' +
          esc(notice || "草稿仅自己和团队可见。「发布网站」仅提交待发布内容及编排调整。") +
          "</span>" +
          (view === "sheet" ? "" : btn("sheet", "查看差异 →", "line")) +
          "</footer>";
    const message = errors || lastMessage;
    const info = message
      ? '<div class="tip ' +
        (errors ? "warn" : "") +
        '" role="status">' +
        esc(message) +
        (submitted ? btn("reload", "读取最新版本", "line") : "") +
        "</div>"
      : "";
    const sync = '<div data-sync class="tip warn" hidden><span></span> ' + btn("retry", "重试保存", "line") +
      btn("backup", "下载备份", "line") + '</div>';
    root.innerHTML = top + sync + info + body + footer;
    const scroll = root.querySelector(".batch-scroll");
    if (scroll) {
      scroll.scrollTop = batchTop;
      if (focusCmd) root.querySelector('[data-cmd="' + CSS.escape(focusCmd) + '"]')?.focus({ preventScroll: true });
      else if (focused?.id?.startsWith("batch-")) root.querySelector("#" + CSS.escape(focused.id))?.focus({ preventScroll: true });
    }
    if (storage.blocked) {
      for (const el of root.querySelectorAll('button:not([data-cmd=backup]), input, textarea, select')) el.disabled = true;
    }
    if (submitted) {
      for (const el of root.querySelectorAll(
        "button:not([data-cmd=retry],[data-cmd=backup],[data-cmd=reload],[data-cmd=sheet],[data-cmd=pack],[data-cmd=copy])",
      ))
        el.disabled = true;
    }
    root.inert = submitting;
    storageText();
  }
  function setSource(i, c, r, m) {
    if (!m || !c.photos.includes(m)) return;
    if (cat[i]?.posters[r] && m === record(i)[r]) {
      c.explicit ??= {};
      c.explicit[r] = true;
    } else if (c.explicit) delete c.explicit[r];
    c[r] = m;
  }
  function assignSource(r, m) {
    const c = editor.c;
    if (!m || !c.photos.includes(m)) return;
    setSource(editor.id, c, r, m);
    if (r === "cover" && editor.req.shared?.length)
      editor.req.shared = [m, ...editor.req.shared.filter(x => x !== m)];
    editor.selected = m;
    editor.pick = "";
  }
  function toggleImage(i, c, key, current, m) {
    const next = current.includes(m) ? current.filter(x => x !== m) : [...current, m];
    if (key === "shared" && next.length && next[0] !== c.cover) setSource(i, c, "cover", next[0]);
    return next;
  }
  function checkImages() {
    const c = editor.c;
    for (const r of roles)
      if (!c.photos.includes(c[r])) c[r] = c.photos.find((m) => m !== c[r === "hero" ? "cover" : "hero"]) || "";
  }
  async function readImages(input) {
    const incoming = Array.from(input || []);
    if (!incoming.length || busy || !editor) return;
    busy = true;
    editor.error = "";
    render();
    const fail = [];
    let first = "";
    try {
      for (const file of incoming) {
        const url = URL.createObjectURL(file);
        try {
          if (
            !["image/jpeg", "image/png", "image/avif", "image/webp"].includes(file.type) ||
            file.size > 50 * 1024 * 1024
          )
            throw new Error("image");
          const pic = new Image();
          pic.src = url;
          await pic.decode();
          if (!pic.naturalWidth || !pic.naturalHeight) throw new Error("image");
          const id = idgen("U");
          let hash = "";
          if (globalThis.crypto?.subtle)
            try {
              const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
              hash = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
            } catch {}
          files[id] = file;
          urls[id] = url;
          editor.added[id] = {
            name: file.name,
            width: pic.naturalWidth,
            height: pic.naturalHeight,
            size: file.size,
            type: file.type,
            uploadedAt: new Date().toISOString(),
            sha256: hash,
          };
          editor.c.photos.push(id);
          if (!first) first = id;
        } catch {
          URL.revokeObjectURL(url);
          fail.push(file.name);
        }
      }
      checkImages();
      if (first) {
        editor.selected = first;
        imagePage = Math.floor(editor.c.photos.indexOf(first) / 12);
      }
      if (fail.length) editor.error = "这些图片无法读取，请使用 50 MB 内的 JPG、PNG、WebP 或 AVIF。" + fail.join("、");
    } finally {
      busy = false;
      render();
    }
  }
  function setRemoved(i) {
    state.restore ??= {};
    state.restore[i] = {
      pub: activeItem(i).pub,
      idx: Object.fromEntries(areas(i).map((k) => [k, group(k).indexOf(i)])),
      picks: cp(state.picks[i] || {}),
    };
    for (const k of areas(i)) state.groups[k] = group(k).filter((m) => m !== i);
    delete state.picks[i];
    state.removed.push(i);
  }
  function restore(i) {
    const snapshot = state.restore?.[i];
    state.removed = state.removed.filter((j) => j !== i);
    if (snapshot) {
      if (typeof snapshot.pub === "boolean") changeItem(i, { ...activeItem(i), pub: snapshot.pub });
      for (const [k, pos] of Object.entries(snapshot.idx)) if (!group(k).includes(i)) group(k).splice(pos, 0, i);
      if (Object.keys(snapshot.picks).length) state.picks[i] = snapshot.picks;
      delete state.restore[i];
    }
    filter = activeItem(i).pub ? "live" : "draft";
    category = "";
    query = "";
    page = Math.floor(Math.max(0, filtered().indexOf(i)) / 12);
    locationId = i;
  }
  function swap(list, from, to) {
    if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return;
    list.splice(to, 0, list.splice(from, 1)[0]);
  }
  function move(mode, from, to) {
    if (mode === "media") {
      const c = editor.c;
      editor.selected = c.photos[from];
      swap(c.photos, from, to);
      imagePage = Math.floor(to / 12);
      render();
    } else {
      const current = mode === "home" ? group(zone) : filtered();
      const id = current[from];
      if (!canEdit(id) || !canEdit(current[to])) return;
      const before = globalRank(id), after = globalRank(current[to]);
      apply(() => {
        state.orderEdited = true;
        state.order = moveWithin(state.order, current, from, to);
        alignGroups();
        if (mode === "home") selectCase(id);
        else {
          locationId = id;
          page = Math.floor(to / 12);
        }
      }, (before && after ? "作品总序 " + before + " → " + after + " · " : "") + "已同步精选和影片目标顺序，可撤销");
    }
  }
  function goto(cmd) {
    modal = null;
    editor = null;
    notice = "";
    if (cmd === "sheet") {
      if (view !== "sheet") lastView = ["home", "batch"].includes(view) ? view : "cases";
      view = "sheet";
    } else if (cmd === "batch") view = "batch";
    else if (cmd === "home") selectCase(exists(focus) && group(zone).includes(focus) ? focus : group(zone)[0]);
    else {
      view = "cases";
      gallery = false;
    }
    render();
  }
  function guard(cmd) {
    if (editor && drafts[editor.id] && cmd === "sheet") {
      modal = { type: "leave", next: cmd };
      render();
    } else goto(cmd);
  }
  function download(blob, filename) {
    const a = document.createElement("a"),
      u = URL.createObjectURL(blob);
    a.href = u;
    a.download = filename;
    root.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30000);
  }
  on(root, "input", (e) => {
    const el = e.target;
    if (el.id === "batch-search") {
      const cursor = el.selectionStart;
      batch.update(el.id, el.value);
      root.querySelector("#batch-search")?.setSelectionRange(cursor, cursor);
    } else if (el.id === "cm-find") {
      query = el.value;
      page = 0;
      const cursor = el.selectionStart;
      render();
      const q = root.querySelector("#cm-find");
      q.focus({ preventScroll: true });
      q.setSelectionRange(cursor, cursor);
    } else if (editor && el.dataset.field && el.dataset.field !== "t") {
      editor.c[el.dataset.field] = el.value;
      rememberEditor();
    }
  });
  on(root, "change", (e) => {
    if (submitted || submitting) return;
    const el = e.target;
    if (el.tagName === "SELECT" && batch.update(el.id, el.value)) return;
    if (el.id === "cm-files") {
      void readImages(el.files);
      return;
    }
    if (el.id === "cm-category") {
      category = el.value === "all" ? "" : el.value;
      page = 0;
      return render();
    }
    if (el.dataset.quick) {
      if (motionLocked(areas(focus))) return render();
      const c = cp(activeItem(focus)),
        r = el.dataset.quick;
      if (!c[r]) {
        el.checked = false;
        startEdit(focus);
        return;
      }
      c.dyn[r] = el.checked;
      apply(() => changeItem(focus, c));
      return;
    }
    if (!editor) return;
    const c = editor.c;
    if (el.dataset.motion) {
      if (!motionLocked(editor.zs)) c.dyn[el.dataset.motion] = el.checked;
    }
    else if (el.dataset.field === "t") {
      c.t = el.value;
      c.c = c.t === "photography" ? [] : [...record(editor.id).c];
    } else if (el.dataset.cat) {
      const k = el.dataset.cat;
      c.c = el.checked ? [...c.c, k] : c.c.filter((x) => x !== k);
    } else return;
    editor.error = "";
    render();
  });
  on(root, "click", async (e) => {
    const el = e.target.closest("[data-cmd]");
    if (!el || el.disabled || busy || blocked || submitting) return;
    const [cmd, v, w] = el.dataset.cmd.split(":");
    if (cmd === "publish") return submit();
    if (cmd === "retry") return journal.flush().catch(() => {});
    if (cmd === "backup") {
      const item = workspace();
      return download(await pack("未发布资料备份", item.draft, item.files), "CHIM-未发布资料.zip");
    }
    if (cmd === "discard" && drafts[v]) {
      if (window.confirm("删除「" + title(drafts[v].c) + "」的草稿？不会影响已发布案例。")) {
        delete drafts[v];
        journal.mark();
        render();
        await journal.flush().catch(() => {});
      }
      return;
    }
    if (cmd === "reload") {
      platform.reload();
      return;
    }
    if (cmd === "dismiss") {
      modal = null;
      render();
      return;
    }
    if (cmd === "confirm") {
      const m = modal;
      modal = null;
      if (m.type === "remove") {
        const title = name(m.i);
        return apply(
          () => {
            setRemoved(m.i);
            editor = null;
            view = "cases";
            filter = "live";
            category = "";
            query = "";
            locationId = "";
          },
          "「" + title + "」已移入回收站，可撤销",
        );
      }
      if (m.type === "photo") {
        const c = editor.c,
          x = editor.selected;
        const wasCover = x === c.cover;
        c.photos = c.photos.filter((t) => x !== t);
        for (const k of Object.keys(editor.req)) editor.req[k] = editor.req[k].filter((t) => t !== x);
        checkImages();
        if (editor.req.shared?.length && wasCover)
          setSource(editor.id, c, "cover", editor.req.shared[0]);
        imagePage = Math.max(0, Math.min(imagePage, Math.ceil(c.photos.length / 12) - 1));
        editor.selected = c.photos[imagePage * 12] || "";
        editor.pick = "";
        render();
      }
      return;
    }
    if (["cases", "home", "batch", "sheet"].includes(cmd)) return guard(cmd);
    if (view === "batch" && !modal && batch.command(cmd, v, w, e.shiftKey)) return;
    if (cmd === "cancel") return guard(backPage);
    if (cmd === "back") return goto(lastView);
    if (cmd === "copy") {
      const box = root.querySelector("#cm-text"),
        info = root.querySelector("#cm-copy");
      box.focus();
      box.select();
      try {
        await navigator.clipboard.writeText(box.value);
        info.textContent = "已复制制作清单" + (Object.keys(attached()).length ? "，请同时交付新增原图。" : "。");
      } catch {
        info.textContent = "清单文字已选中，按 ⌘C 或 Ctrl+C 复制。";
      }
      return;
    }
    if (cmd === "pack") {
      const note = root.querySelector("#cm-copy");
      el.disabled = true;
      try {
        const doc = exportData();
        note.textContent = "正在打包…";
        const zip = await pack(doc.text, doc.data, attached());
        download(zip, "CHIM-案例交接-" + new Date().toISOString().slice(0, 10) + ".zip");
        note.textContent = "已生成交接包，含清单、数据和所需的新增原图。";
      } catch (err) {
        note.textContent = "无法打包。" + String(err.message);
      } finally {
        el.disabled = false;
      }
      return;
    }
    if (cmd === "undo" && history.length) {
      const previous = history.pop();
      state = previous.state;
      if (previous.entry) drafts[previous.staged] ??= previous.entry;
      batch.reset();
      locationId = "";
      notice = "已撤销上一步";
      gallery = false;
      if (view === "home" && !exists(focus)) selectCase(group(zone)[0]);
      save();
      render();
      return;
    }
    if (cmd === "jump") {
      if (!exists(v))
        return apply(() => {
          restore(v);
          view = "cases";
        }, "案例已恢复");
      if (roles.includes(w)) return startEdit(v);
      selectCase(v, w);
      render();
      return;
    }
    if (cmd === "new") return startEdit("");
    if (cmd === "open") return startEdit(v);
    if (cmd === "look") {
      modal = { type: "look", i: v };
      render();
      return;
    }
    if (cmd === "delete") {
      modal = { type: "remove", i: v };
      render();
      return;
    }
    if (cmd === "restore") return apply(() => restore(v), "已恢复案例和原展示位置");
    if (cmd === "save") return saveDraft();
    if (["publish-case", "stage", "savesheet"].includes(cmd)) {
      modal = null;
      const error = validateCase();
      if (!error) {
        if (!drafts[editor.id] && cmd !== "publish-case") rememberEditor(true);
        else rememberEditor();
        if (cmd === "publish-case") return submit(true);
        stageCase();
        void journal.flush().catch(() => {});
      }
      if (!error && cmd === "savesheet") {
        goto("sheet");
        return;
      }
      if (error) {
        editor.error = error;
        render();
        root.querySelector('[role="alert"]')?.scrollIntoView({ block: "nearest" });
      }
      return;
    }
    if (cmd === "filter") {
      filter = v;
      category = "";
      page = 0;
      query = "";
      locationId = "";
      notice = "";
    }
    if (cmd === "page") page = +v;
    if (cmd === "imgpage") imagePage = +v;
    if (cmd === "upload") {
      root.querySelector("#cm-files").click();
      return;
    }
    if (cmd === "photo") {
      const m = editor.c.photos[+v];
      if (editor.pick) assignSource(editor.pick, m);
      else editor.selected = m;
      editor.error = "";
    }
    if (cmd === "remove-photo") modal = { type: "photo", i: editor.id };
    if (cmd === "shift") {
      const p = editor.c.photos.indexOf(editor.selected);
      return move("media", p, p + Number(v));
    }
    if (cmd === "source") {
      const c = editor.c;
      editor.pick = v;
      editor.selected = c[v] || c.photos[0] || "";
      imagePage = Math.floor(Math.max(0, c.photos.indexOf(editor.selected)) / 12);
      render();
      root.querySelector("#cm-library")?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (cmd === "endpick") editor.pick = "";
    if (cmd === "set") assignSource(v, editor.selected);
    if (cmd === "poster") {
      const c = editor.c;
      c[v] = record(editor.id)[v];
      if (v === "cover" && editor.req.shared?.length)
        editor.req.shared = [c[v], ...editor.req.shared.filter(x => x !== c[v])];
      editor.selected = c[v];
      editor.pick = "";
      if (c.explicit) delete c.explicit[v];
      imagePage = Math.floor(c.photos.indexOf(c[v]) / 12);
    }
    if (cmd === "pos") {
      const ids = v === "home" ? group(zone) : v === "media" ? editor.c.photos : filtered();
      modal = { type: "pos", mode: v, from: ids.indexOf(w), size: ids.length, i: w };
      render();
      root.querySelector("#cm-rank").select();
      return;
    }
    if (cmd === "reposition") {
      const input = root.querySelector("#cm-rank");
      if (!input.reportValidity()) return;
      const { mode, from } = modal;
      modal = null;
      const to = Number(input.value) - 1;
      if (from === to) {
        render();
        return;
      }
      return move(mode, from, to);
    }
    if (cmd === "assign") {
      if (editor.zs.includes(v)) {
        editor.zs = editor.zs.filter((x) => x !== v);
      } else editor.zs.push(v);
    }
    if (cmd === "zone") {
      selectCase(group(v).find((i) => filmMissing(i, v)) || group(v)[0], v);
      notice = "";
    }
    if (cmd === "pick") {
      selectCase(v);
      render();
      if (root.clientWidth < 671) root.querySelector("#cm-aside")?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (cmd === "gallery") {
      gallery = true;
      photoPage = 0;
    }
    if (cmd === "closegallery") {
      gallery = false;
      photoPage = 0;
    }
    if (cmd === "add")
      return apply(() => {
        switchArea(v, zone);
        selectCase(v);
      }, "已加入" + labels[zone]);
    if (cmd === "toggle")
      return apply(() => {
        switchArea(focus, v);
        if (v === "showreel" && !group(v).includes(focus)) slot = "shared";
        photoPage = 0;
        if (v === zone && group(v).includes(focus)) zpage = Math.floor(group(v).indexOf(focus) / 12);
      });
    if (cmd === "zpage") selectCase(group(zone)[Number(v) * 12]);
    if (cmd === "move") {
      const p = group(zone).indexOf(focus);
      return move("home", p, p + Number(v));
    }
    if (cmd === "scope") {
      slot = v;
      showPicker = true;
      photoPage = 0;
    }
    if (cmd === "use") {
      const pics = toggleImage(editor.id, editor.c, v, editor.req[v] || [], editor.selected);
      if (pics.length) editor.req[v] = pics;
      else delete editor.req[v];
    }
    if (cmd === "picker") {
      showPicker = !showPicker;
      photoPage = 0;
    }
    if (cmd === "picpage") photoPage = Number(v);
    if (cmd === "must")
      return apply(() => {
        const a = savedPick(focus, slot),
          m = activeItem(focus).photos[Number(v)];
        const c = cp(activeItem(focus));
        picksFor(focus, slot, toggleImage(focus, c, slot, a, m));
        changeItem(focus, c);
      });
    render();
  });
  for (const k of ["dragenter", "dragover", "dragleave", "drop"])
    on(root, k, (e) => {
      const dest = e.target.closest("#cm-drop");
      if (!e.dataTransfer?.types?.includes("Files")) return;
      e.preventDefault();
      if (!dest) return;
      dest.classList.toggle("over", k === "dragover" || k === "dragenter");
      if (k === "drop") void readImages(e.dataTransfer.files);
    });
  let blocked = false;
  function stopDrag() {
    const d = drag;
    drag = null;
    if (!d) return;
    if (root.hasPointerCapture(d.pid)) root.releasePointerCapture(d.pid);
    d.preview?.remove();
    d.el.classList.remove("ghost");
    root.classList.remove("dragging");
    root.querySelectorAll(".drop-target").forEach((t) => t.classList.remove("drop-target", "forward"));
    if (d.active) {
      blocked = true;
      setTimeout(() => {
        blocked = false;
      }, 0);
    }
  }
  function landing(e) {
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-sort]");
    return hit && hit.dataset.sort === drag.kind && root.contains(hit) ? hit : null;
  }
  on(root, "pointerdown", (e) => {
    const handle = e.target.closest(".media"),
      el = handle?.closest("[data-sort]");
    if (
      !el ||
      busy ||
      submitting ||
      submitted || storage.blocked ||
      e.button !== 0 ||
      !e.isPrimary ||
      (e.pointerType === "touch" && !e.target.closest(".grip"))
    )
      return;
    stopDrag();
    const b = handle.getBoundingClientRect();
    drag = {
      el,
      handle,
      kind: el.dataset.sort,
      from: +el.dataset.rank,
      pid: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      dx: e.clientX - b.left,
      dy: e.clientY - b.top,
      width: b.width,
      height: b.height,
      active: false,
    };
  });
  on(root, "pointermove", (e) => {
    if (!drag || drag.pid !== e.pointerId) return;
    if (!e.buttons) {
      stopDrag();
      return;
    }
    const d = drag;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      root.setPointerCapture(e.pointerId);
      d.active = true;
      const p = document.createElement("div");
      p.className = "flying";
      p.setAttribute("aria-hidden", "true");
      p.append(d.handle.firstElementChild.cloneNode(true));
      const badge = document.createElement("span");
      badge.className = "pin";
      p.append(badge);
      p.style.width = d.width + "px";
      p.style.height = d.height + "px";
      d.preview = p;
      d.badge = badge;
      root.append(p);
      d.el.classList.add("ghost");
      root.classList.add("dragging");
    }
    const b = root.getBoundingClientRect(),
      t = landing(e);
    d.preview.style.transform =
      "translate3d(" +
      (e.clientX - b.left - root.clientLeft - d.dx) +
      "px," +
      (e.clientY - b.top - root.clientTop - d.dy) +
      "px,0)";
    root.querySelectorAll(".drop-target").forEach((u) => u.classList.remove("drop-target", "forward"));
    const rank = t && d.kind !== "media" && globalRank(d.el.dataset.id) && globalRank(t.dataset.id);
    d.badge.textContent = rank ? "总序 " + globalRank(d.el.dataset.id) + " → " + rank
      : t ? "第 " + (+t.dataset.rank + 1) + " 位" : "松开取消";
    if (t && t !== d.el) {
      t.classList.add("drop-target");
      t.classList.toggle("forward", +t.dataset.rank > d.from);
      t.querySelector(".media").dataset.landing = "移至第 " + (+t.dataset.rank + 1) + " 位";
    }
    e.preventDefault();
  });
  on(root, "pointerup", (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag,
      t = d.active && landing(e);
    stopDrag();
    if (t && t !== d.el) move(d.kind, d.from, +t.dataset.rank);
  });
  on(root, "pointercancel", stopDrag);
  on(root, "lostpointercapture", stopDrag);
  on(root, "dragstart", (e) => e.preventDefault());
  on(window, "blur", stopDrag);
  on(window, "keydown", (e) => {
    if (e.key === "Escape") {
      if (drag) stopDrag();
      else if (modal) {
        modal = null;
        render();
      }
    }
  });
  on(root, "keydown", (e) => {
    if (e.key === "Enter" && e.target.id === "cm-rank") {
      e.preventDefault();
      root.querySelector('[data-cmd="reposition"]')?.click();
    }
  });

  if (platform.newCase) startEdit("");
  else if (platform.edit && canEdit(platform.edit)) startEdit(platform.edit);
  else render();
  if (storage.recovered && !storage.blocked && storage.cloud) journal.mark();
  const dirty = () => !!(journal.status().pending || submitting || busy);
  on(document, "visibilitychange", () => {
    if (document.hidden) void journal.flush().catch(() => {});
  });
  on(window, "beforeunload", (e) => {
    if (dirty()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  return {
    dirty,
    submitting: () => submitting,
    dispose() {
      journal.dispose();
      lifecycle.abort();
      stopDrag();
      for (const url of Object.values(urls)) URL.revokeObjectURL(url);
      root.replaceChildren();
    },
  };
}
