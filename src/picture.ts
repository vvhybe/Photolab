import { fit, saveName } from "./files";
import { applyFilters, type Settings } from "./filters";
import type { Photo } from "./photos";

/** The picture being edited: the decoded image, and a copy of its pixels at the size it's worked at. */
export type Picture = {
  /** where it came from: a photograph's address on vvhybe.com, or a local file's object URL */
  src: string;
  title: string;
  /** the name a save starts from, without its extension */
  name: string;
  /** the type a save is written in, when the browser can write it */
  type: string;
  image: HTMLImageElement;
  /** the original's pixels, never written to: every edit starts over from them */
  original: ImageData;
  /** one of my photographs, or (when absent) a picture of the visitor's own */
  photo?: Photo;
};

// What a slider redraws, every time it moves: held small enough to keep up. A save runs the filters over
// the whole picture, up to what a canvas holds on a phone.
const WORKING = { side: 1600, pixels: 1_600_000 };
const SAVING = { side: 8192, pixels: 16_000_000 };

/** The image drawn on a canvas of its own, at the size `cap` allows. */
function draw(image: HTMLImageElement, cap: { side: number; pixels: number }) {
  const { width, height } = fit(image.naturalWidth, image.naturalHeight, cap);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(image, 0, 0, width, height);
  return ctx;
}

const pixelsOf = (ctx: CanvasRenderingContext2D) => ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);

/**
 * Decodes a picture and copies its pixels. One of my photographs comes from vvhybe.com, which lets only
 * photolab.vvhybe.app read it: anywhere else the image won't load, or its pixels can't be read, and this
 * throws.
 */
export async function load(src: string, meta: Omit<Picture, "src" | "image" | "original">): Promise<Picture> {
  const image = new Image();
  if (meta.photo) image.crossOrigin = "anonymous";
  image.src = src;
  await image.decode();
  // an SVG with no size of its own decodes to nothing
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("no size");
  return { ...meta, src, image, original: pixelsOf(draw(image, WORKING)) };
}

/** The whole picture with the filters applied, as a file. */
export async function render(picture: Picture, settings: Settings): Promise<Blob> {
  const ctx = draw(picture.image, SAVING);
  const pixels = pixelsOf(ctx);
  applyFilters(pixels.data, pixels.data, settings);
  ctx.putImageData(pixels, 0, 0);
  return new Promise((resolve, reject) =>
    ctx.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no blob"))), picture.type, 0.92),
  );
}

/**
 * Hands the browser a file to save, and says what it's called. A browser that can't write the type asked
 * for writes a PNG, so the name follows what was written.
 */
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = saveName(name, blob.type);
  a.click();
  // once the browser has taken it
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return a.download;
}
