// V6.11 (§7.1, §7.3, D-1187, D-1214, D-1219; P574, P575): the sums around the look. The numbers they
// must give were computed by hand from the approved script's own lines.

import { describe, expect, it } from "vitest";

import type { Light } from "./bake-protocol";
import { BAKED, type BakedSize, brightness, chroma, grain, GRAIN, lightLeast, oldLight, recordingUnder, type RoomSample, SHORT, tintPower, touched, WALL, wallGain, wallLight, wallMove, wallUnder } from "./look-numbers";

const SMALLER: BakedSize = { w: 1080, h: 1904, scale: 1904 / 1920 };
const near = (got: readonly number[], want: readonly number[], digits = 6): void => got.forEach((value, i) => expect(value).toBeCloseTo(want[i] ?? Number.NaN, digits));

describe("where a pixel of the short lies in the recording", () => {
  const place = { s: 1.25, cx: 960, foot: 1080 };

  it.each([
    ["1088 x 1920", BAKED],
    ["1080 x 1904", SMALLER],
    ["the short itself", { ...SHORT, scale: 1 }],
  ])("the foot rests on the bottom edge and `cx` is under the middle, at %s", (_, size) => {
    const { x, y, step } = recordingUnder(place, size);
    near([x + (size.w / 2) * step, y + size.h * step], [960, 1080]);
    // One pixel of the recording is 1.25 of the short, and those `scale` of the baked picture.
    expect(step).toBeCloseTo(1 / (1.25 * size.scale), 9);
  });

  it("the same place of the recording falls on the same place of the short at both sizes", () => {
    // Column 300 and row 400 of the short.
    const at = (size: BakedSize): number[] => {
      const { x, y, step } = recordingUnder(place, size);
      return [x + (size.w / 2 + (300 - SHORT.w / 2) * size.scale) * step, y + 400 * size.scale * step];
    };
    near(at(BAKED), [960 - 240 / 1.25, 1080 - 1520 / 1.25]);
    near(at(SMALLER), at(BAKED));
  });

  it("the baked picture holds a little more than the short's width at both sizes", () => {
    expect(BAKED.w / BAKED.scale).toBe(1088);
    expect(SMALLER.w / SMALLER.scale).toBeCloseTo(1089.08, 2);
    expect([BAKED.h / BAKED.scale, SMALLER.h / SMALLER.scale]).toEqual([1920, 1920]);
  });

  it("only the pixels that are shown are touched, with some more for the filter, and never one outside", () => {
    // 1088 / 1.25 = 870.4 columns around 960, and 1536 rows up from 1080: more than there are.
    expect(touched(recordingUnder(place, BAKED), BAKED, { w: 1920, h: 1080 }, 2)).toEqual({ x: 522, y: 0, w: 876, h: 1080 });
    // Pushed out of the picture altogether: one column is still there to read.
    expect(touched(recordingUnder({ ...place, cx: 9_000 }, BAKED), BAKED, { w: 1920, h: 1080 }, 2)).toMatchObject({ x: 1919, w: 1 });
  });
});

describe("the wall fills the picture", () => {
  it.each([
    ["a tall one", { w: 941, h: 1672 }, 1.03 * Math.max(1088 / 941, 1920 / 1672)],
    ["a wide one", { w: 4000, h: 3000 }, (1.03 * 1920) / 3000],
    ["a very tall one", { w: 1000, h: 4000 }, 1.03 * 1.088],
  ])("%s: with 3% to spare on its tighter side, middle on middle", (_, wall, larger) => {
    const { x, y, step } = wallUnder(wall, BAKED);
    expect(1 / step).toBeCloseTo(larger, 6);
    near([x + (BAKED.w / 2) * step, y + (BAKED.h / 2) * step], [wall.w / 2, wall.h / 2]);
    expect(Math.min(x, y)).toBeGreaterThan(0);
  });

  it("shows the same of the wall at both sizes, but for the pixel more in the width", () => {
    const [a, b] = [wallUnder({ w: 4000, h: 3000 }, BAKED), wallUnder({ w: 4000, h: 3000 }, SMALLER)];
    expect(a.step * BAKED.h).toBeCloseTo(b.step * SMALLER.h, 6);
    expect(a.step * BAKED.w).toBeCloseTo((b.step * SMALLER.w * 1088) / 1089.0756, 2);
  });
});

/** A picture of one colour; `paint` says another for a pixel. */
function picture(w: number, h: number, colour: (x: number, y: number) => readonly [number, number, number]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    out.set([...colour(i % w, Math.floor(i / w)), 255], i * 4);
  }
  return out;
}
const linear = (value: number): number => (value / 255) ** 2.2;

