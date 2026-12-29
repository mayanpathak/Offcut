// V6.11 (D-1190, §7.5; P580): each limit of the facts from both sides, on drawn
// planes. Test clip 5 (someone at a desk) as the boxes of its patches. The
// judged clips themselves are read from the kit (TE-90).

import { describe, expect, it } from "vitest";

import { type FactSample, findFacts } from "./facts";
import { blurred, emptyBits } from "./repair";

const [W, H] = [480, 270];
type Box = [x: number, y: number, w: number, h: number];
type Wall = { dx?: number; dy?: number; bare?: boolean; other?: number; w?: number };

/** One wall for many samples: drawing one costs more than reading it. */
const walls = new Map<string, FactSample["room"]>();
function wall(o: Wall): FactSample["room"] {
  const as = JSON.stringify(o);
  const { dx = 0, dy = 0, bare = false, other = 0, w = W } = o;
  let found = walls.get(as);
  if (found === undefined) {
    const rgba = new Uint8ClampedArray(w * H * 4);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const [u, v] = [x - dx, y - dy];
        const detail = bare ? 0 : 50 * Math.sin(u / 5) * Math.sin(v / 7) * Math.cos(u / 61);
        // `other`: this share of the wall, from the left, is another one.
        const grey = 90 + 0.1 * u + detail + (x < other * w ? 80 : 0);
        rgba.set([grey, grey, grey, 255], (y * w + x) * 4);
      }
    }
    found = { w, h: H, picture: blurred(rgba, w, H), near: emptyBits(w, H) };
    walls.set(as, found);
  }
  return found;
}
function sample(boxes: readonly Box[], of: Wall = {}): FactSample {
  const data = new Uint8Array(W * H);
  for (const [x, y, wide, high] of boxes) {
    for (let v = y; v < Math.min(y + high, H); v += 1) {
      data.fill(255, v * W + x, v * W + Math.min(x + wide, W));
    }
  }
  return { cutout: { w: W, h: H, data }, room: wall(of) };
}
/** 120 × 200 of 129,600 pixels: 18.5%. */
const PERSON: Box = [180, 70, 120, 200];
const DEFAULTS = { keys: [], desk: false, isWide: true };
const facts = (samples: readonly FactSample[], o: Partial<Parameters<typeof findFacts>[1]> = {}): string[] => findFacts(samples, { ...DEFAULTS, ...o }).sort();
/** `n` samples like this, the rest of the six an ordinary one. */
const some = (n: number, boxes: readonly Box[], of?: Wall): FactSample[] => Array.from({ length: 6 }, (_, i) => (i >= 6 - n ? sample(boxes, of) : sample([PERSON])));

it("one person in a room that stands still: nothing to say", () => {
  expect(facts(some(6, [PERSON]))).toEqual([]);
});

