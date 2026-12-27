// V6.11 (D-1186, §7.2; P572): the clean-up on drawn figures. First the two
// faults the script once had: a hand that sweeps over a wall must leave no
// trail, and a laptop the cutter sees through must close. The approved script's
// own planes on real clips are compared from the kit, on this computer (TE-89).

import { describe, expect, it } from "vitest";

import { bigPatches, type Bits, blurred, BLOCK, close, ellipse, emptyBits, INSIDE, isSet, LEAVE, LOOSE, openRepair, shrink, widen } from "./repair";

const W = 160;
const H = 90;
type Rgb = [number, number, number];
type Frame = { cutout: Uint8Array; picture: Uint8ClampedArray };
/** A wall, and on it boxes: each with its colour in the picture and its value in the cutout (`undefined`: the cutter does not see it). */
type Box = { x0: number; y0: number; x1: number; y1: number; colour?: Rgb; value?: number };
const WALL: Rgb = [90, 100, 110];
const SHIRT: Rgb = [200, 60, 40];
const SKIN: Rgb = [220, 170, 140];
/** The four bytes of a pixel in one number. */
const packed = ([r, g, b]: Rgb): number => (255 * 2 ** 24 + (b << 16) + (g << 8) + r) >>> 0;
function draw(boxes: readonly Box[], wall: Rgb = WALL): Frame {
  const cutout = new Uint8Array(W * H);
  const picture = new Uint8ClampedArray(W * H * 4);
  const pixels = new Uint32Array(picture.buffer);
  pixels.fill(packed(wall));
  for (const { x0, y0, x1, y1, colour, value } of boxes) {
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y += 1) {
      for (let x = Math.max(0, x0); x < Math.min(W, x1); x += 1) {
        const i = y * W + x;
        if (colour !== undefined) {
          pixels[i] = packed(colour);
        }
        if (value !== undefined) {
          cutout[i] = value;
        }
      }
    }
  }
  return { cutout, picture };
}
const BODY: Box = { x0: 60, y0: 20, x1: 110, y1: 90, colour: SHIRT, value: 255 };

function run(frames: readonly Frame[]): { planes: Uint8Array[]; most: number; outAt: number[] } {
  const planes: Uint8Array[] = [];
  const outAt: number[] = [];
  let most = 0;
  let n = 0;
  const repair = openRepair(W, H, (plane) => {
    planes.push(plane);
    outAt.push(n);
  });
  for (const { cutout, picture } of frames) {
    n += 1;
    repair.push(cutout, blurred(picture, W, H));
    most = Math.max(most, repair.held());
  }
  repair.end();
  expect(repair.held()).toBe(0);
  return { planes, most, outAt };
}
const at = (plane: Uint8Array | undefined, x: number, y: number): number => plane?.[y * W + x] ?? -1;
const frames = (count: number, of: (n: number) => readonly Box[]): Frame[] => Array.from({ length: count }, (_, n) => draw(of(n)));

describe("the two faults the script once had", () => {
  it("a hand that sweeps over the wall leaves no trail", () => {
    // Beside the body, across the wall and back, 6 pixels a frame.
    const hand = (n: number): number => (n < 30 || n >= 90 ? -40 : Math.round(5 + 40 * Math.abs(Math.sin((n - 30) / 7))));
    const { planes } = run(frames(150, (n) => [BODY, { x0: hand(n), y0: 40, x1: hand(n) + 14, y1: 56, colour: SKIN, value: 255 }]));
    planes.forEach((plane, n) => {
      for (let x = 0; x < 58; x += 1) {
        const isHand = x >= hand(n) - 1 && x < hand(n) + 15;
        if (at(plane, x, 48) === INSIDE && !isHand) {
          throw new Error(`frame ${String(n)}: solid at ${String(x)}, the hand is at ${String(hand(n))}`);
        }
      }
      expect(at(plane, 85, 60)).toBe(INSIDE);
    });
  });

  it("a hand that is gone leaves nothing solid, though the cutter goes on seeing it for some frames", () => {
    // Clip 5's hand (measured): gone within a frame, its cutout 200, 160, 128, 102 ... in the frames after it.
    const isThere = (n: number): boolean => n >= 30 && (n < 60 || n >= 100);
    const { planes } = run(
      frames(140, (n) => [BODY, isThere(n) ? { x0: 20, y0: 36, x1: 50, y1: 66, colour: SKIN, value: 255 } : { x0: 20, y0: 36, x1: 50, y1: 66, value: n < 60 ? 0 : 200 * 0.8 ** (n - 60) }]), // prettier-ignore
    );
    planes.forEach((plane, n) => {
      expect([n, at(plane, 35, 50) === INSIDE]).toEqual([n, isThere(n)]);
    });
  });

  it("a laptop before the body that the cutter sees through now and then is closed", () => {
    // A hole of a third of the body: seen solid for five frames, then not for twenty.
    const { planes } = run(frames(200, (n) => [BODY, { x0: 72, y0: 50, x1: 100, y1: 75, colour: [30, 30, 34], value: n % 25 < 5 ? 255 : 10 }]));
    planes.forEach((plane) => {
      expect(at(plane, 86, 62)).toBe(INSIDE);
    });
  });
});

