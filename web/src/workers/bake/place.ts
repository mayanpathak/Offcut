// V6.11 (D-1175, §7.1; P580): where the person stands in the new room, found
// from the stored face and a few cutouts: as big as the captions need, never so
// big that a close face fills the picture, with a desk cut off at its edge. Pure.

import type { FrameKey } from "../../gen/domain";
import type { Place } from "./bake-protocol";
import { isLow, PLACE, SHORT } from "./look-numbers";
import { bigPatches, type Bits, isSet } from "./repair";

/** A small cutout as the cutter gave it, one byte a pixel, upright. */
export type SmallCutout = { w: number; h: number; data: Uint8Array };
/** A cutout over this is the person (0.3 of 255, as the clean-up's). */
const PERSON_OVER = 76;

/** What of a cutout is a person or a thing beside them; what is only a little seen is not. */
export function seenBits({ w, h, data }: SmallCutout): Bits {
  const words = Math.ceil(w / 32);
  const bits: Bits = { w, h, words, of: new Uint32Array(words * h) };
  for (let i = 0; i < w * h; i += 1) {
    if ((data[i] ?? 0) > PERSON_OVER) {
      const at = Math.floor(i / w) * words + ((i % w) >> 5);
      bits.of[at] = (bits.of[at] ?? 0) | (1 << (i % w & 31));
    }
  }
  return bits;
}

/** The biggest patch alone. */
export const biggest = (bits: Bits): Bits => bigPatches(bits, 0.999);

/** How many pixels of each row are set. */
export function rowWidths(bits: Bits): number[] {
  return Array.from({ length: bits.h }, (_, y) => {
    let count = 0;
    for (let x = 0; x < bits.w; x += 1) {
      count += isSet(bits, x, y) ? 1 : 0;
    }
    return count;
  });
}

export function middleOf(values: readonly number[]): number | undefined {
  const sorted = [...values].sort((a, b) => a - b);
  const high = sorted[Math.floor(sorted.length / 2)];
  const low = sorted[Math.floor((sorted.length - 1) / 2)];
  return high === undefined || low === undefined ? undefined : (low + high) / 2;
}

/**
 * The last row above a desk, as a share of the height: going down from the shoulders, the widest row of the biggest
 * patch, the one before the cutout gets narrow. None when it stays wide to the bottom.
 */
function deskRow(cutout: SmallCutout): number | undefined {
  const seen = seenBits(cutout);
  const patch = rowWidths(biggest(seen));
  const all = rowWidths(seen);
  const widest = Math.max(...patch);
  const shoulders = patch.indexOf(widest);
  if (widest === 0) {
    return undefined;
  }
  const narrow = all.findIndex((width, y) => y > shoulders && width < PLACE.deskNarrow * widest);
  return narrow < 0 ? undefined : narrow / cutout.h;
}

/** The middle of the biggest patch's pixels in the rows `from` to `to` (shares of the height), as a share of the width. */
function columnOf(cutout: SmallCutout, from: number, to: number): number | undefined {
  const patch = biggest(seenBits(cutout));
  let [sum, count] = [0, 0];
  for (let y = Math.max(Math.floor(from * patch.h), 0); y < Math.min(Math.ceil(to * patch.h), patch.h); y += 1) {
    for (let x = 0; x < patch.w; x += 1) {
      if (isSet(patch, x, y)) {
        sum += x + 0.5;
        count += 1;
      }
    }
  }
  return count === 0 ? undefined : sum / count / patch.w;
}

/**
 * The head of one cutout: its first row and its width, in shares of the height. Going down, the widest row before the
 * cutout gets narrow; none when it only gets wider (a hood, long hair, a head that melts into the shoulders).
 */
function headOf(cutout: SmallCutout): { top: number; width: number } | undefined {
  const widths = rowWidths(biggest(seenBits(cutout)));
  const top = widths.findIndex((width) => width > 0);
  let widest = 0;
  for (const width of widths.slice(Math.max(top, 0))) {
    if (width < PLACE.headNarrow * widest) {
      return { top: top / cutout.h, width: widest / cutout.h };
    }
    widest = Math.max(widest, width);
  }
  return undefined;
}

