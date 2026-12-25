import { describe, expect, it } from "vitest";
import { blendColor, hexToOklch, mixOklab, oklabLightness, oklchToHex } from "./oklab";

describe("oklabLightness", () => {
  it("runs from 0 at black to 1 at white", () => {
    expect(oklabLightness(0, 0, 0)).toBeCloseTo(0, 6);
    expect(oklabLightness(255, 255, 255)).toBeCloseTo(1, 4);
  });

  it("puts sRGB mid gray near 0.6, not 0.5", () => {
    expect(oklabLightness(128, 128, 128)).toBeCloseTo(0.5999, 3);
  });
});

describe("OKLCH", () => {
  it("returns a color sRGB can show unchanged", () => {
    for (const hex of ["#a78bfa", "#e11d48", "#000000", "#ffffff", "#5ee4ba"]) expect(oklchToHex(hexToOklch(hex)!)).toBe(hex);
  });
  it("drops only chroma from a color sRGB can't show", () => {
    const shown = hexToOklch(oklchToHex({ l: 0.7, c: 0.4, h: 200 }))!;
    expect(shown.l).toBeCloseTo(0.7, 2);
    expect(shown.h).toBeCloseTo(200, 0);
    expect(shown.c).toBeGreaterThan(0.1);
    expect(shown.c).toBeLessThan(0.2);
  });
  it("has no reading for a color that isn't hex", () => {
    expect(hexToOklch("red")).toBeNull();
  });
});

describe("mixOklab", () => {
  it("returns each end at 0 and 1", () => {
    expect(mixOklab("#f0d0c0", "#303040", 0)).toBe("#f0d0c0");
    expect(mixOklab("#f0d0c0", "#303040", 1)).toBe("#303040");
  });
  it("clamps t to [0, 1]", () => {
    expect(mixOklab("#f0d0c0", "#303040", 3)).toBe("#303040");
    expect(mixOklab("#f0d0c0", "#303040", -1)).toBe("#f0d0c0");
  });
  it("keeps a red-to-green midpoint brighter than the sRGB average", () => {
    // sRGB averaging gives #808000, a dark olive; OKLab keeps the perceived lightness of the ends.
    const mid = mixOklab("#ff0000", "#00ff00", 0.5);
    const [r, g] = [parseInt(mid.slice(1, 3), 16), parseInt(mid.slice(3, 5), 16)];
    expect(r).toBeGreaterThan(0xa0);
    expect(g).toBeGreaterThan(0xa0);
  });
  it("leaves the start for an unreadable target", () => {
    expect(mixOklab("#123456", "red", 0.5)).toBe("#123456");
  });
});

describe("blendColor", () => {
  it("applies steps in order", () => {
    const steps = [{ target: "#ff0000", t: 1 }, { target: "#0000ff", t: 1 }];
    expect(blendColor("#ffffff", steps)).toBe("#0000ff");
    expect(blendColor("#ffffff", [...steps].reverse())).toBe("#ff0000");
  });
  it("keeps the start with no steps", () => {
    expect(blendColor("#abcdef", [])).toBe("#abcdef");
  });
});
