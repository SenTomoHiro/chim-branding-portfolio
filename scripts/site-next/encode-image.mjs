import sharp from "sharp";

// Input can be a public file or the bytes of a published portfolio image.
export function imagePipeline(input, width) {
  return sharp(input).autoOrient().resize({ width, withoutEnlargement: true });
}
