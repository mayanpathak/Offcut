// V6.11 (P597; D-1199, D-1210): which seconds of the recording the opening title needs its person cut out of. Pure. Three
// clocks meet here and nowhere else: the short's own time, on which the title is shown; the clip's clock, which the cut map
// takes; and each part file's microseconds, which the worker reads. The worker copies `atMs` and never computes with it.

import type { TimeMap } from "../gen/domain";
import type { PartSpan, TitleAsk } from "../workers/bake/bake-protocol";
import type { ShortMedia } from "../workers/protocol";

/** How long the title is on screen at most (`HOOK_DUR_MS` of the scene; the test compares the two), and what is cut on each side of it: with a model, and without one (D-1199). */
export const TITLE_MS = 2_000;
export const MARGIN_MS = { own: 500, background: 1_500 } as const;
/** So many moments of the title are looked at when its place is searched for. */
const MOMENTS = 8;

type Stretch = { from: number; to: number };
/** A part of the short: where it begins on the clip's clock, and where its first millisecond lies in its file. */
type Read = { part: number; at: number; long: number; fileMs: number };

/** The parts one after the other, as the session plays them; `null` when a file is missing. */
function readsOf({ assembly, partFiles }: ShortMedia): Read[] | null {
  const reads: Read[] = [];
  let at = 0;
  for (const { src } of assembly.parts) {
    const part = partFiles.findIndex(({ covers }) => covers.start <= src.start && src.end <= covers.end);
    const file = partFiles[part];
    if (file === undefined) {
      return null;
    }
    const long = src.end - src.start;
    reads.push({ part, at, long, fileMs: src.start - file.starts_at });
    at += long;
  }
  return reads;
}

/** What the short shows before `shownMs`, on the clip's clock; `begins`: when each is shown first. */
function shownStretches(segments: TimeMap["segments"], shownMs: number): (Stretch & { begins: number; long: number })[] {
  const shown: (Stretch & { begins: number; long: number })[] = [];
  let begins = 0;
  for (const segment of segments) {
    const whole = segment.kind === "source" ? segment.src.end - segment.src.start : segment.dur;
    const long = Math.min(whole, shownMs - begins);
    if (long <= 0) {
      break;
    }
    const from: number = segment.kind === "source" ? segment.src.start : segment.at;
    shown.push({ from, to: segment.kind === "source" ? from + long : from, begins, long });
    begins += whole;
  }
  return shown;
}

/** Wider by `margin` on each side, inside the clip; those that then touch are one. */
function widened(stretches: readonly Stretch[], margin: number, end: number): Stretch[] {
  const wide: Stretch[] = [];
  for (const { from, to } of [...stretches].sort((a, b) => a.from - b.from)) {
    const next = { from: Math.max(from - margin, 0), to: Math.min(to + margin, end) };
    const last = wide.at(-1);
    if (last !== undefined && next.from <= last.to) {
      last.to = Math.max(last.to, next.to);
    } else {
      wide.push(next);
    }
  }
  return wide;
}

/**
 * The spans to cut, and the eight moments, for a title on screen for the short's first `shownMs`. `null`: no title, or none
 * of its seconds is in a part.
 */
export function titleSeconds({ timeMap, shownMs, marginMs, media }: { timeMap: TimeMap; shownMs: number; marginMs: number; media: ShortMedia }): TitleAsk | null {
  const reads = readsOf(media);
  const shown = shownStretches(timeMap.segments, shownMs);
  const last = reads?.at(-1);
  if (reads === null || last === undefined || shown.length === 0) {
    return null;
  }
  const spans: PartSpan[] = widened(shown, marginMs, last.at + last.long).flatMap(({ from, to }) =>
    reads.flatMap(({ part, at, long, fileMs }) => {
      const [first, end] = [Math.max(from, at), Math.min(to, at + long)];
      return first < end ? [{ part, fromUs: (first - at + fileMs) * 1000, toUs: (end - at + fileMs) * 1000 }] : [];
    }),
  );
  const total = shown.reduce((sum, { long }) => sum + long, 0);
  const moments = Array.from({ length: MOMENTS }, (_, i) => Math.floor(((i + 0.5) * total) / MOMENTS)).flatMap((t) => {
    const stretch = shown.find(({ begins, long }) => t < begins + long);
    if (stretch === undefined) {
      return [];
    }
    const atMs = Math.min(stretch.from + t - stretch.begins, stretch.to);
    const read = reads.find(({ at, long }) => atMs < at + long) ?? last;
    return [{ part: read.part, timeUs: (atMs - read.at + read.fileMs) * 1000, atMs }];
  });
  return spans.length === 0 ? null : { spans, moments };
}
