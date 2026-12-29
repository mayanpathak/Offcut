// V6.11 (D-1190, §7.5; P580): what a few samples say of a video: what a new
// background cannot be made of, and what may look weak in it. Pure. Whether the
// recording is a poor one is the page's to say (`usecases/poor-recording.ts`).

import type { FrameKey } from "../../gen/domain";
import type { Fact } from "./bake-protocol";
import { biggest, middleOf, rowWidths, seenBits, type SmallCutout } from "./place";
import { bigPatches, type Bits, isSet } from "./repair";
import { changedShare, misfit, type Room, see, type Seen, type Shift, shiftBetween } from "./shift";

/** Another person: a patch of this much of the first one, beside it and not over or under it, in so many samples. */
const SECOND = { share: 0.25, overMost: 0.5, samples: 2 } as const;
/** The head is cut off: the person touches the first row over this much of the width. */
const HEAD_CUT = { width: 0.12, samples: 3 } as const;
/** Nobody, or nothing but a person: the share of the picture they cover. */
const NOBODY = { least: 0.02, most: 0.9, samples: 4 } as const;
/** Far from the camera: they cover less than this, in a wide and in a tall picture. */
const FAR = { wide: 0.1, tall: 0.08 } as const;
/**
 * The camera moves: the room lies over this much of the width elsewhere (looked for a little further). Only a sure
 * answer counts: standing still fits badly, and the movement fits far better. A bare or a blurred wall fits anywhere.
 */
const MOVES = { over: 0.03, reach: 0.08, stillMisfit: 30, better: 0.4 } as const;
/** Another camera, or another room: this much of it differs, the movement taken out. */
const CHANGES_OVER = 0.35;

/** One sample: the cutter's small cutout, and the small picture with the person's place in it (`repair.ts`). */
export type FactSample = { cutout: SmallCutout; room: Room };

/** The columns that hold any of `bits`. */
function columns(bits: Bits): boolean[] {
  return Array.from({ length: bits.w }, (_, x) => {
    for (let y = 0; y < bits.h; y += 1) {
      if (isSet(bits, x, y)) {
        return true;
      }
    }
    return false;
  });
}

const areaOf = (bits: Bits): number => rowWidths(bits).reduce((sum, width) => sum + width, 0);
const without = (bits: Bits, less: Bits): Bits => ({ ...bits, of: bits.of.map((word, i) => word & ~(less.of[i] ?? 0)) });

/** Someone at a desk is often two patches, one above the other: their columns are the same. */
function hasSecondPerson(seen: Bits, first: Bits): boolean {
  const one = columns(first);
  let rest = without(bigPatches(seen, SECOND.share), first);
  for (let left = areaOf(rest); left > 0; left = areaOf(rest)) {
    const next = biggest(rest);
    const other = columns(next);
    const width = other.filter(Boolean).length;
    const over = other.filter((is, x) => is && one[x] === true).length;
    if (over < SECOND.overMost * width) {
      return true;
    }
    rest = without(rest, next);
  }
  return false;
}

/** Both rooms with both persons left out: where one of them was, the other picture shows something else. */
function bothOut(from: Room, now: Room): Room {
  return { ...from, near: { ...from.near, of: from.near.of.map((word, i) => word | (now.near.of[i] ?? 0)) } };
}

/** The movement between two samples, when it is sure that there is one. */
function sureShift(from: Seen, now: Seen, reach: number): Shift {
  const still = misfit(from, now);
  const shift = still > MOVES.stillMisfit ? shiftBetween(from, now, reach) : null;
  return shift !== null && misfit(from, now, shift) < MOVES.better * still ? shift : { x: 0, y: 0 };
}

type Told = { all: Bits; first: Bits; covers: number; top: number };
function tellOf(cutout: SmallCutout): Told {
  const all = seenBits(cutout);
  const first = biggest(all);
  return { all, first, covers: areaOf(all) / (cutout.w * cutout.h), top: (rowWidths(first)[0] ?? 0) / cutout.w };
}
const isNobody = ({ covers }: Told): boolean => covers < NOBODY.least || covers > NOBODY.most;
const isHeadCut = ({ top }: Told): boolean => top >= HEAD_CUT.width;

/** Whether this one sample alone shows what a whole short is refused for: it is no good as the still picture. */
export function isAgainst(cutout: SmallCutout): boolean {
  const told = tellOf(cutout);
  return isNobody(told) || isHeadCut(told) || hasSecondPerson(told.all, told.first);
}

export function findFacts(samples: readonly FactSample[], { keys, desk, isWide }: { keys: readonly Pick<FrameKey, "layout">[]; desk: boolean; isWide: boolean }): Fact[] {
  const facts = new Set<Fact>();
  const seen = samples.map(({ cutout }) => tellOf(cutout));
  const often = (is: (one: Told) => boolean): number => seen.filter(is).length;

  if (often(isNobody) >= NOBODY.samples) {
    facts.add("nobody");
  } else {
    if (often(isHeadCut) >= HEAD_CUT.samples) {
      facts.add("head_cut");
    }
    if ((middleOf(seen.map(({ covers }) => covers)) ?? 1) < (isWide ? FAR.wide : FAR.tall)) {
      facts.add("far");
    }
  }
  if (keys.some(({ layout }) => layout.kind === "split") || often(({ all, first }) => hasSecondPerson(all, first)) >= SECOND.samples) {
    facts.add("two_people");
  }
  if (desk) {
    facts.add("desk");
  }

  const first = samples[0]?.room;
  if (first !== undefined) {
    const from = see(first);
    for (const { room } of samples.slice(1)) {
      if (room.w !== first.w || room.h !== first.h) {
        facts.add("camera_changes");
        continue;
      }
      const shift = sureShift(from, see(room), Math.ceil(MOVES.reach * room.w));
      if (changedShare(bothOut(first, room), room.picture, shift) > CHANGES_OVER) {
        facts.add("camera_changes");
      } else if (Math.hypot(shift.x, shift.y) > MOVES.over * room.w) {
        facts.add("camera_moves");
      }
    }
  }
  return [...facts];
}
