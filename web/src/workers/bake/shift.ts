// V6.11 (D-1187, §7.2; P572): how far the room has moved in the picture since the
// part began, and whether the camera has cut to something else. Both are read
// from the clean-up's small pictures with the person left out. The new wall
// follows small movements; a big one is only a warning (§7.5).

import { type Bits, isSet } from "./repair";

/** The search for the wall's movement, in pixels of the small plane. */
const REACH = 9;
/** How much of the new measurement counts. */
const NEW = 0.4;
/** A jump: over this share of the room changed by more than this in one picture. */
const JUMP_SHARE = 0.3;
const JUMP_BY = 40;
/** Under this many looked-at pixels nothing can be said. */
const ROOM_MIN = 200;
/**
 * Only the wall's detail is compared: what a pixel differs from the room around it, this far each way. The light of a
 * room falls off slowly and changes when the person moves; on a bare wall it would be all there is to follow.
 */
const AROUND = { 1: 6, 4: 3 } as const;
/**
 * What the grain of a recording leaves between two pictures of the same wall (the square of about one step of 255). A
 * bare wall looks the same at every shift: without this the answer would follow the grain.
 */
const GRAIN = 1;

/** A small picture as `repair.ts` blurs it, and where the person is in it. */
export type Room = { w: number; h: number; picture: Uint32Array; near: Bits };
export type Shift = { x: number; y: number };

const green = (pixel: number): number => (pixel >> 8) & 0xff;

/** The detail of a room and which pixels can be compared, `by` times smaller on each side. */
type Detail = { w: number; h: number; detail: Float32Array; isRoom: Uint8Array };
function detailOf({ w: wide, h: high, picture, near }: Room, by: 1 | 4): Detail {
  const [w, h] = [Math.floor(wide / by), Math.floor(high / by)];
  const grey = new Float32Array(w * h);
  const isRoom = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 1) {
      let sum = 0;
      let room = 1;
      for (let v = y * by; v < (y + 1) * by; v += 1) {
        for (let u = x * by; u < (x + 1) * by; u += 1) {
          sum += green(picture[v * wide + u] ?? 0);
          room &= isSet(near, u, v) ? 0 : 1;
        }
      }
      grey[i] = sum / (by * by);
      isRoom[i] = room;
    }
  }
  return { w, h, ...lessAround(grey, isRoom, w, h, AROUND[by]) };
}

/**
 * Each pixel less the middle of the square around it. Only a square that is all room counts: one cut off by the picture's
 * edge or by the person would leave a mark that stands still, or goes with the person.
 */
function lessAround(grey: Float32Array, isRoom: Uint8Array, w: number, h: number, around: number): Pick<Detail, "detail" | "isRoom"> {
  const detail = new Float32Array(w * h);
  const isWhole = new Uint8Array(w * h);
  const all = (2 * around + 1) ** 2;
  // The sums of the rows around this one, per column, and how many pixels are in them.
  const sums = new Float64Array(w);
  const counts = new Int32Array(w);
  const row = (y: number, sign: 1 | -1): void => {
    if (y >= 0 && y < h) {
      for (let x = 0, i = y * w; x < w; x += 1, i += 1) {
        if (isRoom[i] === 1) {
          sums[x] = (sums[x] ?? 0) + sign * (grey[i] ?? 0);
          counts[x] = (counts[x] ?? 0) + sign;
        }
      }
    }
  };
  for (let y = 0; y < around; y += 1) {
    row(y, 1);
  }
  for (let y = 0; y < h; y += 1) {
    row(y + around, 1);
    row(y - around - 1, -1);
    let sum = 0;
    let count = 0;
    for (let x = 0; x < around; x += 1) {
      sum += sums[x] ?? 0;
      count += counts[x] ?? 0;
    }
    for (let x = 0, i = y * w; x < w; x += 1, i += 1) {
      if (x + around < w) {
        sum += sums[x + around] ?? 0;
        count += counts[x + around] ?? 0;
      }
      if (x > around) {
        sum -= sums[x - around - 1] ?? 0;
        count -= counts[x - around - 1] ?? 0;
      }
      if (count === all) {
        detail[i] = (grey[i] ?? 0) - sum / all;
        isWhole[i] = 1;
      }
    }
  }
  return { detail, isRoom: isWhole };
}

/** The mean square difference of the two rooms when `now` lies `dx`, `dy` further than `from`; every `skip`th pixel. */
function differs(from: Detail, now: Detail, dx: number, dy: number, skip: number): number {
  const { w, h } = from;
  let sum = 0;
  let count = 0;
  for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y += skip) {
    for (let x = Math.max(0, -dx); x < Math.min(w, w - dx); x += skip) {
      const i = y * w + x;
      const j = i + dy * w + dx;
      if (((from.isRoom[i] ?? 0) & (now.isRoom[j] ?? 0)) === 1) {
        const d = (from.detail[i] ?? 0) - (now.detail[j] ?? 0);
        sum += d * d;
        count += 1;
      }
    }
  }
  return count * skip * skip < ROOM_MIN ? Number.POSITIVE_INFINITY : sum / count;
}

