import jsQR from "jsqr";

type Point = { x: number; y: number };
export type QRModules = {
  count: number;
  side: number;
  modules: (Point & { finder: boolean })[];
};

// Read the supplied photograph. Re-encoding its payload could change its mask and module positions.
self.onmessage = ({ data: bitmap }: MessageEvent<ImageBitmap>) => {
  try {
    const size = 512;
    const surface = new OffscreenCanvas(size, size);
    const ctx = surface.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    const scale = size / Math.max(bitmap.width, bitmap.height);
    const w = bitmap.width * scale, h = bitmap.height * scale;
    ctx.fillStyle = "#f4f3ef";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
    const pixels = ctx.getImageData(0, 0, size, size).data;
    const code = jsQR(pixels, size, size, { inversionAttempts: "dontInvert" });
    if (!code) throw new Error("Unreadable grid");
    const n = code.version * 4 + 17;
    const { topLeftCorner: tl, topRightCorner: tr, bottomLeftCorner: bl, bottomRightCorner: br } = code.location;
    const modules: QRModules["modules"] = [];
    const side = Math.hypot(tr.x - tl.x, tr.y - tl.y) / n / size;
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const u = (col + .5) / n, v = (row + .5) / n;
        const x = (tl.x * (1-u) + tr.x * u) * (1-v) + (bl.x * (1-u) + br.x * u) * v;
        const y = (tl.y * (1-u) + tr.y * u) * (1-v) + (bl.y * (1-u) + br.y * u) * v;
        const offset = 4 * (Math.floor(y) * size + Math.floor(x));
        const light = pixels[offset] * .299 + pixels[offset+1] * .587 + pixels[offset+2] * .114;
        if (light < 128) modules.push({ x: x / size, y: y / size,
          finder: (row < 7 && (col < 7 || col >= n-7)) || (col < 7 && row >= n-7) });
      }
    }
    const count = modules.length;
    const sampled = count > 900
      ? Array.from({ length: 800 }, (_, index) => modules[Math.floor(index * count / 800)])
      : modules;
    self.postMessage({ modules: sampled, count, side } satisfies QRModules);
  } catch {
    self.postMessage(null);
  } finally {
    bitmap.close();
  }
};