describe("another person", () => {
  // The first is 24,000 pixels.
  const beside = (high: number): Box[] => [PERSON, [20, 100, 60, high]];
  it.each([
    ["a quarter of the first one's size", 2, beside(101), true],
    ["a little less", 2, beside(99), false],
    ["in one sample only", 1, beside(101), false],
  ])("%s", (_, n, boxes, is) => {
    expect(facts(some(n, boxes))).toEqual(is ? ["two_people"] : []);
  });

  it("its columns less than half over the first's", () => {
    const under = (x: number): Box[] => [[180, 0, 120, 150], [x, 160, 80, 100]];
    // 80 columns: 39 of them over the first's, then 41.
    expect(facts([sample(under(261)), sample(under(261))])).toContain("two_people");
    expect(facts([sample(under(259)), sample(under(259))])).not.toContain("two_people");
  });

  it("a third one is seen though the second lies under the first", () => {
    const three: Box[] = [[180, 40, 120, 130], [190, 180, 100, 90], [20, 150, 60, 90]];
    expect(facts([sample(three), sample(three)])).toContain("two_people");
  });

  it("the page's own path splits the picture", () => {
    const half = { x: 0, y: 0, w: 0.5, h: 1 };
    expect(facts(some(6, [PERSON]), { keys: [{ layout: { kind: "single" } }] })).toEqual([]);
    expect(facts(some(6, [PERSON]), { keys: [{ layout: { kind: "single" } }, { layout: { kind: "split", top: half, bottom: half } }] })).toEqual(["two_people"]);
  });

  it("someone at a desk, the head and chest over it and the arms on it, is one (test clip 5)", () => {
    const clip5: Box[][] = [
      [[222, 120, 65, 107], [221, 234, 105, 36]],
      [[216, 119, 64, 108], [218, 233, 94, 37]],
      [[202, 118, 72, 109], [220, 234, 89, 36]],
      [[215, 118, 68, 108], [212, 233, 92, 37]],
      [[219, 118, 66, 109], [213, 234, 95, 36]],
      [[216, 116, 66, 112], [229, 233, 83, 37]],
    ];
    expect(facts(clip5.map((boxes) => sample(boxes)), { desk: true })).toEqual(["desk", "far"]);
  });
});

describe("the head and the whole person", () => {
  it.each([
    [58, 3, true],
    [57, 3, false],
    [58, 2, false],
  ])("cut off: %d of 480 columns of the first row in %d samples", (wide, n, is) => {
    expect(facts(some(n, [[200, 0, wide, 40], [180, 40, 120, 230]]))).toEqual(is ? ["head_cut"] : []);
  });

  it.each([
    ["under 2%", [[200, 100, 50, 51]], 4, true],
    ["over 2%", [[200, 100, 51, 51]], 4, false],
    ["under 2% in three samples", [[200, 100, 50, 51]], 3, false],
    ["over 90%", [[0, 0, 433, 270]], 4, true],
    ["under 90%", [[0, 0, 431, 270]], 4, false],
  ] as [string, Box[], number, boolean][])("nobody: %s", (_, boxes, n, is) => {
    const said = facts(some(n, boxes));
    expect(said.includes("nobody")).toBe(is);
    // Where nobody is seen, nothing is said of a head or of how far they are.
    expect(is ? said : ["nobody"]).toEqual(["nobody"]);
  });

  it("far: under 10% of a wide picture, 8% of a tall one", () => {
    const covers = (columns: number): FactSample[] => some(6, [[200, 70, columns, 200]]);
    expect(facts(covers(64))).toEqual(["far"]);
    expect(facts(covers(65))).toEqual([]);
    expect(facts(covers(51), { isWide: false })).toEqual(["far"]);
    expect(facts(covers(52), { isWide: false })).toEqual([]);
  });

  it("a desk is what the place found", () => {
    expect(facts(some(6, [PERSON]), { desk: true })).toEqual(["desk"]);
  });
});

describe("the camera", () => {
  it.each([
    [16, 0, true],
    [13, 0, false],
    [-9, 12, true],
    [30, -10, true],
  ])("moves by %d, %d pixels of 480", (dx, dy, is) => {
    expect(facts(some(1, [PERSON], { dx, dy }))).toEqual(is ? ["camera_moves"] : []);
  });

  it("a bare wall is never said to move, whatever its light does", () => {
    const at = (dx: number): FactSample => sample([PERSON], { bare: true, dx });
    expect(facts([at(0), at(10), at(20), at(30)])).toEqual([]);
  });

  it("another room: over 35% of it is another colour", () => {
    expect(facts(some(1, [PERSON], { other: 0.4 }))).toEqual(["camera_changes"]);
    expect(facts(some(1, [PERSON], { other: 0.3 }))).toEqual([]);
  });

  it("another size of picture is another camera", () => {
    expect(facts([sample([PERSON]), sample([PERSON], { w: 152 })])).toEqual(["camera_changes"]);
  });
});
