import { describe, expect, it } from "vitest";
import { TYPES, fit, saveName, stem } from "./files";

describe("a file's name", () => {
  it("without its extension or its folder", () => {
    expect(stem("209-on-hold.jpg")).toBe("209-on-hold");
    expect(stem("photos/a.b.png")).toBe("a.b");
    expect(stem("noext")).toBe("noext");
    expect(stem("")).toBe("picture");
    expect(stem(".png")).toBe("picture");
  });

  it("saved the way the original named its saves, -PL, in the type it was written in", () => {
    expect(saveName("sunset", "image/jpeg")).toBe("sunset-PL.jpg");
    expect(saveName("sunset", "image/webp")).toBe("sunset-PL.webp");
    expect(saveName("sunset", "image/png")).toBe("sunset-PL.png");
    // what the browser couldn't write comes out a PNG
    expect(saveName("sunset", "image/gif")).toBe("sunset-PL.png");
  });

  it("opens the pictures the original opened", () => {
    expect(TYPES).toEqual(
      expect.arrayContaining(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml", "image/bmp"]),
    );
  });
});

describe("the size a picture is worked at", () => {
  const CAP = { side: 1600, pixels: 1_600_000 };

  it("is its own when it's small", () => {
    expect(fit(64, 48, CAP)).toEqual({ width: 64, height: 48 });
  });

  it("holds the long side", () => {
    expect(fit(4000, 100, CAP)).toEqual({ width: 1600, height: 40 });
    expect(fit(100, 4000, CAP)).toEqual({ width: 40, height: 1600 });
  });

  it("holds the count of pixels, keeping the shape", () => {
    const { width, height } = fit(1200, 1600, CAP);
    expect(width * height).toBeLessThanOrEqual(CAP.pixels);
    expect(width / height).toBeCloseTo(1200 / 1600, 2);
    expect(Math.max(width, height)).toBeLessThanOrEqual(CAP.side);
  });

  it("never goes below a pixel", () => {
    expect(fit(100_000, 1, CAP)).toEqual({ width: 1600, height: 1 });
  });
});
