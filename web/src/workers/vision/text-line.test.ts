// V6.7 part T (P361, F3): the lines of letters in a picture's lower band, and a clip's cut above its
// burnt-in subtitles, as measured on the founder's PhonePe source (a line at 0.953 to 0.969 of the height).

import { describe, expect, it } from "vitest";

import { detectFrame } from "./face-detect";
import { TEXT_CUT_MIN, TEXT_MARGIN, type TextLine, textLines, textTop } from "./text-line";

// A 1920 x 1080 frame as the detector gets it: 640 x 360 in the top left of 640 x 384.
const FRAME = detectFrame(1920, 1080);
const W = FRAME.inW;

/** A grey picture; `marks(y, x)` lays black or white at a point, or leaves it. */
function picture(marks: (y: number, x: number) => number | undefined = () => undefined): { rgba: Uint8ClampedArray; frame: typeof FRAME } {
  const rgba = new Uint8ClampedArray(W * FRAME.inH * 4);
  for (let y = 0; y < FRAME.inH; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const v = marks(y, x) ?? 150;
      rgba.set([v, v, v, 255], (y * W + x) * 4);
    }
  }
  return { rgba, frame: FRAME };
}

/** Letters: black and white every two points, from `x0` to `x1`, on the rows `[top, bottom)`. */
const letters =
  (top: number, bottom: number, x0 = 200, x1 = 440) =>
  (y: number, x: number): number | undefined =>
    y >= top && y < bottom && x >= x0 && x < x1 ? (Math.floor(x / 2) % 2 === 0 ? 20 : 240) : undefined;

const SUBTITLE: TextLine = [343 / 360, 350 / 360];

describe("textLines", () => {
  it("finds the subtitle line of the PhonePe source, and nothing in a plain picture", () => {
    expect(textLines(picture(letters(343, 350)))).toEqual([SUBTITLE]);
    expect(textLines(picture())).toEqual([]);
  });

  it("reads the lower band only, and its middle only", () => {
    // Letters at a third of the height (a title), and letters at the frame's left edge.
    expect(textLines(picture(letters(120, 127)))).toEqual([]);
    expect(textLines(picture(letters(343, 350, 0, 60)))).toEqual([]);
  });

  it("a run too thin or too tall is no line: a hairline, a patterned shirt", () => {
    expect(textLines(picture(letters(343, 345)))).toEqual([]);
    expect(textLines(picture(letters(310, 360)))).toEqual([]);
  });

  it("two lines of a two-line subtitle are two lines", () => {
    const two = (y: number, x: number): number | undefined => letters(325, 332)(y, x) ?? letters(343, 350)(y, x);
    expect(textLines(picture(two))).toEqual([[325 / 360, 332 / 360], SUBTITLE]);
  });
});

describe("textTop", () => {
  const clip = (lined: number, of: number, line: TextLine = SUBTITLE): TextLine[][] =>
    Array.from({ length: of }, (_, i) => (i < lined ? [line] : []));

  it("a line at one height in most samples gives the cut just above it", () => {
    const cut = textTop(clip(12, 20));
    expect(cut).toBeCloseTo(343 / 360 - TEXT_MARGIN, 4);
    expect(cut).toBe(0.9368);
  });

  it("a line in fewer than three samples in ten is none: a lower third, a slide", () => {
    expect(textTop(clip(5, 20))).toBeUndefined();
    expect(textTop(clip(6, 20))).toBe(0.9368);
  });

  it("too few samples say nothing", () => {
    expect(textTop(clip(9, 9))).toBeUndefined();
  });

  it("a line too high is never cut above: the picture is enlarged by 15% at most", () => {
    expect(textTop(clip(20, 20, [0.86, 0.88]))).toBeUndefined();
    const cut = textTop(clip(20, 20, [0.89, 0.91]));
    expect(cut).toBeDefined();
    expect(cut ?? 0).toBeGreaterThanOrEqual(TEXT_CUT_MIN);
  });

  it("the band is the line's: a moving line's lower heights join it, a far line does not", () => {
    const moving: TextLine[][] = [...clip(8, 8), ...clip(6, 6, [345 / 360, 352 / 360]), ...clip(0, 6)];
    expect(textTop(moving)).toBe(0.9368);
    const far: TextLine[][] = [...clip(14, 14), ...clip(6, 6, [0.88, 0.9])];
    expect(textTop(far)).toBe(0.9368);
  });
});