describe("the clean-up", () => {
  it("a hole seen solid before and after closes; the same hole never seen solid stays", () => {
    const hole = (n: number, seen: boolean): Box => ({ x0: 75, y0: 40, x1: 95, y1: 60, value: seen && (n < 60 || n > 90) ? 255 : 0 });
    const closed = run(frames(150, (n) => [BODY, hole(n, true)])).planes;
    const open = run(frames(150, (n) => [BODY, hole(n, false)])).planes;
    expect(closed.map((p) => at(p, 85, 50))).toEqual(Array(150).fill(INSIDE));
    expect(open.map((p) => at(p, 85, 50))).toEqual(Array(150).fill(LOOSE));
  });

  it("what was solid is not held where the picture changed", () => {
    // The arm goes away at 60 and shows the wall: the cutter is right that nothing is there.
    const { planes } = run(frames(150, (n) => (n < 60 ? [BODY, { x0: 30, y0: 40, x1: 62, y1: 60, colour: SKIN, value: 255 }] : [BODY])));
    expect(at(planes[59], 45, 50)).toBe(INSIDE);
    expect(planes.slice(60).map((p) => at(p, 45, 50))).toEqual(Array(90).fill(LOOSE));
  });

  it("a gap between arm and body stays", () => {
    const { planes } = run(frames(130, () => [BODY, { x0: 25, y0: 30, x1: 40, y1: 90, colour: SKIN, value: 255 }, { x0: 40, y0: 30, x1: 62, y1: 40, colour: SKIN, value: 255 }]));
    planes.forEach((p) => expect(at(p, 50, 65)).not.toBe(INSIDE));
  });

  it("where the cutter sees a little and saw it solid once, the larger one counts (the 0.9 line)", () => {
    // The body's outer four pixels, solid only before and never after: the smaller of the two is what is seen now.
    const boxes = (value: number) => (n: number) => [BODY, { x0: 60, y0: 20, x1: 64, y1: 90, value: n < 70 ? 255 : value }];
    const sees = run(frames(200, boxes(8))).planes;
    const blind = run(frames(200, boxes(3))).planes;
    expect(sees.slice(70, 150).map((p) => at(p, 67, 60))).toEqual(Array(80).fill(INSIDE));
    expect(blind.slice(70, 150).map((p) => at(p, 67, 60))).toEqual(Array(80).fill(LEAVE));
  });

  it("a part's first 60 and last 24 frames take what one side in time saw (D-1222)", () => {
    const hole = (n: number): Box => ({ x0: 72, y0: 40, x1: 98, y1: 66, value: n >= 40 && n < 60 ? 255 : 0 });
    const got = run(frames(100, (n) => [BODY, hole(n)])).planes.map((p) => at(p, 85, 53) === INSIDE);
    expect(got.map((is, n) => (is ? n : -1)).filter((n) => n >= 0)).toEqual([...Array(60).keys(), ...Array.from({ length: 24 }, (_, i) => 76 + i)]);
    // Seen for the first time later than that, it is closed only from there on: the look ahead does not reach the start of time.
    const late = (n: number): Box => ({ x0: 72, y0: 40, x1: 98, y1: 66, value: n >= 90 ? 255 : 0 });
    const from = run(frames(200, (n) => [BODY, late(n)])).planes.map((p) => at(p, 85, 53) === INSIDE);
    expect([from[59], from[60], from[89], from[90]]).toEqual([true, false, false, true]);
  });

  it("a loose patch goes, a big second one stays, and the edge is left to the model", () => {
    const { planes } = run(frames(3, () => [BODY, { x0: 5, y0: 5, x1: 15, y1: 15, colour: SKIN, value: 255 }, { x0: 125, y0: 30, x1: 150, y1: 70, colour: SKIN, value: 255 }]));
    for (const p of planes) {
      expect(at(p, 10, 10)).toBe(LOOSE);
      expect(at(p, 137, 50)).toBe(INSIDE);
      // Two pixels inside and outside the body's edge nothing is said.
      expect([at(p, 62, 60), at(p, 58, 60)]).toEqual([LEAVE, LEAVE]);
      expect(at(p, 50, 60)).toBe(LOOSE);
    }
  });

  it("the picture's own edge does not eat the inside", () => {
    const { planes } = run(frames(2, () => [BODY]));
    expect(at(planes[0], 85, H - 1)).toBe(INSIDE);
  });

  it("nobody in the picture: no plane says anything is solid", () => {
    const { planes } = run(frames(3, () => []));
    planes.forEach((p) => expect(new Set(p)).toEqual(new Set([LOOSE])));
  });
});

