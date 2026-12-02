/** The types the 2022 app opened. */
export const TYPES = [
  "image/bmp",
  "image/gif",
  "image/jpeg",
  "image/pjpeg",
  "image/png",
  "image/svg+xml",
  "image/webp",
  "image/x-icon",
];

/** what a save is written in: these three, or a PNG */
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" };

/** A file's name without its folder or extension: "photos/209-on-hold.jpg" is "209-on-hold". */
export const stem = (file: string) => file.replace(/^.*\//, "").replace(/\.[^.]*$/, "") || "picture";

/** A save's name, as 2022 named them, "<name>-PL", with the extension of the type it was written in. */
export const saveName = (name: string, type: string) => `${name}-PL.${EXT[type] ?? "png"}`;

/**
 * The size a picture is worked at: its own, or smaller to hold `side` on its long side and `pixels` in
 * all, its shape kept. A slider redraws the whole of it, so it has to stay quick.
 */
export function fit(width: number, height: number, cap: { side: number; pixels: number }) {
  const scale = Math.min(1, cap.side / Math.max(width, height), Math.sqrt(cap.pixels / (width * height)));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
