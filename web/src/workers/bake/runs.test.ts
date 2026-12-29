// V6.11 (§6.3; P572): planes packed and unpacked, and every way such a file can be damaged.

import { describe, expect, it } from "vitest";

import { packPlane, packPlanes, type Planes, unpackPlane, unpackPlanes } from "./runs";

const W = 48;
const H = 27;
/** A drawn figure: an ellipse of 2 in a ring of 0, on a field of 1. */
function figure(n: number): Uint8Array {
  return Uint8Array.from({ length: W * H }, (_, i) => {
    const d = Math.hypot(((i % W) - 20 - n) / 10, (Math.floor(i / W) - 15) / 9);
    return d < 0.8 ? 2 : d < 1.2 ? 0 : 1;
  });
}
const planes = (files: string[] = []): Planes => ({
  width: W,
  height: H,
  files,
  frames: [0, 1, 2].map((n) => ({ part: n % 2, timeUs: n * 33_333.5, data: packPlane(figure(n)) })),
});

describe("grey planes, packed", () => {
  it.each<[string, Uint8Array]>([
    ["one value", new Uint8Array(500).fill(7)],
    ["every pixel another", Uint8Array.from({ length: 500 }, (_, i) => i % 251)],
    ["longer than a run can say", new Uint8Array(200_000).fill(1)],
    ["exactly as long as a run can say, then another", Uint8Array.from({ length: 65_536 }, (_, i) => (i === 65_535 ? 9 : 1))],
    ["a drawn figure", figure(0)],
    ["nothing", new Uint8Array(0)],
  ])("%s: the same out as in", (_, plane) => {
    const into = new Uint8Array(plane.length);
    expect(unpackPlane(packPlane(plane), into)).toBe(true);
    expect(into).toEqual(plane);
  });

  it("a figure takes a few hundred bytes", () => {
    expect(packPlane(figure(0)).length).toBeLessThan(400);
  });

  it("a plane that does not fill its size exactly is none", () => {
    const data = packPlane(figure(0));
    expect(unpackPlane(data, new Uint8Array(W * H - 1))).toBe(false);
    expect(unpackPlane(data, new Uint8Array(W * H + 1))).toBe(false);
    expect(unpackPlane(data.subarray(0, data.length - 1), new Uint8Array(W * H))).toBe(false);
    expect(unpackPlane(Uint8Array.of(1, 0, 0), new Uint8Array(0))).toBe(false);
  });
});

describe("the file", () => {
  it.each([[[]], [["clips/a/room/cut-best/0.mp4", "clips/ä/1.mp4"]]])("back as it was, with the files %j", (files) => {
    const back = unpackPlanes(packPlanes(planes(files)));
    expect(back).toEqual(planes(files));
  });

  it("read from the middle of a longer buffer", () => {
    const file = packPlanes(planes());
    const longer = new Uint8Array(file.length + 7);
    longer.set(file, 5);
    expect(unpackPlanes(longer.subarray(5, 5 + file.length))).toEqual(planes());
  });

  it("cut short anywhere, or longer than it says: null", () => {
    const file = packPlanes(planes(["a/b.mp4"]));
    for (let n = 0; n < file.length; n += 1) {
      expect(unpackPlanes(file.subarray(0, n))).toBeNull();
    }
    expect(unpackPlanes(Uint8Array.from([...file, 0]))).toBeNull();
  });

  it("any one byte of the head or of a count changed: null, or a file of the same shape; never a throw", () => {
    const file = packPlanes(planes(["a/b.mp4"]));
    for (let at = 0; at < file.length; at += 1) {
      for (const to of [0, 1, 0x7f, 0xff]) {
        const hurt = file.slice();
        hurt[at] = to;
        const back = unpackPlanes(hurt);
        if (back !== null) {
          expect([back.frames.length, back.width * back.height, back.files.length]).toEqual([3, W * H, 1]);
        }
      }
    }
  });

  it("sizes no real file has: null, and at once", () => {
    const head = (count: number, w: number, h: number, files: number): Uint8Array => {
      const out = new Uint8Array(20);
      out.set([0x4f, 0x46, 0x52, 0x31]);
      [count, w, h, files].forEach((n, i) => new DataView(out.buffer).setUint32(4 + i * 4, n, true));
      return out;
    };
    expect(unpackPlanes(head(0, W, H, 0))).toEqual({ width: W, height: H, files: [], frames: [] });
    for (const hurt of [head(0, 0, H, 0), head(0, 0xffffffff, 0xffffffff, 0), head(0xffffffff, W, H, 0), head(0, W, H, 0xffffffff), head(1, W, H, 0)]) {
      expect(unpackPlanes(hurt)).toBeNull();
    }
  });
});