type Found = { dx: number; dy: number; cost: number };
/** The best whole shift within `reach` of `around`; of two that are alike the smaller one. */
function search(from: Detail, now: Detail, around: Shift, reach: number, skip: number, limit: number): Found {
  let best: Found = { dx: 0, dy: 0, cost: Number.POSITIVE_INFINITY };
  for (let dy = Math.max(-limit, around.y - reach); dy <= Math.min(limit, around.y + reach); dy += 1) {
    for (let dx = Math.max(-limit, around.x - reach); dx <= Math.min(limit, around.x + reach); dx += 1) {
      const cost = differs(from, now, dx, dy, skip) + (GRAIN * Math.hypot(dx, dy)) / 4;
      if (cost < best.cost) {
        best = { dx, dy, cost };
      }
    }
  }
  return best;
}

/** Where the curve through three costs is lowest, from the middle one. */
function between(before: number, at: number, after: number): number {
  const curve = before - 2 * at + after;
  const off = (before - after) / 2 / (curve + GRAIN);
  return Number.isFinite(off) && curve > 0 ? Math.min(0.5, Math.max(-0.5, off)) : 0;
}

/** A room made ready to be compared, on a quarter of the size and whole. */
export type Seen = { small: Detail; whole: Detail };
export const see = (room: Room): Seen => ({ small: detailOf(room, 4), whole: detailOf(room, 1) });

/**
 * How far the room of `now` lies from `from`'s, within `reach` pixels on each axis: first on a quarter of the size, then
 * around that, then to a fraction. `null` when too little room is seen.
 */
export function shiftBetween(from: Seen, now: Seen, reach = REACH): Shift | null {
  const few = Math.ceil(reach / 4);
  const rough = search(from.small, now.small, { x: 0, y: 0 }, few, 1, few);
  if (!Number.isFinite(rough.cost)) {
    return null;
  }
  const { dx, dy, cost } = search(from.whole, now.whole, { x: rough.dx * 4, y: rough.dy * 4 }, 3, 4, reach);
  if (!Number.isFinite(cost)) {
    return null;
  }
  const at = (x: number, y: number): number => differs(from.whole, now.whole, dx + x, dy + y, 2);
  const middle = at(0, 0);
  return { x: dx + between(at(-1, 0), middle, at(1, 0)), y: dy + between(at(0, -1), middle, at(0, 1)) };
}

/** How badly the two rooms fit when `now` lies `moved` from `from`: nothing is a perfect fit, no limit when too little is seen. */
export const misfit = (from: Seen, now: Seen, moved: Shift = { x: 0, y: 0 }): number => differs(from.whole, now.whole, Math.round(moved.x), Math.round(moved.y), 2);

/** The share of the room that changed by more than `JUMP_BY` in any colour. `room`: where the person is not. */
export function changedShare(before: Room, picture: Uint32Array, moved: Shift = { x: 0, y: 0 }): number {
  const { w, h, near } = before;
  const [mx, my] = [Math.round(moved.x), Math.round(moved.y)];
  let room = 0;
  let changed = 0;
  for (let y = Math.max(0, -my); y < Math.min(h, h - my); y += 2) {
    for (let x = Math.max(0, -mx); x < Math.min(w, w - mx); x += 2) {
      if (!isSet(near, x, y)) {
        const a = before.picture[y * w + x] ?? 0;
        const b = picture[(y + my) * w + x + mx] ?? 0;
        room += 1;
        changed += [0, 8, 16].some((by) => Math.abs(((a >> by) & 0xff) - ((b >> by) & 0xff)) > JUMP_BY) ? 1 : 0;
      }
    }
  }
  return room * 4 < ROOM_MIN ? 0 : changed / room;
}

/** Whether `picture` shows another scene than the picture before it: the camera cut, and nobody told of it. */
export const hasJumped = (before: Room, picture: Uint32Array): boolean => changedShare(before, picture) > JUMP_SHARE;

/** The wall's movement over a part, picture by picture, in pixels of the recording (`scale` of them to one of the small plane). */
export function followRoom(scale: number): { next: (now: Room, isNewScene: boolean) => Shift } {
  let from: Seen | undefined;
  let last: Shift = { x: 0, y: 0 };
  return {
    next: (now, isNewScene) => {
      if (from === undefined || isNewScene) {
        from = see(now);
        last = { x: 0, y: 0 };
        return last;
      }
      const seen = shiftBetween(from, see(now));
      if (seen !== null) {
        last = { x: last.x * (1 - NEW) + seen.x * scale * NEW, y: last.y * (1 - NEW) + seen.y * scale * NEW };
      }
      return last;
    },
  };
}
