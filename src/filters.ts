/**
 * photolab's filters, as first written in 2022 (app/editor.js, at the `original` tag): plain arithmetic on
 * a canvas's RGBA bytes, no canvas filters, no libraries. Every setting runs 0 to 100, as its slider does.
 *
 * As in 2022, a picture goes through the filters one pixel at a time, in a fixed order, and every step
 * rounds down and clamps to a byte before the next one reads it. Three things changed:
 * - each colour filter reads the pixel as it came in, where 2022 read back the red it had just written
 *   when working out the green and the blue (saturation and sepia);
 * - every slider is continuous: a filter is skipped only at its neutral value, where 2022 skipped it at
 *   0, so brightness 0 left the picture untouched while 1 turned it black;
 * - the filters with an amount mix their effect in: at 100 each does exactly what 2022 did, below it
 *   2022 scaled the effect's output down, which went to black just past 0.
 */

export type FilterId =
  | "brightness"
  | "contrast"
  | "saturation"
  | "grayscale"
  | "sepia"
  | "invert"
  | "swap"
  | "reflect"
  | "red"
  | "green"
  | "blue";

export type Settings = Record<FilterId, number>;

/** One pixel's red, green and blue, rewritten in place by each filter in turn. */
type Px = [number, number, number];
type Filter = (p: Px, v: number) => void;

/**
 * Rounds down and keeps a value within a byte, as 2022's clamp() did. The weights in grayscale and
 * saturation add up to one, but not quite in floating point: a grey would come out a hair under itself
 * and round down a level. The nudge lets a value that's a whole number in exact arithmetic stay one.
 */
const byte = (v: number) => Math.max(0, Math.min(Math.floor(v + 1e-9), 255));

/** Moves the pixel `share` of the way (0..1) towards the colour [r, g, b]. */
function mix(p: Px, r: number, g: number, b: number, share: number) {
  p[0] = byte(p[0] + (byte(r) - p[0]) * share);
  p[1] = byte(p[1] + (byte(g) - p[1]) * share);
  p[2] = byte(p[2] + (byte(b) - p[2]) * share);
}

/** A gain of 0 to 2: 50 leaves the picture as it is. */
function brightness(p: Px, v: number) {
  const k = (v * 2) / 100;
  p[0] = byte(k * p[0]);
  p[1] = byte(k * p[1]);
  p[2] = byte(k * p[2]);
}

/**
 * Stretches every channel away from mid-grey by (c + 255) / 255, 2022's gain. Its slider fed
 * c straight in, so the default 50 already added a fifth more contrast; c is now centred on the
 * slider's middle (-255 to 255), which makes 50 the picture as it is, 0 flat grey and 100 double.
 */
function contrast(p: Px, v: number) {
  const c = ((v - 50) * 255) / 50;
  const gain = (c + 255) / 255;
  p[0] = byte(gain * (p[0] - 128) + 128);
  p[1] = byte(gain * (p[1] - 128) + 128);
  p[2] = byte(gain * (p[2] - 128) + 128);
}

// the luminance of red, green and blue in the saturation matrix (Paul Haeberli's weights)
const LR = 0.3086;
const LG = 0.6094;
const LB = 0.082;

/** The saturation matrix: 0 is grey, 50 the picture as it is, 100 twice as vivid. */
function saturation(p: Px, v: number) {
  const s = (v * 2) / 100;
  const r = p[0],
    g = p[1],
    b = p[2];
  const rv = (1 - s) * LR;
  const gv = (1 - s) * LG;
  const bv = (1 - s) * LB;
  p[0] = byte(r * (rv + s) + g * gv + b * bv);
  p[1] = byte(r * rv + g * (gv + s) + b * bv);
  p[2] = byte(r * rv + g * gv + b * (bv + s));
}

/** Grey by luma, the ITU-R BT.709 weights rather than the plain average, as 2022 chose. */
function grayscale(p: Px, v: number) {
  const gray = p[0] * 0.2126 + p[1] * 0.7152 + p[2] * 0.0722;
  mix(p, gray, gray, gray, v / 100);
}

