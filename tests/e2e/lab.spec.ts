import { expect, test, type Page, type Route } from "@playwright/test";
import { NEUTRAL, applyFilters, type Settings } from "../../src/filters";
import { H, W, gradient, png } from "./png";

// My photographs come from vvhybe.com, which lets only photolab.vvhybe.app read them. Here vvhybe.com is
// played by the tests: a list of made-up photographs, each a gradient drawn at test time.

const LIST = "https://vvhybe.com/art/photos.json";
const picture = png(W, H, gradient);

const photo = (slug: string, title: string) => ({
  slug,
  title,
  alt: `${title}, a gradient`,
  roll: "roll 01, the tests",
  src: `https://vvhybe.com/art/photos/${slug}.png`,
  thumb: `https://vvhybe.com/art/photos/${slug}-thumb.png`,
  full: `https://vvhybe.com/art/photos/${slug}-full.png`,
  width: W,
  height: H,
  page: `https://vvhybe.com/atelier/#moment-${slug}`,
});
const PHOTOS = [photo("first-light", "first light"), photo("second-look", "second look")];

const CORS = { "Access-Control-Allow-Origin": "*" };
const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });

/**
 * vvhybe.com as photolab.vvhybe.app sees it: the list, and the pictures. (A response played here isn't held
 * to CORS, so a picture vvhybe.com won't let be read is played as one that doesn't come.)
 */
async function serveVvhybe(page: Page, { pictures = true }: { pictures?: boolean } = {}) {
  await page.route(LIST, (r) => json(r, { title: "stolen moments", photos: PHOTOS }));
  await page.route("https://vvhybe.com/art/photos/*.png", (r) =>
    pictures ? r.fulfill({ status: 200, contentType: "image/png", headers: CORS, body: picture }) : r.abort(),
  );
}
/** The rgb group folds away, as 2022's did: open it. */
const openRgb = (page: Page) => page.getByText("rgb", { exact: true }).click();

const canvas = (page: Page) => page.locator("canvas");
const slider = (page: Page, name: string) => page.getByRole("slider", { name, exact: true });
const status = (page: Page) => page.getByRole("status");

/** The canvas's pixel at (x, y), as RGBA. */
const pixel = (page: Page, x: number, y: number) =>
  canvas(page).evaluate(
    (c: HTMLCanvasElement, [x, y]) => Array.from(c.getContext("2d")!.getImageData(x, y, 1, 1).data),
    [x, y],
  );

/** What the filters make of the gradient's pixel at (x, y), worked out here. */
function expected(x: number, y: number, change: Partial<Settings>) {
  const [r, g, b] = gradient(x, y);
  const src = new Uint8ClampedArray([r, g, b, 255]);
  const dst = new Uint8ClampedArray(4);
  applyFilters(src, dst, { ...NEUTRAL, ...change });
  return Array.from(dst);
}
const asDrawn = (x: number, y: number) => [...gradient(x, y), 255];

/** The colours on screen at (x, y) of the viewport, as drawn: a screenshot, read back in the page. */
async function colours(page: Page, points: [number, number][]) {
  const shot = (await page.screenshot()).toString("base64");
  return page.evaluate(
    async ([b64, points]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      return points.map(([x, y]) => Array.from(ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3)));
    },
    [shot, points] as const,
  );
}
/** A saved file as the browser decodes it: its size, and its pixel at (x, y). */
async function decode(page: Page, file: Buffer, type: string, [x, y]: [number, number]) {
  return page.evaluate(
    async ([b64, type, x, y]) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type }));
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      return { width: bitmap.width, height: bitmap.height, at: Array.from(ctx.getImageData(x, y, 1, 1).data) };
    },
    [file.toString("base64"), type, x, y] as const,
  );
}
/** Saves, and hands back the file and what it was called. */
async function save(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "save" }).click(),
  ]);
  const { readFileSync } = await import("node:fs");
  return { name: download.suggestedFilename(), file: readFileSync((await download.path())!) };
}

