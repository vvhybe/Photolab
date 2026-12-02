import { describe, expect, it } from "vitest";
import { FILTERS, NEUTRAL, applyFilters, isNeutral, type Settings } from "./filters";

/** One pixel, red 200, green 100, blue 50, alpha 77, through the filters set as given. */
function run(change: Partial<Settings>, px: [number, number, number, number] = [200, 100, 50, 77]) {
  const src = new Uint8ClampedArray(px);
  const dst = new Uint8ClampedArray(4);
  applyFilters(src, dst, { ...NEUTRAL, ...change });
  return Array.from(dst);
}

describe("the filters", () => {
  it("leave the picture as it is when every slider is at rest", () => {
    expect(run({})).toEqual([200, 100, 50, 77]);
    expect(isNeutral(NEUTRAL)).toBe(true);
    expect(isNeutral({ ...NEUTRAL, sepia: 1 })).toBe(false);
  });

  it("grey by luma, the BT.709 weights: 0.2126 red, 0.7152 green, 0.0722 blue", () => {
    // 200 × 0.2126 + 100 × 0.7152 + 50 × 0.0722 = 117.65
    expect(run({ grayscale: 100 })).toEqual([117, 117, 117, 77]);
  });

  it("leave every grey as it is where they only take colour away or add it", () => {
    // a grey has no colour to take away or to add: grayscale and saturation must leave all 256 alone
    const greys = new Uint8ClampedArray(256 * 4);
    for (let g = 0; g < 256; g++) greys.set([g, g, g, 255], g * 4);
    for (const change of [
      { grayscale: 100 },
      { grayscale: 37 },
      { saturation: 0 },
      { saturation: 75 },
      { saturation: 100 },
    ]) {
      const out = new Uint8ClampedArray(greys.length);
      applyFilters(greys, out, { ...NEUTRAL, ...change });
      expect([...out], JSON.stringify(change)).toEqual([...greys]);
    }
  });

  it("invert: every channel from 255", () => {
    expect(run({ invert: 100 })).toEqual([55, 155, 205, 77]);
  });

  it("swap, my own: red takes green, green takes blue, blue takes red", () => {
    expect(run({ swap: 100 })).toEqual([100, 50, 200, 77]);
  });

  it("reflect, my own: invert, rotated the way swap is", () => {
    expect(run({ reflect: 100 })).toEqual([155, 205, 55, 77]);
  });

  it("mix their effect in: halfway is halfway", () => {
    expect(run({ swap: 50 })).toEqual([150, 75, 125, 77]);
  });

  it("brightness: 50 as it is, 0 black, 100 twice as bright, clamped to a byte", () => {
    expect(run({ brightness: 0 })).toEqual([0, 0, 0, 77]);
    expect(run({ brightness: 100 })).toEqual([255, 200, 100, 77]);
  });

  it("contrast: 0 flat grey, 100 twice as far from mid-grey", () => {
    expect(run({ contrast: 0 })).toEqual([128, 128, 128, 77]);
    expect(run({ contrast: 100 })).toEqual([255, 72, 0, 77]);
  });

  it("saturation: 0 is grey by the saturation matrix's weights", () => {
    // 200 × 0.3086 + 100 × 0.6094 + 50 × 0.082 = 126.76
    expect(run({ saturation: 0 })).toEqual([126, 126, 126, 77]);
  });

  it("sepia: the classic matrix", () => {
    expect(run({ sepia: 100 })).toEqual([164, 146, 114, 77]);
  });

  it("the channels raise their colour by up to 255", () => {
    expect(run({ red: 100 })).toEqual([255, 100, 50, 77]);
    expect(run({ green: 20 })).toEqual([200, 151, 50, 77]);
    expect(run({ blue: 100 })).toEqual([200, 100, 255, 77]);
  });

  it("run in the 2022 order, the channels last", () => {
    // inverted first (red 55), then raised to the top: red ends at 255, not at 0
    expect(run({ invert: 100, red: 100 })).toEqual([255, 155, 205, 77]);
    expect(FILTERS.map((f) => f.id)).toEqual([
      "brightness",
      "contrast",
      "saturation",
      "grayscale",
      "sepia",
      "invert",
      "swap",
      "reflect",
      "red",
      "green",
      "blue",
    ]);
  });

  it("never edit the original: it's read, and the edit written elsewhere", () => {
    const src = new Uint8ClampedArray([200, 100, 50, 255, 10, 20, 30, 128]);
    const before = Array.from(src);
    const dst = new Uint8ClampedArray(src.length);
    applyFilters(src, dst, { ...NEUTRAL, invert: 100, swap: 40 });
    expect(Array.from(src)).toEqual(before);
    // every pixel on its own, alpha passed through
    expect(Array.from(dst.slice(4))).toEqual(run({ invert: 100, swap: 40 }, [10, 20, 30, 128]));
  });

  it("can write over its source too, a pixel read whole before it's written", () => {
    const px = new Uint8ClampedArray([200, 100, 50, 77]);
    applyFilters(px, px, { ...NEUTRAL, swap: 100 });
    expect(Array.from(px)).toEqual([100, 50, 200, 77]);
  });

  it("files the magic filters apart, with what they do", () => {
    const magic = FILTERS.filter((f) => f.group === "magic");
    expect(magic.map((f) => f.id)).toEqual(["swap", "reflect"]);
    expect(magic.every((f) => f.hint)).toBe(true);
  });
});
