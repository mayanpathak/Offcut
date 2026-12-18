// V6.7 part T (P361, F3; the founder's B6-Q5: "crop above it"): text burnt into the source's lower band,
// read beside the vision pass from the picture each sample already holds, under the look only
// (`frameClipLook`). A line of letters is a thin run of pixel rows, each with many sharp changes of
// light along it; the source's own subtitles are such a line at one height in many of a clip's
// samples. Measured on the founder's sources (Entry 363): the PhonePe source's subtitles at 0.953 to
// 0.969 of the height, in 0.62 to 0.85 of a subtitled stretch's samples; at one height in at most
// 0.14 of the samples of 13 sources without them (slides, screens, lower thirds, talking heads).
// Numbers measured from the picture, kept in this worker; only the clip's one cut leaves it (INV-28).
import type { DetectFrame } from "./face-detect";

/** A frame scaled to the detector's picture (`sample-frames.ts` `Picture`). */
type Picture = { rgba: Uint8ClampedArray; frame: DetectFrame };

/** The band read: from this share of the picture's height to its bottom. */
export const TEXT_BAND_FROM = 0.85;
/** A point this much lighter or darker than the point to its right is a sharp change. */
export const TEXT_STEP_LUMA = 48;
/** A pixel row with this share of sharp changes, across the middle `TEXT_WIDTH` of the width, is lettered. */
export const TEXT_ROW_SHARE = 0.12;
/** The middle of the width a row is read across (subtitles are centred; a frame's edges are not read). */
export const TEXT_WIDTH = 0.8;
/** A line is a run of lettered rows this high, in shares of the height: thinner is noise, taller a pattern. */
export const TEXT_RUN_MIN = 0.008;
export const TEXT_RUN_MAX = 0.05;
/** The clip has a subtitle line when one height is in a line in this share of its samples. */
export const TEXT_LINE_SHARE = 0.3;
/** Fewer samples than this say nothing. */
export const TEXT_MIN_SAMPLES = 10;
/** The cut is this far above the line's top: its ascenders, its shadow and its accents are cut with it (0.008 left their tops showing). */
export const TEXT_MARGIN = 0.016;
/** No cut above this share of the height: the picture is never enlarged by more than 1 / 0.87 (15%). */
export const TEXT_CUT_MIN = 0.87;
/** The heights a clip's samples are counted at: shares of the height, `1 / TEXT_BINS` apart. */
const TEXT_BINS = 360;

/** One line of a picture: its top and its bottom, shares of the frame's height. */
export type TextLine = readonly [number, number];

/** The lines of letters in the lower band of `picture`, top to bottom. */
export function textLines(picture: Picture): TextLine[] {
  const { rgba, frame } = picture;
  const width = Math.max(1, Math.floor(frame.width * frame.scale));
  const height = Math.max(1, Math.floor(frame.height * frame.scale));
  const from = Math.ceil(height * TEXT_BAND_FROM);
  const x0 = Math.floor((width * (1 - TEXT_WIDTH)) / 2);
  const x1 = Math.min(width - 1, x0 + Math.floor(width * TEXT_WIDTH));
  const lumaAt = (p: number): number => 0.299 * (rgba[p] ?? 0) + 0.587 * (rgba[p + 1] ?? 0) + 0.114 * (rgba[p + 2] ?? 0);
  const lettered: boolean[] = [];
  for (let y = from; y < height; y += 1) {
    let changes = 0;
    let before = lumaAt((y * frame.inW + x0) * 4);
    for (let x = x0 + 1; x < x1; x += 1) {
      const here = lumaAt((y * frame.inW + x) * 4);
      if (Math.abs(Math.round(here) - Math.round(before)) >= TEXT_STEP_LUMA) {
        changes += 1;
      }
      before = here;
    }
    lettered.push(changes / Math.max(1, x1 - x0 - 1) >= TEXT_ROW_SHARE);
  }
  const lines: TextLine[] = [];
  for (let i = 0; i < lettered.length; ) {
    if (lettered[i] !== true) {
      i += 1;
      continue;
    }
    const start = i;
    while (lettered[i] === true) {
      i += 1;
    }
    const tall = (i - start) / height;
    if (tall >= TEXT_RUN_MIN && tall <= TEXT_RUN_MAX) {
      lines.push([(from + start) / height, (from + i) / height]);
    }
  }
  return lines;
}

/**
 * The clip's cut, a share of the source's height, from the lines of each of its samples: the top of the
 * height most often in a line, less `TEXT_MARGIN`, when that height is in a line in `TEXT_LINE_SHARE` of
 * the samples or more (the band it belongs to: every height near it in a line half as often or more).
 * `undefined` for no subtitle line, too few samples, or a line above `TEXT_CUT_MIN`.
 */
export function textTop(samples: readonly (readonly TextLine[])[]): number | undefined {
  if (samples.length < TEXT_MIN_SAMPLES) {
    return undefined;
  }
  const counts = new Array<number>(TEXT_BINS).fill(0);
  for (const lines of samples) {
    const held = new Set<number>();
    for (const [top, bottom] of lines) {
      for (let bin = Math.floor(top * TEXT_BINS); bin < Math.min(TEXT_BINS, Math.ceil(bottom * TEXT_BINS)); bin += 1) {
        held.add(bin);
      }
    }
    for (const bin of held) {
      counts[bin] = (counts[bin] ?? 0) + 1;
    }
  }
  const best = Math.max(...counts);
  if (best / samples.length < TEXT_LINE_SHARE) {
    return undefined;
  }
  const peak = counts.indexOf(best);
  let top = peak;
  while (top > 0 && (counts[top - 1] ?? 0) * 2 >= best) {
    top -= 1;
  }
  const cut = top / TEXT_BINS - TEXT_MARGIN;
  return cut >= TEXT_CUT_MIN ? Math.round(cut * 10_000) / 10_000 : undefined;
}