describe("the light of a wall", () => {
  it("the new wall's is the middle value inside its area, and nothing outside counts", () => {
    // The warm shelf's area: rows 960 to 1536 of 1920, the outer fifths. Here 50 x 100.
    const area = [
      { x: 0, y: 0.5, w: 0.2, h: 0.3 },
      { x: 0.8, y: 0.5, w: 0.2, h: 0.3 },
    ];
    const rgba = picture(50, 100, (x, y) => (y >= 50 && y < 80 && (x < 10 || x >= 40) ? (x === 0 ? [255, 255, 255] : [120, 80, 40]) : [0, 0, 250]));
    near(wallLight(rgba, 50, 100, area), [linear(120), linear(80), linear(40)]);
    near(wallLight(rgba, 50, 100, []), [0.3, 0.3, 0.3]);
  });

  it("of an even number the two in the middle are halved between", () => {
    const rgba = picture(2, 1, (x) => (x === 0 ? [100, 0, 0] : [200, 0, 0]));
    near(wallLight(rgba, 2, 1, [{ x: 0, y: 0, w: 1, h: 1 }]), [(linear(100) + linear(200)) / 2, 0, 0]);
  });

  /** The person: columns 40 to 60 from row 10 down. Around them, nearer than the 20 px of a 1080 picture, the room is red. */
  const sample = (w: number, h: number, k: number): RoomSample => {
    const isPerson = (x: number, y: number): boolean => x >= 40 * k && x < 60 * k && y >= 10 * k;
    const isNear = (x: number, y: number): boolean => x >= 38 * k && x < 62 * k && y >= 8 * k;
    return {
      w,
      h,
      cutout: Uint8Array.from({ length: w * h }, (_, i) => (isPerson(i % w, Math.floor(i / w)) ? 9 : 8)),
      rgba: picture(w, h, (x, y) => (isNear(x, y) ? [255, 0, 0] : y >= 0.8 * h ? [0, 255, 0] : x < 10 * k ? [0, 0, 255] : [90, 100, 110])),
    };
  };

  it("the old wall's: not near the person, not low down, only the columns the short shows", () => {
    // 108 px stand for 1080, so 20 px are 2.
    near(oldLight([sample(108, 192, 1)], { from: 10 / 108, to: 1 }), [linear(90), linear(100), linear(110)]);
    // Only the columns where the red is most of the room: without the distance the middle would be red.
    near(oldLight([sample(108, 192, 1)], { from: 38 / 108, to: 62 / 108 }), [linear(90), linear(100), linear(110)]);
  });

  it("the middle goes over all the samples; too little room is a plain grey", () => {
    const dark = { ...sample(108, 192, 1), rgba: picture(108, 192, () => [10, 10, 10]) };
    const light = { ...sample(108, 192, 1), rgba: picture(108, 192, () => [200, 200, 200]) };
    expect(oldLight([dark, light, light], { from: 0, to: 1 })[0]).toBeCloseTo(linear(200), 6);
    const full = { ...dark, cutout: new Uint8Array(108 * 192).fill(255) };
    near(oldLight([full], { from: 0, to: 1 }), [0.3, 0.3, 0.3]);
    near(oldLight([], { from: 0, to: 1 }), [0.3, 0.3, 0.3]);
  });
});

