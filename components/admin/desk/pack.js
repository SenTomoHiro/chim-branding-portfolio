const encoder = new TextEncoder();
const reserved = /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)/i;
function snapshot(files) {
  const entries = Object.entries(files);
  for (const [id, value] of entries) {
    if (!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,199}$/.test(id) || id.endsWith(".") || reserved.test(id))
      throw new Error("图片编号无效，请重新选择图片。");
    if (!(value instanceof File)) throw new Error("未找到原图文件 " + id);
  }
  return Object.fromEntries(entries);
}
// ZIP32, store mode. Stream checksums and retain file blobs without re-encoding.
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let n = 0; n < 8; n++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
async function crc32(file) {
  const reader = file.stream().getReader();
  let crc = 0xffffffff;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (let i = 0; i < value.length; i++) crc = crcTable[(crc ^ value[i]) & 255] ^ (crc >>> 8);
    }
  } finally {
    reader.releaseLock();
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function safeName(name) {
  let base = name
    .normalize("NFC")
    .replace(/[\\/\x00-\x1f\x7f<>:"|?*\u202a-\u202e\u2066-\u2069]/g, "_")
    .trim()
    .replace(/^\.+|[. ]+$/g, "");
  if (!base) return "image";
  if (reserved.test(base)) base = "_" + base;
  const ext = base.match(/\.[a-z0-9]{1,12}$/i)?.[0] || "";
  let short = "";
  for (const c of base.slice(0, base.length - ext.length)) {
    if (encoder.encode(short + c + ext).length > 230) break;
    short += c;
  }
  return short.trimEnd().replace(/[. ]+$/g, "") + ext;
}
function header(bytes) {
  const data = new Uint8Array(bytes);
  const view = new DataView(data.buffer);
  return { data, u16: (i, n) => view.setUint16(i, n, true), u32: (i, n) => view.setUint32(i, n, true) };
}
async function zip(entries) {
  const records = [],
    directory = [],
    now = new Date();
  const total = entries.reduce((sum, [name, blob]) => sum + blob.size + 76 + 2 * encoder.encode(name).length, 22);
  if (entries.length >= 65535 || total >= 0xffffffff) throw new Error("图片包超过 ZIP32 上限，请分批导出。");
  let offset = 0,
    directorySize = 0;
  for (const [path, file] of entries) {
    const bytes = encoder.encode(path);
    const date = new Date(file.lastModified || now.getTime());
    const year = Math.max(1980, Math.min(2107, date.getFullYear()));
    const h = header(30),
      c = header(46);
    h.u32(0, 0x04034b50);
    h.u16(4, 20);
    h.u16(6, 0x0800);
    h.u16(10, (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1));
    h.u16(12, ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate());
    h.u32(14, await crc32(file));
    h.u32(18, file.size);
    h.u32(22, file.size);
    h.u16(26, bytes.length);
    c.u32(0, 0x02014b50);
    c.u16(4, 20);
    c.data.set(h.data.subarray(4), 6);
    c.u32(42, offset);
    records.push(h.data, bytes, file);
    directory.push(c.data, bytes);
    offset += 30 + bytes.length + file.size;
    directorySize += 46 + bytes.length;
  }
  const end = header(22);
  end.u32(0, 0x06054b50);
  end.u16(8, entries.length);
  end.u16(10, entries.length);
  end.u32(12, directorySize);
  end.u32(16, offset);
  return new Blob(records.concat(directory, end.data), { type: "application/zip" });
}
export async function pack(text, manifest, files) {
  const items = Object.entries(snapshot(files));
  const paths = new Set();
  const mapping = Object.create(null);
  const images = items.map(([id, file]) => {
    const path = "uploads/" + id + "/" + safeName(file.name);
    if (paths.has(path.toLowerCase())) throw new Error("图片路径重复，请重新选择。");
    paths.add(path.toLowerCase());
    mapping[id] = { path, name: file.name, type: file.type, size: file.size, lastModified: file.lastModified };
    return [path, file];
  });
  return zip([
    ["Agent清单.md", new Blob([String(text)])],
    ["manifest.json", new Blob([JSON.stringify(manifest, null, 2)])],
    ["uploads.json", new Blob([JSON.stringify(mapping, null, 2)])],
    ...images,
  ]);
}
