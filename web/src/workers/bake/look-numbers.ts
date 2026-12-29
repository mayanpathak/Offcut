// V6.11 (D-1185, §7.1, §7.3; P574): the approved look in numbers, and the small
// sums around it: where a pixel of the short lies in the recording, how a wall
// fills the picture, and how bright and which tint the new wall gets from the
// old one. Pure: no picture is drawn here. The reference is the script that made
// the version the founder approved (`look.py`, outside the repo).
//
// "Pixels of the short" are those of its 1080 x 1920. The baked picture is a
// little wider, and may be drawn a little smaller: its size and its scale are an
// argument of every function (D-1214).

import type { Head, Light, Place } from "./bake-protocol";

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
  /**
   * Nor so far that the middle face is higher than this, hair to chin (CP 1, D-1223): the founder sits close to a low camera, and
   * chose the smaller of two sizes, 824 of these pixels against 1,123. The captions may then stand on the hair, as today.
   */
  faceMost: 825,
  /**
   * CP 2 (D-1226): a face whose lips stay under `lipsRow` at that size has no room for captions under it. The person is
   * then only so large that the hair begins at this row of the short, and the captions stand on the wall above it;
   * not where the hair already begins above `hairLeast`.
   */
  hairRow: 820,
  hairLeast: 460,
  /** So far under that row a caption may still reach: over the tips of the hair at the strongest zoom, else a card finds no room above two lines. */
  hairTouch: 80,
  /** A head in the cutout: it ends where the cutout is narrower than this share of the widest row so far. */
  headNarrow: 0.82,
  /** Of a head without a stored face, in widths of the head (hair and all): the eyes and the mouth under its top, the face's height. */
  headEyes: 0.7,
  headMouth: 1.15,
  headFace: 0.87,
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

/** Whether the lips of this head stand too low for captions under them, once it is placed. */
export const isLow = ({ s, foot }: Place, { mouth, face }: Head): boolean => SHORT.h - (foot - mouth - PLACE.lipsBelow * face) * s > PLACE.lipsRow + 1;

/** The row of the short where the hair begins, when the captions have to go above it (D-1226); none when they do not, or no wall is left there. */
export function hairRowOf(place: Place): number | undefined {
  if (place.head === undefined || !isLow(place, place.head)) {
    return undefined;
  }
  const row = SHORT.h - (place.foot - place.head.top) * place.s;
  return row < PLACE.hairLeast ? undefined : row;
}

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
  /** The same for a strongly coloured, warm room (CP 1, D-1221): its paint is dark, its light is not. */
  lightMinPainted: 0.6,
  lightMax: 2.2,
  /** How far the wall takes the old one's colour: `tintGrey` up to a chroma of `greyTo`, `tintColour` from `colourFrom` on. */
  tintGrey: 0.8,
  tintColour: 0.2,
  greyTo: 0.05,
  colourFrom: 0.09,
  /** The same two for a colour that no lamp has (D-1219), as shares of its lightness: dark leaves are green long before their chroma says so. */
  coldGreyTo: 0.02,
  coldColourFrom: 0.06,
  /** Lamps: over this much of the wall's own light the tint fades; over `rollFrom` the light rolls off. */
  lampFrom: 1.15,
  rollFrom: 0.7,
} as const;
/** Where the old wall is looked at: this far from the person (a cutout over `seen` of 255), in the upper part of the picture. */
export const ROOM = { away: 20, seen: 8, upper: 0.8, pixelsMin: 500, none: 0.3 } as const;
/** The edge: the room's colour nearby is taken out of it, and the faintest of it goes. */
export const EDGE = {
  room: 61,
  keep: 0.35,
  gateFrom: 0.03,
  gateTo: 0.18,
  /**
   * CP 1's answer on dark hair from a dark wall (D-1220): what is only half the person and looks just like the room nearby
   * is the room. Alike up to a difference of `alikeTo` of 255 in every colour, the person's own from `ownFrom` on; it
   * counts below a cutout of `halfTo`, and not at all over `whole`.
   */
  alikeTo: 4,
  ownFrom: 28,
  halfTo: 0.85,
  whole: 0.98,
  /** What is darker than the room is covered at least so far, from a cutout of `darkTo` on, and not at all under `darkFrom`. */
  darkFrom: 0.05,
  darkTo: 0.25,
  /**
   * Both only where the room nearby is dark, but not black, by its brightness in linear light: whole from `dimRoom` to
   * `darkRoom`, nothing under `blackRoom` (only the camera's noise is left there) and over `lightRoom`.
   */
  blackRoom: 0.012,
  dimRoom: 0.025,
  darkRoom: 0.06,
  lightRoom: 0.18,
  /** And only where it has little colour, by its weakest colour over its strongest: before a red curtain dark hair is not lost. */
  colouredRoom: 0.2,
  plainRoom: 0.4,
} as const;
export const PERSON = { lift: 1.18, rollFrom: 0.8 } as const;
export const SHADOW = { share: 0.1, x: 18, y: 14, blur: 45 } as const;
export const WRAP = { share: 0.08, edge: 9, wall: 14 } as const;
/** The wall goes with the camera: this much of its shift, and never further. */
export const MOVE = { share: 0.8, most: 14 } as const;
/** Its middle deviation, of 255, on the wall only; so many pictures of it in turn. Its dots are two pixels of the short, blurred by `blur` of them. */
export const GRAIN = { of255: 1.6, blur: 0.8, pictures: 8, tile: 256, steps: 16 } as const;

