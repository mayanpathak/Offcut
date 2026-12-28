// V6.11 (D-1175, §7.1; P580): the automatic place, row by row, on drawn cutouts.
// The founder's and the strangers' clips are measured from the kit (TE-90).

import { describe, expect, it } from "vitest";

import { hairRowOf } from "./look-numbers";
import { findPlace, type PlaceAsk, type SmallCutout } from "./place";

type Box = [x: number, y: number, w: number, h: number];
/** A cutout of `w` × `h` with these boxes in it. */
function cutout(w: number, h: number, boxes: readonly Box[], of = 255): SmallCutout {
  const data = new Uint8Array(w * h);
  for (const [x, y, wide, high] of boxes) {
    for (let v = y; v < Math.min(y + high, h); v += 1) {
      data.fill(of, v * w + x, v * w + Math.min(x + wide, w));
    }
  }
  return { w, h, data };
}
/** A head on shoulders that reach the last row, about column `x` of a wide small plane. */
const sitting = (x = 240): SmallCutout => cutout(480, 270, [[x - 20, 60, 40, 60], [x - 60, 120, 120, 150]]);
const six = (one: SmallCutout): SmallCutout[] => Array.from({ length: 6 }, () => one);
/** A key whose eyes, mouth and height are these rows of a recording of `high` rows. */
const key = (eyes: number, mouth: number, face: number, cx = 0.5, high = 1080) => ({ cx, zone: { eyes_y: eyes / high, mouth_y: mouth / high, height: face / high } });
const WIDE: Omit<PlaceAsk, "keys"> = { width: 1920, height: 1080, cutouts: six(sitting()) };
const TALL: Omit<PlaceAsk, "keys"> = { width: 1080, height: 1920, cutouts: six(cutout(270, 480, [[100, 100, 70, 100], [40, 200, 190, 280]])) };
/** Where a row of the recording lies in the short. */
const rowOf = (row: number, { s, foot }: { s: number; foot: number }): number => 1920 - (foot - row) * s;

describe("how big the person stands", () => {
  it("every face of the short has its lips at row 1,126 or above", () => {
    const keys = [key(300, 360, 400), key(310, 372, 400), key(305, 365, 400)];
    const { place } = findPlace({ ...WIDE, keys });
    expect(rowOf(372 + 0.07 * 400, place)).toBeCloseTo(1126, 6);
    expect(place.foot).toBe(1080);
  });

  it("one deep nod does not make the whole short bigger than 1.15 times what the middle face needs", () => {
    const calm = Array.from({ length: 9 }, () => key(300, 360, 400));
    const middle = 794 / (1080 - 360 - 28);
    expect(findPlace({ ...WIDE, keys: calm }).place.s).toBeCloseTo(middle, 6);
    expect(findPlace({ ...WIDE, keys: [...calm, key(500, 600, 400)] }).place.s).toBeCloseTo(1.15 * middle, 6);
    // So deep that its lips lie under the foot: no size would do.
    expect(findPlace({ ...WIDE, keys: [...calm, key(900, 1070, 400)] }).place.s).toBeCloseTo(1.15 * middle, 6);
  });

  it("a close face is not enlarged past 825 pixels for the captions, and one that is higher as it is stays so", () => {
    // The founder's own room: a face of 371 of 720 rows, the mouth low in the picture.
    const own = { width: 1280, height: 720, cutouts: six(sitting()) };
    expect(findPlace({ ...own, keys: [key(300, 440, 371, 0.5, 720)] }).place.s * 371).toBeCloseTo(825, 6);
    expect(findPlace({ ...own, keys: [key(200, 280, 371, 0.5, 720)] }).place.s * 371).toBeLessThan(825);
    // 900 rows of a tall recording: it fills the width, and nothing makes it smaller.
    expect(findPlace({ ...TALL, keys: [key(700, 1200, 900, 0.5, 1920)] }).place.s).toBe(1);
  });

  it("a small face is at least 260 pixels high, but no recording is enlarged past twice today's sharpness", () => {
    expect(findPlace({ ...WIDE, keys: [key(200, 230, 200)] }).place.s).toBeCloseTo(1.3, 6);
    expect(findPlace({ ...WIDE, keys: [key(200, 210, 100)] }).place.s).toBe(2);
    expect(findPlace({ ...TALL, keys: [key(200, 210, 100, 0.5, 1920)] }).place.s).toBe(2);
  });

  it("the picture always fills the short's width, and a wide one its own height", () => {
    expect(findPlace({ ...WIDE, keys: [key(100, 140, 700)] }).place.s).toBe(1);
    expect(findPlace({ ...WIDE, width: 1280, height: 720, keys: [key(60, 90, 460, 0.5, 720)] }).place.s).toBe(1.5);
    expect(findPlace({ ...TALL, width: 720, height: 1280, keys: [key(300, 400, 500, 0.5, 1280)] }).place.s).toBe(1.5);
  });

  it("without a face: today's framing", () => {
    expect(findPlace({ ...WIDE, keys: [] }).place).toEqual({ s: 1.78, cx: 960, foot: 1080 });
    expect(findPlace({ ...WIDE, keys: [{ cx: 0.2, zone: null }] }).place).toEqual({ s: 1.78, cx: 960, foot: 1080 });
    expect(findPlace({ ...TALL, keys: [] }).place).toEqual({ s: 1, cx: 540, foot: 1920 });
  });
});

