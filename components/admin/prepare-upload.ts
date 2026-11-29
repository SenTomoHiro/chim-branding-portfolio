const size = (bytes: number) => bytes >= 1000000 ? (bytes / 1000000).toFixed(2) + " MB" : (bytes / 1000).toFixed(1) + " KB";

export async function readVideoDimensions(file: File) {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  try {
    const signal = AbortSignal.timeout(15000);
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error("无法读取视频宽高，请检查文件格式"));
      video.addEventListener("loadedmetadata", () => resolve(), { once: true, signal });
      video.addEventListener("error", fail, { once: true, signal });
      signal.addEventListener("abort", fail, { once: true });
      video.preload = "metadata";
      video.src = url;
    });
    return { width: video.videoWidth, height: video.videoHeight };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function prepareUpload(original: File) {
  const canvas = document.createElement("canvas");
  const image = new Image();
  const url = URL.createObjectURL(original);
  try {
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const dimensions = width + "×" + height;
    if (Math.max(width, height) <= 3200 && original.size <= 1_500_000 && /^(image\/webp|image\/avif)$/i.test(original.type)) {
      return { file: original, width, height,
        note: size(original.size) + " → " + size(original.size) + "，" + dimensions + " → " + dimensions + "（符合条件，原样上传）" };
    }
    const scale = Math.min(1, 3200 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.92));
    if (!blob || blob.type !== "image/webp") throw new Error();
    const smaller = blob.size < original.size;
    const file = smaller ? new File([blob], original.name.replace(/\.[^.]*$/, "") + ".webp", { type: blob.type }) : original;
    const finalWidth = smaller ? canvas.width : width;
    const finalHeight = smaller ? canvas.height : height;
    return { file, width: finalWidth, height: finalHeight,
      note: size(original.size) + " → " + size(file.size) + "，" + width + "×" + height + " → " + finalWidth + "×" + finalHeight + (smaller ? "" : "（原文件较小）") };
  } catch {
    return { file: original, width: image.naturalWidth || undefined, height: image.naturalHeight || undefined,
      note: "浏览器无法压缩，已回退为原图（" + size(original.size) + "）" };
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