describe("the wall's light and tint", () => {
  const grey = (value: number): Light => [value, value, value];

  it("a grey old wall and a grey new one: 0.8 of the old light, and no colour", () => {
    const { tinted, plain, own } = wallGain(grey(0.3), grey(0.4));
    near([plain, own, ...tinted], [0.6, 0.4, 0.6, 0.6, 0.6]);
  });

  it("never under 0.40 and never over 2.2", () => {
    expect(wallGain(grey(0.02), grey(0.5)).plain).toBe(WALL.lightMin);
    expect(wallGain(grey(0.9), grey(0.05)).plain).toBe(WALL.lightMax);
    expect(wallGain(grey(0), grey(0)).plain).toBeCloseTo(0.8, 6);
  });

  it("the tint keeps the brightness and leans to the old wall's colour, by the script's formula", () => {
    // The old wall a little warm (chroma under 0.05), so the whole power of 0.8.
    const old: Light = [0.33, 0.3, 0.28];
    const fresh: Light = [0.3, 0.3, 0.4];
    expect(chroma(old)).toBeLessThan(WALL.greyTo);
    const { tinted, plain, own } = wallGain(old, fresh);
    const raw = old.map((value, c) => (value / brightness(old) / ((fresh[c] ?? 0) / own)) ** 0.8) as unknown as Light;
    near(tinted, raw.map((value) => (value / brightness(raw)) * plain));
    // A wall of the new one's own colour is, after it, as bright as asked.
    expect(brightness(tinted)).toBeCloseTo(plain, 6);
  });

  it("a painted wall's colour is not the light's: the power falls from 0.8 to 0.2", () => {
    expect(tintPower(grey(0.3))).toBeCloseTo(0.8, 6);
    expect(tintPower([0.05, 0.12, 0.6])).toBeCloseTo(0.2, 6);
    const between: Light = [0.42, 0.26, 0.16];
    expect(chroma(between)).toBeGreaterThan(WALL.greyTo);
    expect(chroma(between)).toBeLessThan(WALL.colourFrom);
    expect(tintPower(between)).toBeCloseTo(0.8 - (0.6 * (chroma(between) - 0.05)) / 0.04, 6);
  });

  it.each<[string, Light, number]>([
    ["clip 1, a wall in lamp light", [0.805, 0.548, 0.41], 0.8],
    ["clip 2", [0.599, 0.56, 0.5], 0.8],
    ["clip 6, dark and warm", [0.049, 0.037, 0.024], 0.8],
    ["clip 8, a little blue", [0.5, 0.505, 0.523], 0.8],
    ["clip 9, a bright wall a little green", [0.812, 0.883, 0.851], 0.8],
    ["clip 7, dark leaves: they are not the light (D-1219)", [0.062, 0.062, 0.043], 0.37],
    ["clip 4, a red wall: as set by hand (D-1221)", [0.154, 0.027, 0.019], 0.2],
  ])("the power of %s", (_, old, power) => {
    expect(tintPower(old)).toBeCloseTo(power, 1);
  });

  it("a strongly coloured, warm wall is dark paint: the new one is not under 0.60 then, as set by hand for clip 4 (D-1221)", () => {
    expect(lightLeast(grey(0.02))).toBeCloseTo(WALL.lightMin, 6);
    expect(lightLeast([0.049, 0.037, 0.024])).toBeCloseTo(WALL.lightMin, 6);
    expect(lightLeast([0.154, 0.027, 0.019])).toBeCloseTo(WALL.lightMinPainted, 6);
    // Dark leaves are cold: they stay as the founder saw them.
    expect(lightLeast([0.062, 0.062, 0.043])).toBe(WALL.lightMin);
    expect(wallGain([0.154, 0.027, 0.019], grey(0.4)).plain).toBeCloseTo(WALL.lightMinPainted, 6);
  });

  it("the chroma is OKLCH's: pure red's is 0.2577, a grey's is none", () => {
    expect(chroma([1, 0, 0])).toBeCloseTo(0.2577, 3);
    expect(chroma(grey(0.5))).toBeLessThan(1e-4);
  });
});

describe("the wall goes with the camera", () => {
  it("0.8 of the room's shift as the short shows it, never over 14 pixels of the short", () => {
    const place = { s: 1.25, cx: 0, foot: 0 };
    expect(wallMove([4, -2], place, BAKED)).toEqual({ x: 4, y: -2 });
    expect(wallMove([40, -40], place, BAKED)).toEqual({ x: 14, y: -14 });
    near(Object.values(wallMove([4, -40], place, SMALLER)), [4 * SMALLER.scale, -14 * SMALLER.scale]);
  });
});

describe("the grain", () => {
  const { tile, at } = grain();
  const n = GRAIN.tile;
  const value = (x: number, y: number): number => ((tile[(y % n) * n + (x % n)] ?? 0) - 128) / GRAIN.steps;

  it("drawn twice as large it deviates by 1.6 of 255, around nothing", () => {
    let [sum, squares] = [0, 0];
    for (let i = 0; i < n * n; i += 1) {
      const [x, y] = [i % n, Math.floor(i / n)];
      const drawn = 0.5625 * value(x, y) + 0.1875 * (value(x + 1, y) + value(x, y + 1)) + 0.0625 * value(x + 1, y + 1);
      sum += drawn;
      squares += drawn * drawn;
    }
    expect(Math.sqrt(squares / (n * n))).toBeCloseTo(1.6, 2);
    expect(Math.abs(sum / (n * n))).toBeLessThan(0.05);
  });

  it("goes on over the square's edge as inside it, and is the same every time", () => {
    const step = (x: number): number => Array.from({ length: n }, (_, y) => (value(x + 1, y) - value(x, y)) ** 2).reduce((a, b) => a + b) / n;
    const inside = Array.from({ length: n - 1 }, (_, x) => step(x)).reduce((a, b) => a + b) / (n - 1);
    expect(step(n - 1) / inside).toBeGreaterThan(0.7);
    expect(step(n - 1) / inside).toBeLessThan(1.4);
    expect(grain()).toEqual({ tile, at });
  });

  it("eight pictures of it in turn, each from another place", () => {
    expect(new Set(at.map(({ x, y }) => `${String(x)} ${String(y)}`)).size).toBe(8);
  });
});
