// V6.11 (D-1187, §7.2; P572): the camera's shift and its jumps on a drawn wall.
// The approved test's own numbers and a point tracker are compared from the kit.

import { describe, expect, it } from "vitest";

import { type Bits, blurred, emptyBits } from "./repair";
import { changedShare, followRoom, hasJumped, type Room, see, shiftBetween } from "./shift";

const W = 480;
const H = 270;
/** A wall with frames, a shelf and a slow fall of light, moved by `dx`, `dy`; `light` is added all over. */
function room(dx: number, dy: number, o: { person?: number; light?: number; bare?: boolean; grain?: number; other?: boolean } = {}): Room {
  const rgba = new Uint8ClampedArray(W * H * 4);
  const near: Bits = emptyBits(W, H);
  let seed = 11 + (o.grain ?? 0);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const [u, v] = [x - dx, y - dy];
      seed = (seed * 16_807) % 2_147_483_647;
      const grain = o.grain === undefined ? 0 : (seed / 2_147_483_647 - 0.5) * 6;
      const detail = o.bare === true ? 0 : 50 * Math.sin(u / 5) * Math.sin(v / 7) + (o.other === true ? 90 * Math.cos(u / 9) : 0);
      const at = y * W + x;
      const isPerson = o.person !== undefined && Math.abs(x - o.person) < 60 && y > 60;
      const grey = isPerson ? 20 + ((x * 7 + y * 3) % 90) : 100 + 0.1 * x + (o.light ?? 0) + detail + grain;
      rgba.set([grey, grey, grey, 255], at * 4);
      if (o.person !== undefined && Math.abs(x - o.person) < 67 && y > 53) {
        near.of[y * near.words + (x >> 5)] = (near.of[y * near.words + (x >> 5)] ?? 0) | (1 << (x & 31));
      }
    }
  }
  return { w: W, h: H, picture: blurred(rgba, W, H), near };
}
const from = see(room(0, 0, { person: 240 }));

describe("the camera's shift", () => {
  it.each([
    [0, 0],
    [1, 0],
    [-3, 2],
    [0.5, -0.5],
    [2.3, 1.7],
    [-7.6, 6.2],
    [9, -9],
  ])("%d, %d is found to a fifth of a pixel, the person moving the other way", (dx, dy) => {
    const got = shiftBetween(from, see(room(dx, dy, { person: 240 - 4 * dx, light: 6 })));
    expect([got, Math.abs((got?.x ?? 99) - dx) < 0.2, Math.abs((got?.y ?? 99) - dy) < 0.2]).toEqual([got, true, true]);
  });

  it("a bare wall does not follow its light or its grain", () => {
    const bare = see(room(0, 0, { bare: true, grain: 1, person: 240 }));
    for (let n = 2; n < 8; n += 1) {
      const got = shiftBetween(bare, see(room(0, 0, { bare: true, grain: n, person: 220 + n * 5, light: n * 3 })));
      expect(Math.hypot(got?.x ?? 99, got?.y ?? 99)).toBeLessThan(0.3);
    }
  });

  it("the wide search of the facts finds what the narrow one cannot", () => {
    const now = see(room(17, -5, { person: 240 }));
    const got = shiftBetween(from, now, 24);
    expect(Math.abs((got?.x ?? 99) - 17)).toBeLessThan(0.2);
    expect(Math.abs((got?.y ?? 99) + 5)).toBeLessThan(0.2);
  });

  it("no room to see: nothing is said, and the wall stays where it was", () => {
    const all = room(3, 0);
    all.near.of.fill(0xffffffff);
    expect(shiftBetween(from, see(all))).toBeNull();
    const follow = followRoom(4);
    follow.next(room(0, 0), true);
    const before = follow.next(room(2, 0), false);
    expect(follow.next(all, false)).toEqual(before);
  });

  it("over a part: smoothed by 0.6 and 0.4, in pixels of the recording, from zero again at a new scene", () => {
    const follow = followRoom(4);
    expect(follow.next(room(5, 5), false)).toEqual({ x: 0, y: 0 });
    const one = follow.next(room(7, 5), false);
    const two = follow.next(room(7, 5), false);
    expect(one.x).toBeCloseTo(2 * 4 * 0.4, 0);
    expect(two.x).toBeCloseTo(2 * 4 * 0.64, 0);
    expect(Math.abs(two.y)).toBeLessThan(0.3);
    expect(follow.next(room(-20, 9), true)).toEqual({ x: 0, y: 0 });
    expect(Math.abs(follow.next(room(-20, 9), false).x)).toBeLessThan(0.1);
  });
});

describe("a jump of the camera", () => {
  const before = room(0, 0, { person: 240 });
  it("another scene is one", () => {
    expect(hasJumped(before, room(40, 20, { other: true }).picture)).toBe(true);
  });
  it("a person who moves, a light that is switched on a little, and a small shift are none", () => {
    expect(hasJumped(before, room(0, 0, { person: 250 }).picture)).toBe(false);
    expect(hasJumped(before, room(0, 0, { person: 240, light: 30 }).picture)).toBe(false);
    expect(hasJumped(before, room(2, 1, { person: 240 }).picture)).toBe(false);
  });
  it("the share of a room that changed is asked at its shift", () => {
    const moved = room(8, 0, { person: 240 });
    expect(changedShare(before, moved.picture, { x: 8, y: 0 })).toBeLessThan(0.12);
    expect(changedShare(before, moved.picture)).toBeGreaterThan(changedShare(before, moved.picture, { x: 8, y: 0 }));
  });
});
