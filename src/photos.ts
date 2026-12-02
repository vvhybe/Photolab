/*
 * My photographs, which photolab opens on. They aren't in this repository: the app fetches their list from
 * vvhybe.com as it runs, and vvhybe.com lets only photolab.vvhybe.app read them (CORS), so their pixels can
 * be edited here and nowhere else. They stay all rights reserved.
 */

/** the list, written by vvhybe.com from its atelier: a new roll shows up here with no change to the app */
export const PHOTOS_URL = "https://vvhybe.com/art/photos.json";

/** where every picture in the list must come from */
const HOME = "https://vvhybe.com/";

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
/** an https address on vvhybe.com, and nothing else */
const home = (v: unknown) => {
  if (typeof v !== "string") return undefined;
  try {
    const url = new URL(v);
    return url.protocol === "https:" && url.host === "vvhybe.com" && v.startsWith(HOME) ? v : undefined;
  } catch {
    return undefined;
  }
};

function readPhoto(v: unknown): Photo | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const slug = typeof o.slug === "string" && /^[a-z0-9-]+$/.test(o.slug) ? o.slug : undefined;
  const title = text(o.title);
  const src = home(o.src);
  const thumb = home(o.thumb);
  const page = home(o.page);
  const width = size(o.width);
  const height = size(o.height);
  if (!slug || !title || !src || !thumb || !page || !width || !height) return undefined;
  return { slug, title, alt: text(o.alt) ?? title, roll: text(o.roll), src, thumb, width, height, page };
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
