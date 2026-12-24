import { motionLocked, motionWanted } from "./motion.js";

// Only selection and filters belong to this view. All edits pass through
// the desk's existing case, area, history and publication paths.
export function createBatch({
  root, rows, item, areas, group, validZone, pending, toggle, changeItem, apply, render,
  labels, zones, roles, lab, title, btn, esc, off, press, thumb,
}) {
  let query = "", category = "", filter = "", anchor = "", mode = "add", feedback = "";
  let visible = [], chosen = new Set(), targets = new Set();
  const captions = { ...labels, showreel: "首屏", all: "全部片", drinks: "茶饮片", food: "餐饮片", ip: "IP 片", photography: "摄影片", other: "其他片" };
  const lock = '<svg width="13" height="15" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="8" width="12" height="9" rx="2"/><path d="M4.5 8V5a3.5 3.5 0 0 1 7 0v3M8 11v3"/></svg>';
  const option = (value, label, selected) =>
    '<option value="' + value + '"' + (selected === value ? " selected" : "") + ">" + label + "</option>";
  const select = (id, label, options, value) =>
    '<select aria-label="' + label + '" id="batch-' + id + '">' +
    Object.entries(options).map(([key, text]) => option(key, text, value)).join("") + "</select>";
  const modes = { add: "加入位置", remove: "移出位置", on: "开启动效", off: "关闭动效" };
  const keys = () => ["on", "off"].includes(mode) ? roles : zones;
  const caption = (k) => roles.includes(k) ? lab(k) : captions[k];
  const isMotion = (k) => roles.includes(k);
  const editable = (i, k, enable) => {
    const c = item(i);
    if (isMotion(k)) return !motionLocked(areas(i)) && (!enable || !!c[k]);
    return !enable || (validZone(c, k) && c.photos.length >= 2 && !!c.cover && !!c.hero);
  };
  function plan(ids, fields, enable) {
    const skipped = [];
    const edits = [];
    for (const i of ids) {
      for (const k of fields) {
        if (!editable(i, k, enable)) { skipped.push([i, k]); continue; }
        const current = isMotion(k) ? item(i).dyn[k] : group(k).includes(i);
        if (current !== enable) edits.push([i, k]);
      }
    }
    return { edits, skipped };
  }
  function commit(ids, fields, enable, bulk) {
    const { edits, skipped } = plan(ids, fields, enable);
    if (!edits.length) return;
    const count = new Set(edits.map(([i]) => i)).size;
    const msg = "已更新 " + count + " 案" + (skipped.length ? " · 已跳过 " + skipped.length + " 个不可改选项" : "");
    if (bulk) { chosen.clear(); targets.clear(); anchor = ""; }
    feedback = msg;
    apply(() => {
      for (const [i, k] of edits) {
        if (!isMotion(k)) toggle(i, k);
        else {
          const c = item(i);
          changeItem(i, { ...c, dyn: { ...c.dyn, [k]: enable } });
        }
      }
    }, msg);
  }
  function toolbar() {
    if (!chosen.size) return "";
    const { edits, skipped } = plan(chosen, targets, mode === "add" || mode === "on");
    const n = new Set(edits.map(([i]) => i)).size;
    const hidden = [...chosen].filter(i => !visible.includes(i)).length;
    return '<section class="batch-actions row" aria-label="批量修改"><b>已选 ' + chosen.size + ' 案</b>' +
      (hidden ? '<span class="mini">含筛选外 ' + hidden + ' 案</span>' : "") +
      select("mode", "批量操作", modes, mode) +
      '<div class="row batch-choices">' + keys().map(k => btn("target:" + k,
        (targets.has(k) ? "✓ " : "") + caption(k), "batch-chip", press(targets.has(k)))).join("") + '</div>' +
      (skipped.length ? '<details class="batch-skips"><summary>跳过 ' + skipped.length + ' 个选项</summary><div>' +
        skipped.map(([i, k]) => esc(title(item(i))) + " · " + caption(k) +
          (isMotion(k) ? "（已锁定）" : "（分类或图片不符）")).join("<br>") + "</div></details>" : "") +
      btn("apply-batch", "应用到 " + n + " 案", "deep right", off(!n)) + btn("clear-batch", "取消", "flat") + '</section>';
  }
  function row(i, issues, rank) {
    const c = item(i), selected = chosen.has(i), zs = areas(i), locked = motionLocked(zs);
    const name = esc(title(c)), missing = roles.filter(r => pending(i, c, r));
    const meta = ["总序 " + rank, i, ...(c.t === "photography" ? ["摄影"] : c.c.map(k => labels[k]))].join(" · ");
    const note = [missing.length ? missing.map(lab).join("、") + "待制" : "", issues.size ? "影片差异" : ""]
      .filter(Boolean).join(" · ") || (locked ? "已锁定" : "自主设置");
    const cell = (k) => {
      const motion = isMotion(k), pos = motion ? 0 : group(k).indexOf(i) + 1;
      const on = motion ? motionWanted(c, zs, k) : !!pos;
      const disabled = !editable(i, k, !on);
      const label = motion ? "动态" + lab(k) : k === "showreel" ? labels[k] : k === "featured" ? labels[k] : labels[k] + "分类片";
      const warning = motion ? missing.includes(k) : issues.has(k) && on;
      const value = motion ? locked ? lock : on ? "✓" : "＋" : pos || "＋";
      const hint = motion && locked ? "首页已锁定" : warning ? motion ? "待制作" : "成片有差异" :
        on ? motion ? "已开启" : "第 " + pos + " 位" : "未选";
      if (disabled && !on) return '<span class="batch-na" aria-hidden="true">—</span>';
      return btn("cell:" + i + ":" + k, '<span class="batch-caption">' + caption(k) + '</span>' + value,
        "batch-cell" + (warning ? " attention" : ""), press(on) + off(disabled) +
        ' aria-label="' + name + " · " + label + '" title="' + label + " · " + hint + '"');
    };
    return '<div class="batch-row' + (selected ? " is-picked" : "") + '" data-batch-id="' + i + '">' +
      btn("choose:" + i, selected ? "✓" : "", "batch-check", press(selected) + ' aria-label="选择 ' + name + '"') +
      btn("open:" + i, thumb(i, c) + '<span><b>' + name + '</b><small>' + esc(meta) + '</small></span>',
        "batch-brand", 'aria-label="编辑 ' + name + '"') +
      '<div class="batch-zones">' + zones.map(cell).join("") + "</div>" +
      '<div class="batch-roles">' + roles.map(cell).join("") + '</div>' +
      '<span class="batch-note' + (missing.length || issues.size ? " warn" : "") + '">' +
      note +
      "</span></div>";
  }
  function draw(tasks) {
    const list = rows();
    chosen = new Set([...chosen].filter(i => list.includes(i)));
    const issues = new Map(list.map(i => [i, new Set()]));
    for (const task of tasks) if (task.kind === "film") issues.get(task.i)?.add(task.key);
    const q = query.toLowerCase().trim();
    visible = list.filter(i => {
      const c = item(i), zs = areas(i);
      if (q && ![i, title(c), c.h].join(" ").toLowerCase().includes(q)) return false;
      if (category && !validZone(c, category)) return false;
      if (!filter) return true;
      if (filter === "selected") return !!zs.length;
      if (filter === "free") return !zs.length;
      if (filter === "motion") return roles.some(r => pending(i, c, r));
      if (filter === "film") return !!issues.get(i).size;
      return zs.includes(filter);
    });
    const all = visible.length > 0 && visible.every(i => chosen.has(i));
    const options = { "": "全部状态", selected: "已入选", free: "未入选", motion: "动效待制", film: "影片差异" };
    for (const k of zones) options[k] = captions[k] + " · " + group(k).length;
    const header = (k) => '<span>' + caption(k) + (isMotion(k) ? "" : '<small>' + group(k).length + '</small>') + '</span>';
    return '<div class="batch"><div class="batch-intro row between"><div><h1>批量编排</h1>' +
      '<p class="mini">点格子或批量勾选，自动按作品总序入选。点品牌可选图。首页锁定封面和 Hero 动效。</p></div>' +
      btn("cases", "调整作品总序 ↗", "line") + '</div>' +
      '<div class="row batch-tools"><input id="batch-search" type="search" aria-label="搜索编排案例" placeholder="搜索品牌、项目或编号" value="' + esc(query) + '">' +
      select("category", "作品分类", { "": "全部分类", drinks: "茶饮", food: "餐饮", ip: "IP", photography: "摄影", other: "其他" }, category) +
      select("filter", "入选状态", options, filter) + btn("choose-all", all ? "取消全选" : "全选 " + visible.length + " 案", "", off(!visible.length)) +
      '<span class="mini batch-feedback" role="status">' + esc(feedback) + '</span>' +
      '<span class="batch-legend mini right">数字为组内顺序　' + lock + ' 首页锁定　<i></i> 待处理</span></div>' +
      toolbar() +
      '<div class="batch-scroll"><div class="batch-row batch-head"><span></span><b>案例 · ' + visible.length + '</b>' +
      '<div class="batch-zones">' + zones.map(header).join("") + '</div><div class="batch-roles">' +
      roles.map(header).join("") + '</div><span>状态</span></div>' +
      (visible.map(i => row(i, issues.get(i), list.indexOf(i) + 1)).join("") || '<p class="empty">没有符合条件的案例</p>') +
      '</div></div>';
  }
  function command(cmd, v, w, shift) {
    feedback = "";
    if (cmd === "choose") {
      const start = visible.indexOf(anchor), end = visible.indexOf(v);
      const range = shift && start >= 0 ? visible.slice(Math.min(start, end), Math.max(start, end) + 1) : [v];
      const remove = chosen.has(v);
      for (const i of range) remove ? chosen.delete(i) : chosen.add(i);
      anchor = v;
    } else if (cmd === "choose-all") {
      const all = visible.every(i => chosen.has(i));
      for (const i of visible) all ? chosen.delete(i) : chosen.add(i);
      anchor = "";
    } else if (cmd === "clear-batch") chosen.clear();
    else if (cmd === "target") targets.has(v) ? targets.delete(v) : targets.add(v);
    else if (cmd === "apply-batch") {
      commit(chosen, targets, mode === "add" || mode === "on", true);
      return true;
    } else if (cmd === "cell") {
      commit([v], [w], isMotion(w) ? !item(v).dyn[w] : !group(w).includes(v), false);
      return true;
    } else return false;
    if (!chosen.size) targets.clear();
    render();
    return true;
  }
  function update(id, value) {
    if (id === "batch-search") query = value;
    else if (id === "batch-filter") filter = value;
    else if (id === "batch-category") category = value;
    else if (id === "batch-mode") { mode = value; targets.clear(); }
    else return false;
    feedback = "";
    if (id !== "batch-mode") anchor = "";
    render();
    if (id !== "batch-mode") rootScroll();
    return true;
  }
  function rootScroll() {
    const panel = root.querySelector(".batch-scroll");
    if (panel) panel.scrollTop = 0;
  }
  return { draw, command, update, reset: () => { feedback = ""; anchor = ""; chosen.clear(); targets.clear(); } };
}
