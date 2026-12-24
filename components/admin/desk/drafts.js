import { commitDrafts, openDrafts, draftRevision } from "../portfolio-drafts";

// Only unconfirmed work is journaled in the browser. Never persist authentication.
// One key per editing session keeps simultaneous tabs from erasing each other's backups.
async function journal(login) {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open("chim-case-recovery", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("pending", { keyPath: "key" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = open.onblocked = () => reject(new Error("本机存储不可用"));
  });
  const prefix = location.pathname.split("/admin")[0] + "/" + login + "/";
  const transaction = (mode, run) => new Promise((resolve, reject) => {
    const tx = db.transaction("pending", mode);
    const req = run(tx.objectStore("pending"));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(new Error("本机备份失败，请检查浏览器存储空间。"));
  });
  const rows = await transaction("readonly", store => store.getAll(IDBKeyRange.bound(prefix, prefix + "\uffff")));
  const pending = rows.sort((a, b) => b.draft.savedAt.localeCompare(a.draft.savedAt));
  const key = prefix + crypto.randomUUID();
  return {
    pending,
    async put(item, previous) {
      await transaction("readwrite", store => {
        if (previous) store.delete(previous);
        return store.put({ ...item, key });
      });
    },
    remove: previous => transaction("readwrite", store => {
      if (previous) store.delete(previous);
      return store.delete(key);
    }),
    close: () => db.close(),
  };
}

export async function openStorage(auth, login) {
  const [cache, remote] = await Promise.all([
    journal(login).catch(() => null),
    openDrafts(auth).catch(error => ({ error: error.message })),
  ]);
  const warning = remote.error ? "云端草稿未连接。" + remote.error +
    " 同一 Token 需勾选 chim-portfolio-drafts 和 chim-branding-portfolio，授权 Contents 读写。" : "";
  let head = remote.head;
  const pending = cache?.pending.find(row => row.draft.id !== remote.draft?.id);
  const divergent = pending && head && pending.head !== head &&
    !(pending.parent && pending.parent === remote.draft?.id);
  const newEntries = Object.keys(pending?.draft.drafts || {});
  // New, independent cases created while offline can join an existing workspace.
  // Never replace a remote edit or a pending arrangement during recovery.
  const append = divergent && remote.draft && !pending.head && !pending.draft.work && !pending.draft.priorWork &&
    newEntries.length && newEntries.every(id => !Object.hasOwn(remote.draft.drafts, id) && !remote.draft.work?.changes[id]);
  const conflict = divergent && !append && (pending.head || remote.draft?.work || remote.draft?.priorWork ||
    Object.keys(remote.draft?.drafts || {}).length);
  const recover = pending && (!conflict || window.confirm("本机有尚未同步的修改，云端也有更新。确定打开本机副本核对并导出，取消读取云端。两份资料都将保留。"));
  const source = recover ? pending : remote;
  if (append) {
    source.draft = { ...remote.draft, savedAt: pending.draft.savedAt,
      drafts: { ...remote.draft.drafts, ...pending.draft.drafts },
      uploads: { ...remote.draft.uploads, ...pending.draft.uploads } };
    source.files = { ...remote.files, ...pending.files };
  }
  let previous = recover ? pending.key : null;
  const blocked = !!(recover && conflict);
  if (cache) for (const row of cache.pending) {
    if (row.draft.id === remote.draft?.id) void cache.remove(row.key).catch(() => {});
  }
  return {
    draft: source.draft, files: source.files || {}, recovered: !!recover,
    warning: blocked ? "云端另有修改。本机副本仅供核对，请导出交接包，重新登录时选择云端版本。" : warning,
    cloud: !!head, blocked,
    async check() {
      if (blocked || (head && await draftRevision(auth) !== head)) throw new Error("云端草稿已有更新，未覆盖。请先备份修改，再读取最新版本。");
    },
    async backup(item) {
      if (!cache) throw new Error("本机存储不可用，请等云端确认后再关闭。");
      await cache.put({ ...item, head: head || pending?.head }, previous);
      previous = null;
    },
    async write(item) {
      if (blocked) throw new Error("云端已变化，请先核对本机副本。");
      head = await commitDrafts(auth, head, item.draft, item.files);
    },
    clear: () => cache?.remove(previous),
    close: () => cache?.close(),
  };
}

// Serialize cloud commits and acknowledge only the snapshot which actually landed.
// Keep the browser journal current even during a long original-image upload.
export function autosave(storage, collect, notify) {
  let latest, writing, timer, stopped = false, backup = Promise.resolve();
  let confirmed = storage.draft?.savedAt || "";
  let problem = "", local = !!storage.recovered;
  let firstChange = 0;
  const status = () => ({ confirmed, problem, local, pending: !!latest, saving: !!writing && writing === latest });
  function update() {
    if (!stopped) notify(status());
  }
  function schedule() {
    clearTimeout(timer);
    firstChange ||= Date.now();
    timer = setTimeout(() => void flush().catch(() => {}), Math.max(0, Math.min(2200, 14000 - (Date.now() - firstChange))));
  }
  function mark() {
    if (stopped) return;
    const item = collect();
    item.parent = writing?.draft.id;
    item.draft.id = crypto.randomUUID();
    item.draft.savedAt = new Date().toISOString();
    latest = item;
    problem = "";
    local = false;
    backup = backup.then(async () => {
      if (latest !== item) return;
      try {
        await storage.backup(item);
        if (latest === item) local = true;
      } catch (e) {
        if (latest === item) problem = e.message;
      }
      update();
    });
    schedule();
    update();
  }
  let active;
  async function flush() {
    clearTimeout(timer);
    firstChange = 0;
    if (active) await active;
    if (stopped || !latest) return;
    if (active) return flush();
    const item = latest;
    writing = item;
    update();
    active = (async () => {
      await backup;
      if (!storage.cloud) {
        if (latest === item && !local) throw new Error(problem || "本机备份失败。");
      } else {
        await storage.write(item);
        if (latest === item) {
          // Queue the removal before any newer local write.
          backup = backup.then(() => storage.clear()).catch(() => {});
          await backup;
          if (latest === item) local = false;
        } else if (latest) {
          const current = latest;
          backup = backup.then(() => storage.backup(current)).catch(() => {});
        }
      }
      confirmed = item.draft.savedAt;
      if (latest === item) {
        latest = null;
        problem = "";
      }
    })().catch(e => {
      problem = e.message;
      throw e;
    }).finally(() => {
      writing = active = null;
      update();
    });
    return active;
  }
  return { mark, flush, status, dispose() {
    stopped = true;
    clearTimeout(timer);
    Promise.resolve(active).catch(() => {}).then(() => backup).finally(storage.close);
  } };
}