/** WCAG's contrast ratio between two sRGB colours. */
function contrast(a: number[], b: number[]) {
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test.beforeEach(async ({ page }) => {
  // nothing reaches the real vvhybe.com: a test that wants it serves it
  await page.route("https://vvhybe.com/**", (r) => r.abort());
});

test("it opens on my photographs, fetched from vvhybe.com", async ({ page }) => {
  await serveVvhybe(page);
  await page.goto("/");
  const gallery = page.getByRole("group", { name: "my photographs" });
  await expect(gallery.getByRole("button")).toHaveCount(2);
  await expect(gallery.getByRole("button", { name: "first light" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  await expect.poll(() => pixel(page, 10, 10)).toEqual(asDrawn(10, 10));
  await expect(page.getByRole("img", { name: "editing first light" })).toHaveAccessibleDescription(
    "first light, a gradient",
  );
  await expect(page.getByText("roll 01, the tests")).toBeVisible();
  await expect(page.getByRole("link", { name: "see it on vvhybe.com ↗" })).toHaveAttribute(
    "href",
    "https://vvhybe.com/atelier/#moment-first-light",
  );
  await expect(page.getByText("Photographs: my own, all rights reserved.")).toBeVisible();
  // a save is allowed, and promises nothing an edit can't keep (a filter can wash out a mark)
  await expect(page.getByText("Save an edit if you like: the photograph stays mine.")).toBeVisible();

  await gallery.getByRole("button", { name: "second look" }).click();
  await expect(page.getByRole("img", { name: "editing second look" })).toBeVisible();
  await expect(gallery.getByRole("button", { name: "second look" })).toHaveAttribute("aria-pressed", "true");
});

test("a photograph on its way says so, and is marked as the one chosen at once", async ({ page }) => {
  const held = new Map<string, () => void>();
  await page.route(LIST, (r) => json(r, { title: "stolen moments", photos: PHOTOS }));
  await page.route("https://vvhybe.com/art/photos/*.png", async (r) => {
    const name = new URL(r.request().url()).pathname.split("/").pop()!;
    if (!name.includes("-thumb")) await new Promise<void>((go) => held.set(name, go));
    await r.fulfill({ status: 200, contentType: "image/png", headers: CORS, body: picture });
  });
  // an image on its way holds the page's load event, and this one waits for the test to let it go:
  // waiting for load would wait for ever (it did against the live site, where the photograph is asked for sooner)
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const gallery = page.getByRole("group", { name: "my photographs" });
  const stage = page.locator("[data-drop]");

  // the first, before it's decoded: no drop zone yet
  await expect(status(page)).toHaveText("developing first light…");
  await expect(stage.getByText("developing…")).toBeVisible();
  await expect(stage.getByText("drag and drop a picture here")).toHaveCount(0);
  await expect(gallery.getByRole("button", { name: "first light" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => held.has("first-light.png")).toBe(true);
  held.get("first-light.png")!();
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  await expect(status(page)).toHaveText("");

  // another, on a slow link: chosen at once, while the one before stays on the board
  await gallery.getByRole("button", { name: "second look" }).click();
  await expect(gallery.getByRole("button", { name: "second look" })).toHaveAttribute("aria-pressed", "true");
  await expect(gallery.getByRole("button", { name: "first light" })).toHaveAttribute("aria-pressed", "false");
  await expect(status(page)).toHaveText("developing second look…");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  await expect.poll(() => held.has("second-look.png")).toBe(true);
  held.get("second-look.png")!();
  await expect(page.getByRole("img", { name: "editing second look" })).toBeVisible();
  await expect(status(page)).toHaveText("");
});

test("it asks for the picture to edit and the thumbnails, never the full-size photograph", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url()));
  await serveVvhybe(page);
  await page.goto("/");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  expect(asked).toContain("https://vvhybe.com/art/photos/first-light.png");
  expect(asked.filter((u) => u.includes("-full"))).toEqual([]);
});

test("a filter is plain arithmetic on the pixels: the canvas holds what it works out to", async ({ page }) => {
  await serveVvhybe(page);
  await page.goto("/");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  await slider(page, "swap").fill("100");
  await expect.poll(() => pixel(page, 10, 10)).toEqual(expected(10, 10, { swap: 100 }));
  await expect(slider(page, "red")).toBeHidden();
  await openRgb(page);
  await slider(page, "red").fill("30");
  await slider(page, "grayscale").fill("60");
  const change = { swap: 100, red: 30, grayscale: 60 };
  await expect.poll(() => pixel(page, 50, 40)).toEqual(expected(50, 40, change));
  await expect.poll(() => pixel(page, 3, 7)).toEqual(expected(3, 7, change));
});

test("press and hold shows the original; let go and the edit comes back, by pointer or by key", async ({ page }) => {
  await serveVvhybe(page);
  await page.goto("/");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  await slider(page, "invert").fill("100");
  const edited = expected(20, 20, { invert: 100 });
  await expect.poll(() => pixel(page, 20, 20)).toEqual(edited);

  const hold = page.getByRole("button", { name: "hold to see the original" });
  await hold.hover();
  await page.mouse.down();
  await expect(page.getByRole("img", { name: "the original of first light" })).toBeVisible();
  await expect(page.getByText("original", { exact: true })).toBeVisible();
  await expect.poll(() => pixel(page, 20, 20)).toEqual(asDrawn(20, 20));
  await page.mouse.up();
  await expect.poll(() => pixel(page, 20, 20)).toEqual(edited);
  await expect(page.getByText("original", { exact: true })).toHaveCount(0);

  await hold.focus();
  await page.keyboard.down(" ");
  await expect.poll(() => pixel(page, 20, 20)).toEqual(asDrawn(20, 20));
  await expect(hold).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.up(" ");
  await expect.poll(() => pixel(page, 20, 20)).toEqual(edited);
  await expect(hold).toHaveAttribute("aria-pressed", "false");

  // the picture itself can be held too
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect.poll(() => pixel(page, 20, 20)).toEqual(asDrawn(20, 20));
  await page.mouse.up();
  await expect.poll(() => pixel(page, 20, 20)).toEqual(edited);
});

test("with no pointer to hold, a click on the button turns the original on and off", async ({ page }) => {
  await serveVvhybe(page);
  await page.goto("/");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  await slider(page, "invert").fill("100");
  const edited = expected(20, 20, { invert: 100 });
  await expect.poll(() => pixel(page, 20, 20)).toEqual(edited);
  const hold = page.getByRole("button", { name: "hold to see the original" });

  // a click with no press behind it: what a screen reader's browse mode, voice control or a switch sends
  await hold.dispatchEvent("click");
  await expect(hold).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: "the original of first light" })).toBeVisible();
  await expect.poll(() => pixel(page, 20, 20)).toEqual(asDrawn(20, 20));
  await hold.dispatchEvent("click");
  await expect(hold).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => pixel(page, 20, 20)).toEqual(edited);

  // a press and a let-go, by mouse or by key, leaves nothing held
  await hold.click();
  await hold.press("Enter");
  await hold.press(" ");
  await expect(hold).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => pixel(page, 20, 20)).toEqual(edited);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 700 } });

  test("a finger held still shows the original; one that moves scrolls the page", async ({ page }) => {
    await serveVvhybe(page);
    await page.goto("/");
    await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
    await slider(page, "invert").fill("100");
    await page.evaluate(() => scrollTo(0, 0));
    await expect.poll(() => pixel(page, 20, 20)).toEqual(expected(20, 20, { invert: 100 }));
    const box = (await canvas(page).boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const touch = await page.context().newCDPSession(page);

    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await expect.poll(() => pixel(page, 20, 20)).toEqual(asDrawn(20, 20));
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => pixel(page, 20, 20)).toEqual(expected(20, 20, { invert: 100 }));

    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    for (let dy = 20; dy <= 160; dy += 20)
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...at, y: at.y - dy }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    await expect.poll(() => pixel(page, 20, 20)).toEqual(expected(20, 20, { invert: 100 }));
  });
});

