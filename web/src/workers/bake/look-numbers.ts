// V6.11 (D-1185, §7.1, §7.3; P574): the approved look in numbers, and the small
// sums around it: where a pixel of the short lies in the recording, how a wall
// fills the picture, and how bright and which tint the new wall gets from the
// old one. Pure: no picture is drawn here. The reference is the script that made
// the version the founder approved (`look.py`, outside the repo).
//
// "Pixels of the short" are those of its 1080 x 1920. The baked picture is a
// little wider, and may be drawn a little smaller: its size and its scale are an
// argument of every function (D-1214).

import type { Light, Place } from "./bake-protocol";

export const SHORT = { w: 1080, h: 1920 } as const;

/** The baked picture: its sides, and its pixels per pixel of the short. Its middle column is the short's, and it holds the whole height. */
export type BakedSize = { w: number; h: number; scale: number };
/** D-1172; TE-89 may make it 1080 x 1904 at 1904 / 1920 (D-1214). */
export const BAKED: BakedSize = { w: 1088, h: 1920, scale: 1 };

// ── §7.1: the place, found by itself ─────────────────────────────────────────

export const PLACE = {
  /** The middle face is at least this high, in pixels of the short. */
  faceMin: 260,
  /** The lips' lowest point, `lipsBelow` of the face under the mouth, stands no lower than this row of the short. */
  lipsRow: 1126,
  lipsBelow: 0.07,
  /** For the lips, never more than this much over what the middle face needs. */
  lipsMost: 1.15,
  /** With a desk cut off: not under this much of what fills the width. */
  deskCover: 1.25,
  /** A wide recording is never smaller, and none is ever larger, than this much of 1080 over its height, or its short side. */
  wideMin: 1,
  most: 2,
  /** Without a stored face: a wide recording of 1080 rows has today's size, a tall one fills the width. */
  wideNoFace: 1.78,
  tallNoFace: 1,
  /** A desk: the cutout narrower than this share of the shoulders; the cut is so many rows above it; samples that must agree. */
  deskNarrow: 0.4,
  deskRows: 4,
  deskSamples: 3,
} as const;

// ── §7.3: the recipe ─────────────────────────────────────────────────────────

/** Linear light: a value of 0 to 1 to this power. */
export const POWER = 2.2;
export const WALL = {
  /** Filled with this much to spare, and blurred by so many pixels of the short. */
  spare: 1.03,
  blur: 4,
  /** The person's brightness to the wall's: the new wall's light is this much of the old one's, within limits. */
  light: 0.8,
  lightMin: 0.4,
  lightMax: 2.2,
  /** How far the wall takes the old one's colour: `tintGrey` up to a chroma of `greyTo`, `tintColour` from `colourFrom` on. */
  tintGrey: 0.8,
  tintColour: 0.2,
  greyTo: 0.04,
  colourFrom: 0.12,
  /** Lamps: over this much of the wall's own light the tint fades; over `rollFrom` the light rolls off. */
  lampFrom: 1.15,
  rollFrom: 0.7,
} as const;
/** Where the old wall is looked at: this far from the person (a cutout over `seen` of 255), in the upper part of the picture. */
export const ROOM = { away: 20, seen: 8, upper: 0.8, pixelsMin: 500, none: 0.3 } as const;
/** The edge: the room's colour nearby is taken out of it, and the faintest of it goes. */
export const EDGE = { room: 61, keep: 0.35, gateFrom: 0.03, gateTo: 0.18 } as const;
export const PERSON = { lift: 1.18, rollFrom: 0.8 } as const;
export const SHADOW = { share: 0.1, x: 18, y: 14, blur: 45 } as const;
export const WRAP = { share: 0.08, edge: 9, wall: 14 } as const;
/** The wall goes with the camera: this much of its shift, and never further. */
export const MOVE = { share: 0.8, most: 14 } as const;
/** Of 255, on the wall only; so many pictures of it in turn. */
export const GRAIN = { most: 1.6, blur: 0.8, pictures: 8 } as const;

// ── Where things lie ─────────────────────────────────────────────────────────

export type Point = { x: number; y: number };
/** `x`, `y`: where the baked picture's corner lies; `step`: pixels there for one baked pixel. Corners of pixels, not middles, are whole numbers. */
export type Window = Point & { step: number };

/** The recording under the baked picture, for a person who stands at `place`. */
export function recordingUnder(place: Place, { w, h, scale }: BakedSize): Window {
  const step = 1 / (place.s * scale);
  return { x: place.cx - (w / 2) * step, y: place.foot - h * step, step };
}

/** The wall under the baked picture: filled, with something to spare on every side, its middle in the middle. */
export function wallUnder(wall: { w: number; h: number }, { w, h }: BakedSize): Window {
  const step = Math.min(wall.w / w, wall.h / h) / WALL.spare;
  return { x: wall.w / 2 - (w / 2) * step, y: wall.h / 2 - (h / 2) * step, step };
}

/** The whole pixels of a picture of `size` that `under` can touch, with `more` on each side for the filter. */
export function touched(under: Window, { w, h }: BakedSize, size: { w: number; h: number }, more: number): { x: number; y: number; w: number; h: number } {
  const from = (at: number, most: number): number => Math.min(Math.max(Math.floor(at) - more, 0), most - 1);
  const to = (at: number, most: number): number => Math.max(Math.min(Math.ceil(at) + more, most), 1);
  const x = from(under.x, size.w);
  const y = from(under.y, size.h);
  return { x, y, w: Math.max(to(under.x + w * under.step, size.w) - x, 1), h: Math.max(to(under.y + h * under.step, size.h) - y, 1) };
}

