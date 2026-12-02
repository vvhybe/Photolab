import { describe, expect, it } from "vitest";
import { PHOTOS_URL, readList, typeFromUrl } from "./photos";

const photo = (over: Record<string, unknown> = {}) => ({
  slug: "all-legs",
  title: "all legs",
  alt: "A flamingo on one leg.",
  roll: "roll 05, the airshow",
  src: "https://vvhybe.com/art/photos/all-legs.jpg",
  thumb: "https://vvhybe.com/art/photos/all-legs-thumb.jpg",
  full: "https://vvhybe.com/art/photos/all-legs-full.jpg",
  width: 1200,
  height: 1600,
  page: "https://vvhybe.com/atelier/#moment-all-legs",
  ...over,
});

describe("the list of my photographs", () => {
  it("is fetched from vvhybe.com", () => {
    expect(PHOTOS_URL).toBe("https://vvhybe.com/art/photos.json");
  });

  it("reads each photograph it's given", () => {
    expect(readList({ title: "stolen moments", photos: [photo()] })).toEqual([
      {
        slug: "all-legs",
        title: "all legs",
        alt: "A flamingo on one leg.",
        roll: "roll 05, the airshow",
        src: "https://vvhybe.com/art/photos/all-legs.jpg",
        thumb: "https://vvhybe.com/art/photos/all-legs-thumb.jpg",
        width: 1200,
        height: 1600,
        page: "https://vvhybe.com/atelier/#moment-all-legs",
      },
    ]);
  });

  it("reads nothing from what isn't a list", () => {
    for (const bad of [null, undefined, "photos", 42, [], {}, { photos: "all" }, { photos: null }])
      expect(readList(bad), JSON.stringify(bad)).toEqual([]);
  });

  it("drops a photograph it can't use, and keeps the rest", () => {
    const list = readList({
      photos: [
        photo({ slug: "keep" }),
        photo({ slug: "no-title", title: 7 }),
        photo({ slug: "no-src", src: undefined }),
        photo({ slug: "zero", width: 0 }),
        photo({ slug: "nan", height: Number.NaN }),
        photo({ slug: "Bad Slug" }),
        "not a photo",
        null,
      ],
    });
    expect(list.map((p) => p.slug)).toEqual(["keep"]);
  });

  it("loads pictures from vvhybe.com only, over https", () => {
    const list = readList({
      photos: [
        photo({ slug: "elsewhere", src: "https://example.org/a.jpg" }),
        photo({ slug: "plain", src: "http://vvhybe.com/art/photos/a.jpg" }),
        photo({ slug: "script", thumb: "javascript:alert(1)" }),
        photo({ slug: "lookalike", src: "https://vvhybe.com.example.org/a.jpg" }),
        photo({ slug: "page", page: "https://example.org/" }),
        photo({ slug: "fine" }),
      ],
    });
    expect(list.map((p) => p.slug)).toEqual(["fine"]);
  });

  it("takes pictures only from vvhybe.com's photographs, and pages only from its atelier", () => {
    const list = readList({
      photos: [
        photo({ slug: "cdn", src: "https://vvhybe.com/cdn-cgi/image/width=1200/art/photos/all-legs.jpg" }),
        photo({ slug: "trace", thumb: "https://vvhybe.com/cdn-cgi/trace" }),
        photo({ slug: "sibling", src: "https://vvhybe.com/art/photos-old/all-legs.jpg" }),
        photo({ slug: "up", src: "https://vvhybe.com/art/photos/../secret.jpg" }),
        photo({ slug: "up-encoded", thumb: "https://vvhybe.com/art/photos/%2e%2e/secret.jpg" }),
        photo({ slug: "the-folder", src: "https://vvhybe.com/art/photos/" }),
        photo({ slug: "port", src: "https://vvhybe.com:8443/art/photos/all-legs.jpg" }),
        photo({ slug: "user", src: "https://someone@vvhybe.com/art/photos/all-legs.jpg" }),
        photo({ slug: "work", page: "https://vvhybe.com/work/" }),
        photo({ slug: "atelier-sibling", page: "https://vvhybe.com/atelier-old/#moment-all-legs" }),
        photo({ slug: "fine" }),
      ],
    });
    expect(list.map((p) => p.slug)).toEqual(["fine"]);
  });

  it("names a photograph by its title when it has no words of its own, and needs no roll", () => {
    const [p] = readList({ photos: [photo({ alt: undefined, roll: undefined })] });
    expect(p.alt).toBe("all legs");
    expect(p.roll).toBeUndefined();
  });

  it("keeps a slug once", () => {
    expect(readList({ photos: [photo(), photo({ title: "again" })] }).map((p) => p.title)).toEqual(["all legs"]);
  });
});

describe("a picture's type, from its address", () => {
  it("follows the extension", () => {
    expect(typeFromUrl("https://vvhybe.com/art/photos/a.jpg")).toBe("image/jpeg");
    expect(typeFromUrl("https://vvhybe.com/art/photos/a.JPEG")).toBe("image/jpeg");
    expect(typeFromUrl("https://vvhybe.com/art/photos/a.webp")).toBe("image/webp");
    expect(typeFromUrl("https://vvhybe.com/art/photos/a.png?v=2")).toBe("image/png");
    expect(typeFromUrl("https://vvhybe.com/art/photos/a")).toBe("image/png");
  });
});