test("reset puts every filter back, and the focus stays where it was", async ({ page }) => {
  await serveVvhybe(page);
  await page.goto("/");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  const reset = page.getByRole("button", { name: "reset the filters" });
  await expect(reset).toHaveAttribute("aria-disabled", "true");
  await slider(page, "sepia").fill("80");
  await slider(page, "brightness").fill("70");
  await expect(reset).not.toHaveAttribute("aria-disabled");
  await reset.focus();
  await page.keyboard.press("Enter");
  await expect(slider(page, "sepia")).toHaveValue("0");
  await expect(slider(page, "brightness")).toHaveValue("50");
  await expect.poll(() => pixel(page, 30, 30)).toEqual(asDrawn(30, 30));
  await expect(reset).toBeFocused();
  await expect(status(page)).toHaveText("Every filter back where it started.");
});

test("a save is the whole picture, edited, named as 2022 named them", async ({ page }) => {
  await serveVvhybe(page);
  await page.goto("/");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  await slider(page, "reflect").fill("100");
  const { name, file } = await save(page);
  expect(name).toBe("first-light-PL.png");
  await expect(status(page)).toHaveText("Saved as first-light-PL.png.");
  expect(file.subarray(1, 4).toString("ascii")).toBe("PNG");
  // the edit, not the original: what the arithmetic makes of the picture's own pixels
  const saved = await decode(page, file, "image/png", [20, 30]);
  expect(saved).toEqual({ width: W, height: H, at: expected(20, 30, { reflect: 100 }) });
});