describe("blocks", () => {
  it.each([1, 59, 60, 61, 119, 120, 121, 180, 250])("%d frames in, as many out, in order, at most 120 held", (count) => {
    // A mark that moves says which frame a plane belongs to.
    const { planes, most, outAt } = run(frames(count, (n) => [{ x0: 20 + (n % 60), y0: 20, x1: 60 + (n % 60), y1: 70, colour: SHIRT, value: 255 }]));
    expect(planes).toHaveLength(count);
    planes.forEach((p, n) => {
      const first = p.findIndex((v) => v !== LOOSE) % W;
      expect(Math.abs(p.subarray(45 * W, 46 * W).findIndex((v) => v !== LOOSE) - (16 + (n % 60)))).toBeLessThanOrEqual(1);
      expect(first).toBeGreaterThan(0);
    });
    expect(most).toBeLessThan(2 * BLOCK);
    expect(outAt.slice(0, 60).every((n) => n === Math.min(count, 120))).toBe(true);
  });

  it("where a block ends nothing changes: the hold goes on over it", () => {
    const hole = (n: number): Box => ({ x0: 72, y0: 40, x1: 98, y1: 66, value: n < 50 || n >= 75 ? 255 : 0 });
    const got = run(frames(200, (n) => [BODY, hole(n)])).planes;
    expect(got.map((p) => at(p, 85, 53))).toEqual(Array(200).fill(INSIDE));
  });
});

/** The same work a pixel at a time, as a check on the words. */
function slow(bits: Bits, shape: readonly number[], outside: boolean, all: boolean): string {
  const r = (shape.length - 1) / 2;
  let out = "";
  for (let y = 0; y < bits.h; y += 1) {
    for (let x = 0; x < bits.w; x += 1) {
      const seen: boolean[] = [];
      shape.forEach((reach, row) => {
        for (let dx = -reach; dx <= reach; dx += 1) {
          const [u, v] = [x + dx, y + row - r];
          seen.push(u < 0 || v < 0 || u >= bits.w || v >= bits.h ? outside : isSet(bits, u, v));
        }
      });
      out += (all ? seen.every(Boolean) : seen.some(Boolean)) ? "1" : "0";
    }
  }
  return out;
}
const text = (bits: Bits): string => Array.from({ length: bits.w * bits.h }, (_, i) => (isSet(bits, i % bits.w, Math.floor(i / bits.w)) ? "1" : "0")).join("");
function scattered(w: number, h: number, share: number): Bits {
  const bits = emptyBits(w, h);
  let seed = 7;
  for (let i = 0; i < w * h; i += 1) {
    seed = (seed * 16_807) % 2_147_483_647;
    if (seed / 2_147_483_647 < share) {
      const at_ = Math.floor(i / w) * bits.words + ((i % w) >> 5);
      bits.of[at_] = (bits.of[at_] ?? 0) | (1 << (i % w & 31));
    }
  }
  return bits;
}

describe("black and white planes", () => {
  it("the ellipses are the script's", () => {
    expect(ellipse(9)).toEqual([0, 3, 3, 4, 4, 4, 3, 3, 0]);
    expect(ellipse(13)).toEqual([0, 3, 4, 5, 6, 6, 6, 6, 6, 5, 4, 3, 0]);
  });

  it.each([31, 32, 33, 70])("widened and shrunk %d wide as pixel by pixel", (w) => {
    for (const size of [9, 13] as const) {
      const few = scattered(w, 40, 0.01);
      const many = scattered(w, 40, 0.995);
      expect(text(widen(few, ellipse(size)))).toBe(slow(few, ellipse(size), false, false));
      expect(text(shrink(many, ellipse(size)))).toBe(slow(many, ellipse(size), true, true));
    }
    expect(text(close(emptyBits(w, 40), ellipse(9)))).not.toContain("1");
  });

  it("patches are joined over corners, over words and from two sides, and the small ones go", () => {
    const rows = ["110000000000000000000000000000001100000000", "001000000000000000000000000000010000000001", "000100000000000000000000000000100000000000", "000011111111111111111111111111000000000100"];
    const bits = emptyBits(42, 4);
    rows.forEach((row, y) => [...row].forEach((c, x) => (bits.of[y * 2 + (x >> 5)] = (bits.of[y * 2 + (x >> 5)] ?? 0) | (Number(c) << (x & 31)))));
    const want = rows.map((row, y) => (y === 1 ? row.slice(0, 41) + "0" : y === 3 ? row.slice(0, 39) + "000" : row)).join("");
    expect(text(bigPatches(bits, 0.08))).toBe(want);
    expect(text(bigPatches(emptyBits(42, 4), 0.08))).not.toContain("1");
  });

  it("the blur keeps a flat picture, keeps its colours apart and is the same both ways", () => {
    const flat = new Uint8ClampedArray(40 * 30 * 4).map((_, i) => [255, 0, 255, 255][i % 4] ?? 0);
    expect(new Set(blurred(flat, 40, 30))).toEqual(new Set([0xff00ff]));
    const dot = new Uint8ClampedArray(41 * 41 * 4);
    dot.set([255, 255, 255, 255], (20 * 41 + 20) * 4);
    const got = blurred(dot, 41, 41);
    const p = (x: number, y: number): number => (got[y * 41 + x] ?? 0) & 0xff;
    expect(p(20, 20)).toBe(18);
    expect([p(22, 20), p(18, 20), p(20, 22), p(20, 18)]).toEqual(Array(4).fill(p(22, 20)));
    expect([p(25, 20), p(20, 25)]).toEqual([0, 0]);
  });
});