export type PlaceAsk = {
  /** The recording as it is shown. */
  width: number;
  height: number;
  /** The stored face path's keys inside the short. */
  keys: readonly Pick<FrameKey, "cx" | "zone">[];
  /** A share of the height: from here down lie the recording's own captions. */
  textTop?: number;
  cutouts: readonly SmallCutout[];
};
/** `desk`: the recording was cut above a desk (§7.5 says so). */
export type FoundPlace = { place: Place; desk: boolean };

/** §7.1, row by row. */
export function findPlace({ width, height, keys, textTop, cutouts }: PlaceAsk): FoundPlace {
  const isWide = width > height;
  const cover = SHORT.w / width;
  const faces = keys.flatMap(({ zone }) => (zone === null ? [] : [{ eyes: zone.eyes_y * height, mouth: zone.mouth_y * height, face: zone.height * height }]));

  // The foot: the last row of the recording that is shown.
  const bottom = Math.min(textTop ?? 1, 1) * height;
  const desks = cutouts.map(deskRow).filter((row) => row !== undefined);
  const edge = desks.length >= PLACE.deskSamples ? middleOf(desks) : undefined;
  const above = edge === undefined ? bottom : edge * height - PLACE.deskRows;
  const desk = above < bottom;
  const foot = Math.round(Math.max(Math.min(above, bottom), 1));

  // The head as the cutouts show it (D-1226). Of six tops the second highest: one deep lean is not the short.
  const heads = cutouts.map(headOf).filter((one) => one !== undefined);
  const tops = heads.map(({ top }) => top * height).sort((a, b) => a - b);
  const [top, wide] = heads.length * 2 > cutouts.length ? [tops[Math.min(1, tops.length - 1)], (middleOf(heads.map((one) => one.width)) ?? 0) * height] : [];
  if (faces.length === 0 && top !== undefined && wide !== undefined) {
    faces.push({ eyes: top + PLACE.headEyes * wide, mouth: top + PLACE.headMouth * wide, face: PLACE.headFace * wide });
  }

  const face = middleOf(faces.map((one) => one.face));
  const mouth = middleOf(faces.map((one) => one.mouth));
  const eyes = middleOf(faces.map((one) => one.eyes));
  let s: number;
  if (face === undefined || mouth === undefined || eyes === undefined || !(face > 0)) {
    s = isWide ? (PLACE.wideNoFace * SHORT.w) / height : PLACE.tallNoFace * cover;
  } else {
    // How large the person must be for the lips of a face to stand high enough; as large as you like when they lie under the foot.
    const forLips = (at: number, high: number): number => {
      const room = foot - at - PLACE.lipsBelow * high;
      return room > 0 ? (SHORT.h - PLACE.lipsRow) / room : Number.POSITIVE_INFINITY;
    };
    const every = Math.max(...faces.map((one) => forLips(one.mouth, one.face)));
    const lips = Math.min(every, PLACE.lipsMost * forLips(mouth, face), PLACE.faceMost / face);
    s = Math.max(PLACE.faceMin / face, lips);
  }
  const least = Math.max(cover, desk ? PLACE.deskCover * cover : 0, isWide ? (PLACE.wideMin * SHORT.w) / height : 0);
  // What fills the width comes before what would turn soft.
  const fitted = (size: number): number => Math.max(Math.min(Math.max(size, least), (PLACE.most * SHORT.w) / Math.min(width, height)), cover);
  s = fitted(s);
  const head = top === undefined || face === undefined || mouth === undefined || eyes === undefined || !(face > 0) ? undefined : { top, eyes, mouth, face };
  if (head !== undefined && isLow({ s, cx: 0, foot }, head) && foot > (middleOf(tops) ?? 0)) {
    s = Math.min(s, fitted((SHORT.h - PLACE.hairRow) / (foot - (middleOf(tops) ?? 0))));
  }

  // The path of a wide recording follows the head; a tall one's stands still in the middle, so the cutout is asked.
  const [from, to] = eyes === undefined || mouth === undefined ? [0, 1] : [eyes / height, mouth / height];
  const share = (isWide ? middleOf(keys.filter(({ zone }) => zone !== null).map(({ cx }) => cx)) : undefined) ?? middleOf(cutouts.map((one) => columnOf(one, from, to)).filter((x) => x !== undefined)) ?? 0.5;
  const half = SHORT.w / 2 / s;
  const cx = Math.min(Math.max(share * width, half), width - half);
  return { place: { s, cx, foot, ...(head === undefined ? {} : { head }) }, desk };
}