describe("a head too low for captions under it (D-1226)", () => {
  /** The founder's webcam: hair from `top` of 720 rows, a head of 420 columns, a neck, the shoulders at the edge. */
  const near = (top: number, wide = 420): SmallCutout => {
    const row = (rows: number): number => Math.round(rows / 5);
    return cutout(256, 144, [[128 - row(wide / 2), row(top), row(wide), row(460)], [128 - 30, row(top + 460), 60, 144], [40, row(650), 176, 144]]);
  };
  const own = { width: 1280, height: 720 };
  const LOW = key(300, 510, 379, 0.5, 720);

  it("the hair begins at row 820, and the head goes with the place", () => {
    const { place } = findPlace({ ...own, keys: [LOW], cutouts: six(near(50)) });
    expect(place.s).toBeCloseTo(1100 / 670, 6);
    expect(place.head).toEqual({ top: 50, eyes: 300, mouth: 510, face: 379 });
    expect(hairRowOf(place)).toBeCloseTo(820, 6);
    // Made so large by hand that no wall is left above the hair: today's rule again.
    expect(hairRowOf({ ...place, s: 2.6 })).toBeUndefined();
  });

  it("one deep lean of six is not the short; of the others the highest hair counts", () => {
    const { place } = findPlace({ ...own, keys: [LOW], cutouts: [near(5), near(40), near(60), near(60), near(60), near(60)] });
    expect(place.head?.top).toBe(40);
    expect(rowOf(60, place)).toBeCloseTo(820, 6);
    expect(hairRowOf(place)).toBeLessThan(820);
  });

  it("without a stored face the cutout's head is the face", () => {
    const { place } = findPlace({ ...own, keys: [{ cx: 0.5, zone: null }], cutouts: six(near(50)) });
    expect(place.head).toEqual({ top: 50, eyes: expect.closeTo(344, 6) as number, mouth: expect.closeTo(533, 6) as number, face: expect.closeTo(365.4, 6) as number });
    expect(hairRowOf(place)).toBeCloseTo(820, 6);
  });

  it("a head that is high enough stays as large as the lips' rule makes it, with the captions under it", () => {
    const { place } = findPlace({ ...own, keys: [key(220, 280, 200, 0.5, 720)], cutouts: six(near(130, 200)) });
    expect(rowOf(280 + 0.07 * 200, place)).toBeCloseTo(1126, 6);
    expect(hairRowOf(place)).toBeUndefined();
  });

  it("a head that the cutout does not show: the place of before, without one", () => {
    const melted = six(cutout(256, 144, [[100, 10, 56, 60], [60, 70, 136, 74]]));
    expect(findPlace({ ...own, keys: [LOW], cutouts: melted }).place).toEqual({ s: 825 / 379, cx: 640, foot: 720 });
  });
});