test("a photograph that's a JPEG, as all of mine are, opens, edits and saves as one", async ({ page }) => {
  // a JPEG of the gradient, made by the browser: the tests carry no photograph
  const jpeg = Buffer.from(
    await page.evaluate(
      async ([w, h]) => {
        const ctx = new OffscreenCanvas(w, h).getContext("2d")!;
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) img.data.set([x * 4, y * 5, 128, 255], (y * w + x) * 4);
        ctx.putImageData(img, 0, 0);
        const blob = await ctx.canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 });
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      },
      [W, H] as const,
    ),
  );
  const frame = {
    ...photo("third-frame", "third frame"),
    src: "https://vvhybe.com/art/photos/third-frame.jpg",
    thumb: "https://vvhybe.com/art/photos/third-frame-thumb.jpg",
  };
  await page.route(LIST, (r) => json(r, { title: "stolen moments", photos: [frame] }));
  await page.route("https://vvhybe.com/art/photos/*.jpg", (r) =>
    r.fulfill({ status: 200, contentType: "image/jpeg", headers: CORS, body: jpeg }),
  );
  await page.goto("/");
  await expect(page.getByRole("img", { name: "editing third frame" })).toBeVisible();
  // a JPEG decodes near its gradient, not to it: the edit is worked out from what the canvas holds
  await expect.poll(async () => (await pixel(page, 20, 30))[3]).toBe(255);
  const before = await pixel(page, 20, 30);
  const edit = (px: number[]) => {
    const dst = new Uint8ClampedArray(4);
    applyFilters(new Uint8ClampedArray(px), dst, { ...NEUTRAL, invert: 100 });
    return Array.from(dst);
  };
  await slider(page, "invert").fill("100");
  await expect.poll(() => pixel(page, 20, 30)).toEqual(edit(before));

  const { name, file } = await save(page);
  expect(name).toBe("third-frame-PL.jpg");
  await expect(status(page)).toHaveText("Saved as third-frame-PL.jpg.");
  expect([...file.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  const saved = await decode(page, file, "image/jpeg", [20, 30]);
  expect([saved.width, saved.height]).toEqual([W, H]);
  // a new JPEG is near the edit, and nowhere near the original
  edit(before)
    .slice(0, 3)
    .forEach((v, i) => expect(Math.abs(saved.at[i] - v)).toBeLessThanOrEqual(16));
  expect(Math.abs(saved.at[0] - before[0])).toBeGreaterThan(48);
});

