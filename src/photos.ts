/*
 * My photographs, which photolab opens on. They aren't in this repository: the app fetches their list from
 * vvhybe.com as it runs, and vvhybe.com lets only photolab.vvhybe.app read them (CORS), so their pixels can
 * be edited here and nowhere else. They stay all rights reserved.
 */

/** the list, written by vvhybe.com from its atelier: a new roll shows up here with no change to the app */
export const PHOTOS_URL = "https://vvhybe.com/art/photos.json";

/** where the pictures in the list must come from, and the pages they hang on */
const PICTURES = "/art/photos/";
const PAGES = "/atelier/";

export type Photo = {
  slug: string;
  title: string;
  /** what's in it, for a screen reader */
  alt: string;
  /** the roll it's from, "roll 05, the airshow" */
  roll?: string;
  /** the picture to edit (its field size, up to 1200 px wide) */
  src: string;
  /** a small one, to pick it by */
  thumb: string;
  width: number;
  height: number;
  /** where it hangs on vvhybe.com */
  page: string;
};

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
const size = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined);
/**
 * An https address on vvhybe.com in `folder` (a file in it, when `file`), and nothing else: no other host,
 * port or user, and no way out of the folder (the path is read as the browser will resolve it, dot segments
 * and all).
 */
const under =
  (folder: string, { file }: { file: boolean }) =>
  (v: unknown) => {
    if (typeof v !== "string") return undefined;
    try {
      const url = new URL(v);
      const ok =
        url.origin === "https://vvhybe.com" &&
        !url.username &&
        !url.password &&
        url.pathname.startsWith(folder) &&
        (!file || url.pathname.length > folder.length);
      return ok ? url.href : undefined;
    } catch {
      return undefined;
    }
  };
const picture = under(PICTURES, { file: true });
// a page is the atelier itself, at the photograph's own anchor
const page = under(PAGES, { file: false });

function readPhoto(v: unknown): Photo | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const slug = typeof o.slug === "string" && /^[a-z0-9-]+$/.test(o.slug) ? o.slug : undefined;
  const title = text(o.title);
  // (its `full`, the larger one, is never read: photolab works on `src`)
  const src = picture(o.src);
  const thumb = picture(o.thumb);
  const at = page(o.page);
  const width = size(o.width);
  const height = size(o.height);
  if (!slug || !title || !src || !thumb || !at || !width || !height) return undefined;
  return { slug, title, alt: text(o.alt) ?? title, roll: text(o.roll), src, thumb, width, height, page: at };
}

/** The photographs in vvhybe.com's list that photolab can open; anything else in it is left out. */
export function readList(data: unknown): Photo[] {
  if (!data || typeof data !== "object" || !Array.isArray((data as { photos?: unknown }).photos)) return [];
  const seen = new Set<string>();
  const photos: Photo[] = [];
  for (const entry of (data as { photos: unknown[] }).photos) {
    const p = readPhoto(entry);
    if (!p || seen.has(p.slug)) continue;
    seen.add(p.slug);
    photos.push(p);
  }
  return photos;
}

/** A picture's type, from its address's extension: what a save of it is written in. */
export function typeFromUrl(url: string) {
  const ext = url
    .replace(/[?#].*$/, "")
    .match(/\.([a-z0-9]+)$/i)?.[1]
    ?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  return "image/png";
}