/** The classic sepia matrix. */
function sepia(p: Px, v: number) {
  const r = p[0],
    g = p[1],
    b = p[2];
  mix(
    p,
    0.393 * r + 0.769 * g + 0.189 * b,
    0.349 * r + 0.686 * g + 0.168 * b,
    0.272 * r + 0.534 * g + 0.131 * b,
    v / 100,
  );
}

/** Every channel subtracted from 255: r = 255 - r, g = 255 - g, b = 255 - b. */
function invert(p: Px, v: number) {
  const r = p[0],
    g = p[1],
    b = p[2];
  mix(p, 255 - r, 255 - g, 255 - b, v / 100);
}

/** My own: the channels rotated, red taking green's value, green blue's, blue red's. */
function swap(p: Px, v: number) {
  const r = p[0],
    g = p[1],
    b = p[2];
  mix(p, g, b, r, v / 100);
}

/** My own: invert, rotated the way swap is. r = 255 - g, g = 255 - b, b = 255 - r. */
function reflect(p: Px, v: number) {
  const r = p[0],
    g = p[1],
    b = p[2];
  mix(p, 255 - g, 255 - b, 255 - r, v / 100);
}

/** A channel raised by up to 255. */
const channel =
  (i: 0 | 1 | 2): Filter =>
  (p, v) => {
    p[i] = byte(p[i] + (v * 255) / 100);
  };

export type Group = "tone" | "magic" | "channels";

type Def = { id: FilterId; group: Group; neutral: number; run: Filter; hint?: string };

/** The filters in the order they run, which is the order 2022 ran them. */
const DEFS: Def[] = [
  { id: "brightness", group: "tone", neutral: 50, run: brightness },
  { id: "contrast", group: "tone", neutral: 50, run: contrast },
  { id: "saturation", group: "tone", neutral: 50, run: saturation },
  { id: "grayscale", group: "tone", neutral: 0, run: grayscale },
  { id: "sepia", group: "tone", neutral: 0, run: sepia },
  { id: "invert", group: "tone", neutral: 0, run: invert },
  { id: "swap", group: "magic", neutral: 0, run: swap, hint: "red takes green, green takes blue, blue takes red" },
  { id: "reflect", group: "magic", neutral: 0, run: reflect, hint: "invert, rotated the way swap is" },
  { id: "red", group: "channels", neutral: 0, run: channel(0) },
  { id: "green", group: "channels", neutral: 0, run: channel(1) },
  { id: "blue", group: "channels", neutral: 0, run: channel(2) },
];

/** What the controls need to know of each filter. */
export const FILTERS: readonly Omit<Def, "run">[] = DEFS.map(({ id, group, neutral, hint }) => ({
  id,
  group,
  neutral,
  hint,
}));

/** Every slider where it leaves the picture as it is. */
export const NEUTRAL = Object.fromEntries(DEFS.map((d) => [d.id, d.neutral])) as Settings;

export const isNeutral = (s: Settings) => DEFS.every((d) => s[d.id] === d.neutral);

/**
 * Runs the filters over `src`'s RGBA bytes into `dst`, which may be `src` itself: each pixel is read
 * whole before it's written. Alpha passes through. Only the filters away from neutral run.
 */
export function applyFilters(src: Uint8ClampedArray, dst: Uint8ClampedArray, s: Settings) {
  const steps = DEFS.filter((d) => s[d.id] !== d.neutral);
  const runs = steps.map((d) => d.run);
  const values = steps.map((d) => s[d.id]);
  const p: Px = [0, 0, 0];
  for (let i = 0; i < src.length; i += 4) {
    p[0] = src[i];
    p[1] = src[i + 1];
    p[2] = src[i + 2];
    for (let k = 0; k < runs.length; k++) runs[k](p, values[k]);
    dst[i] = p[0];
    dst[i + 1] = p[1];
    dst[i + 2] = p[2];
    dst[i + 3] = src[i + 3];
  }
}