/** The strengths of what can be left out, for a comparison step by step; the product has only `LOOK`. */
export type LookStrength = { edge: number; lift: number; shadow: number; wrap: number; grain: number };
export const LOOK: LookStrength = { edge: 1, lift: PERSON.lift, shadow: SHADOW.share, wrap: WRAP.share, grain: 1 };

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

/** How far the wall goes with the camera, in baked pixels: `shift` is the room's, in pixels of the recording. */
export function wallMove([x, y]: readonly [number, number], place: Place, { scale }: BakedSize): Point {
  const move = (by: number): number => Math.min(Math.max(by * place.s * MOVE.share, -MOVE.most), MOVE.most) * scale;
  return { x: move(x), y: move(y) };
}

// ── Grain ────────────────────────────────────────────────────────────────────

/**
 * One square of grain, `GRAIN.tile` on a side, that goes on without a seam: `steps` for one of 255, around 128. Drawn twice
 * as large with a smooth filter it deviates by `GRAIN.of255`. The same numbers every time. `at`: where each picture of it starts.
 */
export function grain(): { tile: Uint8Array<ArrayBuffer>; at: Point[] } {
  const { tile: n, blur, of255, steps, pictures } = GRAIN;
  let state = 0x9e3779b9;
  const chance = (): number => {
    // xorshift32
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) + 1) / 2 ** 32;
  };
  let field = Float64Array.from({ length: n * n }, () => Math.sqrt(-2 * Math.log(chance())) * Math.cos(2 * Math.PI * chance()));
  const far = Math.ceil(3 * blur);
  const weights = Array.from({ length: 2 * far + 1 }, (_, i) => Math.exp(-((i - far) ** 2) / (2 * blur * blur)));
  for (const step of [1, n]) {
    const before = field;
    field = before.map((_, i) => {
      const [x, y] = [i % n, Math.floor(i / n)];
      return weights.reduce((sum, weight, j) => {
        const by = j - far + n;
        return sum + weight * (before[step === 1 ? y * n + ((x + by) % n) : ((y + by) % n) * n + x] ?? 0);
      }, 0);
    });
  }
  // Drawn twice as large each value is a mix of its neighbours, and deviates less: that is measured, not the dots themselves.
  let squares = 0;
  for (let i = 0; i < n * n; i += 1) {
    const [x, y] = [i % n, Math.floor(i / n)];
    const at = (dx: number, dy: number): number => field[((y + dy) % n) * n + ((x + dx) % n)] ?? 0;
    squares += (0.5625 * at(0, 0) + 0.1875 * (at(1, 0) + at(0, 1)) + 0.0625 * at(1, 1)) ** 2;
  }
  const k = (of255 * steps) / Math.sqrt(squares / (n * n));
  const tile = Uint8Array.from(field, (value) => Math.min(Math.max(Math.round(128 + value * k), 0), 255));
  return { tile, at: Array.from({ length: pictures }, () => ({ x: Math.floor(chance() * n), y: Math.floor(chance() * n) })) };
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

/** A linear colour in OKLAB: its lightness, how red (under 0: green) and how yellow (under 0: blue) it is. */
function oklab([r, g, b]: Light): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** The chroma of a linear colour in OKLCH: 0 is grey. */
export function chroma(color: Light): number {
  const [, a, b] = oklab(color);
  return Math.hypot(a, b);
}

/**
 * How far a wall's colour is paint and not light: 0 for a grey one, 1 for a strongly coloured one. A warm colour may well
 * be the lamps'; one that leans to green is sooner leaves or paint, and is judged by its lightness too.
 */
function painted(old: Light): { far: number; isWarm: boolean } {
  const [lightness, red] = oklab(old);
  const isWarm = red > 0;
  const [colour, from, to] = isWarm ? [chroma(old), WALL.greyTo, WALL.colourFrom] : [chroma(old) / Math.max(lightness, 1e-3), WALL.coldGreyTo, WALL.coldColourFrom];
  return { far: Math.min(Math.max((colour - from) / (to - from), 0), 1), isWarm };
}

/** How strongly the wall takes the old one's colour: a grey room's light is what it seems, a painted wall's is not. */
export const tintPower = (old: Light): number => WALL.tintGrey + (WALL.tintColour - WALL.tintGrey) * painted(old).far;

/** The new wall is at least so bright, of its own light. */
export function lightLeast(old: Light): number {
  const { far, isWarm } = painted(old);
  return WALL.lightMin + (isWarm ? (WALL.lightMinPainted - WALL.lightMin) * far : 0);
}

/** What the wall is multiplied by: `tinted` in each colour, and `plain` where it is a lamp; `own`: the wall's own brightness. */
export type WallGain = { tinted: Light; plain: number; own: number };

/** From the old wall's light and the new one's, both linear. */
export function wallGain(old: Light, fresh: Light): WallGain {
  const least = ([r, g, b]: Light): Light => [Math.max(r, 1e-3), Math.max(g, 1e-3), Math.max(b, 1e-3)];
  const [from, to] = [least(old), least(fresh)];
  const [was, own] = [brightness(from), brightness(to)];
  const plain = Math.min(Math.max((was * WALL.light) / own, lightLeast(from)), WALL.lightMax);
  const power = tintPower(from);
  const tint = (c: 0 | 1 | 2): number => (from[c] / was / (to[c] / own)) ** power;
  const all: Light = [tint(0), tint(1), tint(2)];
  const k = plain / brightness(all);
  return { tinted: [all[0] * k, all[1] * k, all[2] * k], plain, own };
}