test("a picture bigger than the lab works at is saved at its own size", async ({ page }) => {
  await page.goto("/");
  await expect(status(page)).toContainText("couldn't be reached");
  const at = (x: number, y: number): [number, number, number] => [x % 256, y % 256, (x + y) % 256];
  await page.getByLabel("open a picture").setInputFiles({
    name: "big.png",
    mimeType: "image/png",
    buffer: png(2000, 500, at),
  });
  await expect(page.getByRole("img", { name: "editing big.png" })).toBeVisible();
  // edited at no more than 1600 px a side
  expect(await canvas(page).evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([1600, 400]);
  await slider(page, "swap").fill("100");

  const { name, file } = await save(page);
  expect(name).toBe("big-PL.png");
  const saved = await decode(page, file, "image/png", [1999, 499]);
  const src = new Uint8ClampedArray([...at(1999, 499), 255]);
  const dst = new Uint8ClampedArray(4);
  applyFilters(src, dst, { ...NEUTRAL, swap: 100 });
  expect(saved).toEqual({ width: 2000, height: 500, at: Array.from(dst) });
});

test("without vvhybe.com it says so, and offers a picture of your own", async ({ page }) => {
  await page.goto("/");
  await expect(status(page)).toHaveText(
    "My photographs couldn't be reached from here. Open a picture of your own, or drop one.",
  );
  await expect(page.getByText("drag and drop a picture here")).toBeVisible();
  await expect(page.locator("[data-drop]").getByRole("button", { name: "open a picture" })).toBeVisible();
  await expect(page.getByRole("group", { name: "my photographs" })).toHaveCount(0);
  await expect(slider(page, "swap")).toBeDisabled();
});

test("a list vvhybe.com can't give is no list at all", async ({ page }) => {
  await page.route(LIST, (r) => r.fulfill({ status: 500, body: "down" }));
  await page.goto("/");
  await expect(status(page)).toHaveText(
    "My photographs couldn't be reached from here. Open a picture of your own, or drop one.",
  );
});

test("a photograph whose pixels can't be read here says so", async ({ page }) => {
  await serveVvhybe(page, { pictures: false });
  await page.goto("/");
  await expect(status(page)).toHaveText(
    "first light couldn't be opened here. Open a picture of your own, or drop one.",
  );
  await expect(page.getByText("drag and drop a picture here")).toBeVisible();
});

test("a picture of your own opens from a file, and saves", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("open a picture").setInputFiles({ name: "mine.png", mimeType: "image/png", buffer: picture });
  await expect(page.getByRole("img", { name: "editing mine.png" })).toBeVisible();
  await expect(page.getByRole("img", { name: "editing mine.png" })).toHaveAccessibleDescription("");
  await expect.poll(() => pixel(page, 5, 5)).toEqual(asDrawn(5, 5));
  await expect(page.getByText("Drop a picture here, or open one: it stays on your device.")).toBeVisible();
  await openRgb(page);
  await slider(page, "blue").fill("50");
  const { name, file } = await save(page);
  expect(name).toBe("mine-PL.png");
  expect((await decode(page, file, "image/png", [5, 5])).at).toEqual(expected(5, 5, { blue: 50 }));
});

test("tabbing to the file input shows on its label, and the stage's button opens it too", async ({ page }) => {
  await page.goto("/");
  await expect(status(page)).toContainText("couldn't be reached");
  const input = page.locator('input[type="file"]');
  const focused = () => input.evaluate((el) => el === document.activeElement);
  for (let i = 0; i < 30 && !(await focused()); i++) await page.keyboard.press("Tab");
  await expect(input).toBeFocused();
  // the input itself is out of sight: the label that stands for it wears the focus
  const label = page.locator(`label[for="${await input.getAttribute("id")}"]`);
  await expect(label).toBeVisible();
  await expect(label).toHaveCSS("outline-style", "solid");
  await expect(label).toHaveCSS("outline-width", "2px");

  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.locator("[data-drop]").getByRole("button", { name: "open a picture" }).click(),
  ]);
  await chooser.setFiles({ name: "chosen.png", mimeType: "image/png", buffer: picture });
  await expect(page.getByRole("img", { name: "editing chosen.png" })).toBeVisible();
});

test("a picture of your own opens when it's dropped", async ({ page }) => {
  await page.goto("/");
  const dropped = await page.evaluateHandle((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "dropped.png", { type: "image/png" }));
    return dt;
  }, picture.toString("base64"));
  await page.dispatchEvent("[data-drop]", "dragover", { dataTransfer: dropped });
  await page.dispatchEvent("[data-drop]", "drop", { dataTransfer: dropped });
  await expect(page.getByRole("img", { name: "editing dropped.png" })).toBeVisible();
  await expect.poll(() => pixel(page, 40, 30)).toEqual(asDrawn(40, 30));
});

test("a picture dropped anywhere on the page opens, and never takes the page away", async ({ page }) => {
  await page.goto("/");
  await expect(status(page)).toContainText("couldn't be reached");
  // on the frame's header, outside the lab: a browser left alone would open the file in place of the app
  const kept = await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "anywhere.png", { type: "image/png" }));
    const at = document.querySelector("header")!;
    const fire = (type: string) =>
      !at.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    return { dragenter: fire("dragenter"), dragover: fire("dragover"), drop: fire("drop") };
  }, picture.toString("base64"));
  expect(kept).toEqual({ dragenter: true, dragover: true, drop: true });
  await expect(page.getByRole("img", { name: "editing anywhere.png" })).toBeVisible();
});

test("a file that isn't a picture is turned away, with why", async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("open a picture")
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(status(page)).toHaveText(
    "notes.txt isn't a picture photolab can open (png, jpeg, webp, gif, svg, bmp, ico).",
  );
});