describe("the last row that is shown", () => {
  /** Shoulders of 120 columns, then 20 of an arm from row `edge` on, then the table's things: test clip 2's shape. */
  const atDesk = (edge: number, arm = 20): SmallCutout => cutout(270, 480, [[110, 100, 50, 60], [75, 160, 120, edge - 160], [120, edge, arm, 40], [90, edge + 40, 80, 400]]);

  it("the recording's own captions are cut off", () => {
    const { place, desk } = findPlace({ ...WIDE, keys: [], textTop: 0.8 });
    expect([place.foot, desk]).toEqual([864, false]);
    expect(findPlace({ ...WIDE, keys: [], textTop: 1 }).place.foot).toBe(1080);
  });

  it("a desk is cut off four rows above its edge, and what is left is enlarged to at least 1.25 of the width", () => {
    const found = findPlace({ ...TALL, keys: [], cutouts: six(atDesk(340)) });
    expect(found).toMatchObject({ place: { s: 1.25, foot: 1356 }, desk: true });
  });

  it("the middle of the samples that found one, and only when three of them did", () => {
    const some = (n: number): SmallCutout[] => [...[336, 340, 344].slice(0, n).map((edge) => atDesk(edge)), ...six(sitting()).slice(n)];
    expect(findPlace({ ...TALL, keys: [], cutouts: some(3) })).toMatchObject({ place: { foot: 1356 }, desk: true });
    expect(findPlace({ ...TALL, keys: [], cutouts: some(2) })).toMatchObject({ place: { foot: 1920 }, desk: false });
  });

  it("narrow is under 40 percent of the shoulders", () => {
    expect(findPlace({ ...TALL, keys: [], cutouts: six(atDesk(340, 47)) }).desk).toBe(true);
    expect(findPlace({ ...TALL, keys: [], cutouts: six(atDesk(340, 48)) }).desk).toBe(false);
  });

  it("captions over the desk's edge win, and nothing is said of the desk then", () => {
    expect(findPlace({ ...TALL, keys: [], cutouts: six(atDesk(340)), textTop: 0.5 })).toMatchObject({ place: { foot: 960 }, desk: false });
  });
});

describe("where the middle is", () => {
  it("a wide recording asks the stored path, a tall one, whose path stands still, the cutout between eyes and mouth", () => {
    expect(findPlace({ ...WIDE, keys: [key(300, 360, 400, 0.55), key(300, 360, 400, 0.6), key(300, 360, 400, 0.65), { cx: 0.1, zone: null }] }).place.cx).toBeCloseTo(1152, 6);
    // The head stands 20 columns left of the shoulders' middle.
    const left = cutout(270, 480, [[80, 100, 70, 100], [40, 200, 190, 280]]);
    const { s, cx } = findPlace({ ...TALL, keys: [key(500, 640, 200, 0.5, 1920)], cutouts: six(left) }).place;
    expect([s > 1.2, cx]).toEqual([true, 460]);
  });

  it("the short never shows more than the recording has at its sides", () => {
    const { s, cx } = findPlace({ ...WIDE, keys: [key(300, 360, 400, 0.02)] }).place;
    expect(cx).toBeCloseTo(540 / s, 6);
    expect(findPlace({ ...WIDE, keys: [key(300, 360, 400, 0.99)] }).place.cx).toBeCloseTo(1920 - 540 / s, 6);
  });

  it("nothing in the cutout: the middle of the picture", () => {
    expect(findPlace({ ...WIDE, keys: [], cutouts: six(cutout(480, 270, [])) }).place).toEqual({ s: 1.78, cx: 960, foot: 1080 });
  });
});