// ── Light ────────────────────────────────────────────────────────────────────

const LINEAR = Float64Array.from({ length: 256 }, (_, value) => (value / 255) ** POWER);

/** The middle value of each colour, in linear light, of the pixels put in. */
function middles(): { put: (rgba: Uint8ClampedArray | Uint8Array, at: number) => void; count: () => number; light: () => Light } {
  const often = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)] as const;
  let count = 0;
  const middle = (of: Uint32Array): number => {
    // Of an even number the two in the middle, halved between.
    const [low, high] = [Math.floor((count - 1) / 2), Math.floor(count / 2)];
    let before = 0;
    let first: number | undefined;
    for (let value = 0; value < 256; value += 1) {
      before += of[value] ?? 0;
      if (first === undefined && before > low) {
        first = value;
      }
      if (before > high) {
        return ((LINEAR[first ?? value] ?? 0) + (LINEAR[value] ?? 0)) / 2;
      }
    }
    return 0;
  };
  return {
    put: (rgba, at) => {
      often.forEach((of, colour) => {
        const value = rgba[at + colour] ?? 0;
        of[value] = (of[value] ?? 0) + 1;
      });
      count += 1;
    },
    count: () => count,
    light: () => [middle(often[0]), middle(often[1]), middle(often[2])],
  };
}

/** The new wall's own light: the middle value inside `area`, whose shares are of the filled picture `rgba` (`w` x `h`). */
export function wallLight(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, area: readonly { x: number; y: number; w: number; h: number }[]): Light {
  const found = middles();
  for (const part of area) {
    for (let y = Math.floor(part.y * h); y < Math.min(Math.floor((part.y + part.h) * h), h); y += 1) {
      for (let x = Math.floor(part.x * w); x < Math.min(Math.floor((part.x + part.w) * w), w); x += 1) {
        found.put(rgba, (y * w + x) * 4);
      }
    }
  }
  return found.count() === 0 ? [ROOM.none, ROOM.none, ROOM.none] : found.light();
}

/** A sample of the recording, upright, at any size: its picture, and its cutout with one byte a pixel. */
export type RoomSample = { rgba: Uint8ClampedArray | Uint8Array; cutout: Uint8Array; w: number; h: number };

/**
 * The old wall's light and colour: the middle value of what is surely room in all the samples: far from the person, in
 * the upper part, and in the columns `from` to `to` (shares of the width) that the short shows.
 */
export function oldLight(samples: readonly RoomSample[], { from, to }: { from: number; to: number }): Light {
  const found = middles();
  let enough = 0;
  for (const { rgba, cutout, w, h } of samples) {
    const k = Math.min(w, h) / SHORT.w;
    const away = Math.round(ROOM.away * k);
    enough = ROOM.pixelsMin * k * k;
    // How many pixels of the person lie left of and above each place: a square around any pixel is then four reads.
    const sums = new Uint32Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y += 1) {
      let row = 0;
      for (let x = 0; x < w; x += 1) {
        row += (cutout[y * w + x] ?? 0) > ROOM.seen ? 1 : 0;
        sums[(y + 1) * (w + 1) + x + 1] = (sums[y * (w + 1) + x + 1] ?? 0) + row;
      }
    }
    const sum = (x: number, y: number): number => sums[Math.min(Math.max(y, 0), h) * (w + 1) + Math.min(Math.max(x, 0), w)] ?? 0;
    for (let y = 0; y < Math.floor(h * ROOM.upper); y += 1) {
      for (let x = Math.max(Math.floor(from * w), 0); x < Math.min(Math.ceil(to * w), w); x += 1) {
        const near = sum(x + away + 1, y + away + 1) - sum(x - away, y + away + 1) - sum(x + away + 1, y - away) + sum(x - away, y - away);
        if (near === 0) {
          found.put(rgba, (y * w + x) * 4);
        }
      }
    }
  }
  return found.count() === 0 || found.count() < enough ? [ROOM.none, ROOM.none, ROOM.none] : found.light();
}

/** How bright a linear colour is to the eye. */
export const brightness = ([r, g, b]: Light): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The chroma of a linear colour in OKLCH: 0 is grey. */
export function chroma([r, g, b]: Light): number {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return Math.hypot(1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
}

/** How strongly the wall takes the old one's colour: a grey room's light is what it seems, a painted wall's is not. */
export function tintPower(old: Light): number {
  const far = Math.min(Math.max((chroma(old) - WALL.greyTo) / (WALL.colourFrom - WALL.greyTo), 0), 1);
  return WALL.tintGrey + (WALL.tintColour - WALL.tintGrey) * far;
}

/** What the wall is multiplied by: `tinted` in each colour, and `plain` where it is a lamp; `own`: the wall's own brightness. */
export type WallGain = { tinted: Light; plain: number; own: number };

/** From the old wall's light and the new one's, both linear. */
export function wallGain(old: Light, fresh: Light): WallGain {
  const least = ([r, g, b]: Light): Light => [Math.max(r, 1e-3), Math.max(g, 1e-3), Math.max(b, 1e-3)];
  const [from, to] = [least(old), least(fresh)];
  const [was, own] = [brightness(from), brightness(to)];
  const plain = Math.min(Math.max((was * WALL.light) / own, WALL.lightMin), WALL.lightMax);
  const power = tintPower(from);
  const tint = (c: 0 | 1 | 2): number => (from[c] / was / (to[c] / own)) ** power;
  const all: Light = [tint(0), tint(1), tint(2)];
  const k = plain / brightness(all);
  return { tinted: [all[0] * k, all[1] * k, all[2] * k], plain, own };
}