test("a screen reader hears every message: the status is in the page from the start", async ({ page }) => {
  await page.clock.install();
  await page.route(LIST, () => new Promise(() => {})); // the list never comes
  await page.goto("/");
  await expect(status(page)).toHaveCount(1);
  await expect(status(page)).toHaveText("");
  await expect(page.getByText("developing…")).toBeVisible();
  // and a list that doesn't come isn't waited for forever
  await page.clock.runFor(8_000);
  await expect(status(page)).toHaveText(
    "My photographs took too long to come. Open a picture of your own, or drop one.",
  );
  await expect(page.locator("[data-drop]").getByRole("button", { name: "open a picture" })).toBeVisible();
});

test("a list with nothing in it that can be opened says so", async ({ page }) => {
  for (const photos of [[], [{ ...PHOTOS[0], src: "http://vvhybe.com/art/photos/first-light.png" }, { slug: "x" }]]) {
    await page.unrouteAll();
    await page.route(LIST, (r) => json(r, { title: "stolen moments", photos }));
    await page.goto("/");
    await expect(status(page)).toHaveText(
      "There are no photographs of mine to open just now. Open a picture of your own, or drop one.",
    );
    await expect(page.locator("[data-drop]").getByRole("button", { name: "open a picture" })).toBeVisible();
  }
});

test("the lab fits a 320 px phone", async ({ page }) => {
  await serveVvhybe(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const box = (await canvas(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

test("a tall picture stands whole on the stage, and a wide one spans it", async ({ page }) => {
  await page.goto("/");
  await expect(status(page)).toContainText("couldn't be reached");
  const stage = page.locator("[data-drop]");
  const fits = async () => {
    const [c, s] = [(await canvas(page).boundingBox())!, (await stage.boundingBox())!];
    expect(c.y).toBeGreaterThanOrEqual(s.y);
    expect(c.y + c.height).toBeLessThanOrEqual(s.y + s.height);
    expect(c.x).toBeGreaterThanOrEqual(s.x);
    expect(c.x + c.width).toBeLessThanOrEqual(s.x + s.width);
    return [c, s];
  };
  const open = async (name: string, width: number, height: number) => {
    await page.getByLabel("open a picture").setInputFiles({
      name,
      mimeType: "image/png",
      buffer: png(width, height, () => [90, 120, 150]),
    });
    await expect(page.getByRole("img", { name: `editing ${name}` })).toBeVisible();
  };

  await open("tall.png", 300, 1600);
  const [, wide] = await fits();
  await open("wide.png", 1600, 400);
  const [c, s] = await fits();
  // the stage keeps the page's width, whatever the picture before it
  expect(s.width).toBe(wide.width);
  // (inside the stage's padding)
  expect(c.width).toBeGreaterThan(s.width * 0.8);
});

for (const scheme of ["dark", "light"] as const)
  test(`on ${scheme === "dark" ? "night" : "paper"}, a slider and the photograph picked stand out at 3:1`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 1280, height: 1000 });
    await serveVvhybe(page);
    await page.goto("/");
    await expect(page.getByRole("img", { name: "editing first light" })).toBeVisible();
    const range = (await slider(page, "contrast").boundingBox())!; // at 50, its middle
    const tile = (await slider(page, "contrast").locator("..").boundingBox())!;
    const picked = page.getByRole("group", { name: "my photographs" }).getByRole("button", { name: "first light" });
    const thumb = (await picked.boundingBox())!;
    const y = range.y + range.height / 2;
    const [fill, knob, track, ground, ring, around] = await colours(page, [
      [range.x + range.width * 0.2, y], // filled, left of the thumb
      [range.x + range.width / 2, y], // the thumb
      [range.x + range.width * 0.85, y], // still to fill
      [tile.x + tile.width / 2, tile.y + 3], // the tile they're on
      [thumb.x - 1, thumb.y + thumb.height / 2], // the ring round the photograph picked
      [thumb.x - 5, thumb.y + thumb.height / 2], // the ground round it
    ]);
    expect(contrast(fill, ground), "fill").toBeGreaterThanOrEqual(3);
    expect(contrast(knob, ground), "thumb").toBeGreaterThanOrEqual(3);
    expect(contrast(track, ground), "track").toBeGreaterThanOrEqual(3);
    expect(contrast(ring, around), "ring").toBeGreaterThanOrEqual(3);
  });

test("on paper, the words in 2022's blue are a deeper blue, so they read", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const ink = page.getByText("drag and drop a picture here");
  await expect(ink).toBeVisible();
  expect(await ink.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(22, 98, 196)");
});
