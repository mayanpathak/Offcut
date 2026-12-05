// V6.5 (P287; v6.5implementation D-637, §14): what `vision-layouts.spec.ts` measures a Fit or a
// Split shot against. The stage's rectangles are those of `crates/offcut-scene/src/frame_layout.rs`
// (`fit`, `split`), worked out here from the same numbers: change one, change both. Pictures are
// read from the exported file and from the fixture with ffmpeg, as `helpers/vision.ts` `bandOf`.

import { execFileSync } from "node:child_process";

import { expect, type Page } from "@playwright/test";

import type { FrameKey, TimeMap } from "../../src/gen/domain";
import { timeMapOf } from "./cuts";
import type { FakePlan } from "./fake-api";
import { genFixture, opfsList, readIndexedDb } from "./fixtures";
import { openClipSignedIn } from "./long-windows";
import type { Rgba } from "./ssim";
import { type Stored, storedPath } from "./vision";

export type Box = { x: number; y: number; w: number; h: number };
/** A part of the source frame (display pixels) and where it is drawn (canvas pixels). */
export type Picture = { src: Box; dst: Box };
/** V6.5 (P288a): `cover`, the window's place on the screen painted over, on the canvas. */
export type Staged = { pictures: Picture[]; captions: Box; cover?: Box };

/** The canvas, and the export's frame: 1080 x 1920. */
export const CANVAS = { w: 1080, h: 1920 };
/** `safe_area.rs` and `placement.rs`. */
const SAFE = { x: 60, y: 250, w: 900, h: 1250 };
const CAPTION_BLOCK_HEIGHT = 280;
const CAPTION_BOTTOM = SAFE.y + SAFE.h - 56 - CAPTION_BLOCK_HEIGHT / 2;
/** `frame_layout.rs`. */
const STAGE_TOP = SAFE.y;
const FIT_GAP = 20;
const FIT_BOTTOM = CAPTION_BOTTOM - CAPTION_BLOCK_HEIGHT / 2 - FIT_GAP;
const SPLIT_BOTTOM = 1746;
const MAX_UPSCALE = 4;
const WINDOW_MIN = 405;

const band = (y: number, h: number): Box => ({ x: SAFE.x, y, w: SAFE.w, h });

/** `frame_layout.rs` `fit`: the whole frame resting on `FIT_BOTTOM`, the captions at Bottom. */
export function fitStage(fw: number, fh: number): Staged {
  const scale = Math.min(CANVAS.w / fw, (FIT_BOTTOM - STAGE_TOP) / fh);
  const [w, h] = [fw * scale, fh * scale];
  const dst = { x: (CANVAS.w - w) / 2, y: FIT_BOTTOM - h, w, h };
  return {
    pictures: [{ src: { x: 0, y: 0, w: fw, h: fh }, dst }],
    captions: band(FIT_BOTTOM + FIT_GAP, CAPTION_BLOCK_HEIGHT),
  };
}

/** `frame_layout.rs` `split`: the screen at the top, the captions under it, the speaker's window in the box under that. */
export function splitStage(
  fw: number,
  fh: number,
  top: Box,
  bottom: Box,
  cover?: Box,
): Staged {
  const part = (p: Box): Box => {
    const x = Math.min(Math.max(p.x * fw, 0), fw);
    const y = Math.min(Math.max(p.y * fh, 0), fh);
    return {
      x,
      y,
      w: Math.min(p.w * fw, fw - x),
      h: Math.min(p.h * fh, fh - y),
    };
  };
  const room = SPLIT_BOTTOM - STAGE_TOP - CAPTION_BLOCK_HEIGHT;
  const screen = part(top);
  const screenHeight = Math.min(
    Math.round((CANVAS.w * screen.h) / screen.w),
    room - WINDOW_MIN,
  );
  const screenScale = Math.min(CANVAS.w / screen.w, screenHeight / screen.h);
  const screenDst = {
    x: (CANVAS.w - screen.w * screenScale) / 2,
    y: STAGE_TOP,
    w: screen.w * screenScale,
    h: screen.h * screenScale,
  };
  const captions = band(STAGE_TOP + screenHeight, CAPTION_BLOCK_HEIGHT);
  const box = {
    x: 0,
    y: captions.y + captions.h,
    w: CANVAS.w,
    h: SPLIT_BOTTOM - (captions.y + captions.h),
  };
  // V6.5 (P288a): the window drawn whole, centred in the box, never widened past its part of the frame.
  const window = part(bottom);
  const scale = Math.min(box.w / window.w, box.h / window.h, MAX_UPSCALE);
  const windowDst = {
    x: box.x + (box.w - window.w * scale) / 2,
    y: box.y + (box.h - window.h * scale) / 2,
    w: window.w * scale,
    h: window.h * scale,
  };
  // The cover: its part of the frame, inside the screen's, mapped onto the screen's place.
  let painted: Box | undefined;
  if (cover !== undefined) {
    const c = part(cover);
    const left = Math.max(c.x, screen.x);
    const up = Math.max(c.y, screen.y);
    const right = Math.min(c.x + c.w, screen.x + screen.w);
    const down = Math.min(c.y + c.h, screen.y + screen.h);
    if (right > left && down > up) {
      painted = {
        x: screenDst.x + (left - screen.x) * screenScale,
        y: screenDst.y + (up - screen.y) * screenScale,
        w: (right - left) * screenScale,
        h: (down - up) * screenScale,
      };
    }
  }
  return {
    pictures: [
      { src: screen, dst: screenDst },
      { src: window, dst: windowDst },
    ],
    captions,
    ...(painted === undefined ? {} : { cover: painted }),
  };
}

/**
 * V6.5.1 (D-637 as changed): `staged` with each picture zoomed in by `scale` about the centre of its
 * part of the frame, its box unmoved, as a Fit or Split frame draws it at the scale the video of a
 * Single frame has then; the cover on the same part of the frame as the screen zooms. A Split's
 * window by `windowScale` (V651-A6: the plan's zoom is the speaker's alone).
 */
export function zoomedStage(
  staged: Staged,
  scale: number,
  windowScale = scale,
): Staged {
  const pictures = staged.pictures.map((picture, i) => ({
    ...picture,
    src: zoomedBox(picture.src, i === 0 ? scale : windowScale),
  }));
  const [was, now] = [staged.pictures[0], pictures[0]];
  let cover: Box | undefined;
  if (staged.cover !== undefined && was !== undefined && now !== undefined) {
    const c = staged.cover;
    const [sx, sy] = [was.src.w / was.dst.w, was.src.h / was.dst.h];
    const part = {
      x: was.src.x + (c.x - was.dst.x) * sx,
      y: was.src.y + (c.y - was.dst.y) * sy,
      w: c.w * sx,
      h: c.h * sy,
    };
    const left = Math.max(part.x, now.src.x);
    const up = Math.max(part.y, now.src.y);
    const right = Math.min(part.x + part.w, now.src.x + now.src.w);
    const down = Math.min(part.y + part.h, now.src.y + now.src.h);
    if (right > left && down > up) {
      const [kx, ky] = [now.dst.w / now.src.w, now.dst.h / now.src.h];
      cover = {
        x: now.dst.x + (left - now.src.x) * kx,
        y: now.dst.y + (up - now.src.y) * ky,
        w: (right - left) * kx,
        h: (down - up) * ky,
      };
    }
  }
  return { ...staged, pictures, ...(cover === undefined ? {} : { cover }) };
}

/** `src` zoomed in by `scale` about its centre. */
export function zoomedBox(src: Box, scale: number): Box {
  const [w, h] = [src.w / scale, src.h / scale];
  return { x: src.x + (src.w - w) / 2, y: src.y + (src.h - h) / 2, w, h };
}

/** The key in force at recording time `at`: the last at or before it. */
export function keyAt(
  keys: readonly FrameKey[],
  at: number,
): FrameKey | undefined {
  return [...keys].reverse().find((key) => key.at <= at) ?? keys[0];
}

// --- Pixels -------------------------------------------------------------------------------------

function raw(
  file: string,
  filter: string,
  format: "rgba" | "gray",
  bytes: number,
): Uint8Array {
  const out = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      file,
      "-vf",
      filter,
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      format,
      "-",
    ],
    {
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  if (out.length !== bytes) {
    throw new Error(
      `ffmpeg gave ${String(out.length)} bytes, not ${String(bytes)}`,
    );
  }
  return new Uint8Array(out);
}

const pick = (frame: number): string => `select=eq(n\\,${String(frame)}),`;
const even = (n: number): number => Math.max(2, Math.round(n / 2) * 2);

/** Frame `frame` of `file`, the part `box` of it (whole pixels), scaled by area to `width` x `height`. */
export function regionOf(
  file: string,
  frame: number,
  box: Box,
  width: number,
  height: number,
): Rgba {
  const crop = `crop=${String(even(box.w))}:${String(even(box.h))}:${String(Math.round(box.x))}:${String(Math.round(box.y))}`;
  return {
    width,
    height,
    data: raw(
      file,
      `${pick(frame)}${crop},scale=${String(width)}:${String(height)}:flags=area`,
      "rgba",
      width * height * 4,
    ),
  };
}

/** Frame `frame` of an export, as its luma: 1080 x 1920, a byte a pixel. */
export function lumaOf(file: string, frame: number): Uint8Array {
  return raw(
    file,
    `${pick(frame)}scale=${String(CANVAS.w)}:${String(CANVAS.h)}`,
    "gray",
    CANVAS.w * CANVAS.h,
  );
}

/** A step of luma between two neighbours that a blurred, dimmed fill never has, and a caption's edge always. */
const SHARP = 48;

const within = (x: number, y: number, box: Box, grow: number): boolean =>
  x >= box.x - grow &&
  x < box.x + box.w + grow &&
  y >= box.y - grow &&
  y < box.y + box.h + grow;

/**
 * The sharp pixels of an exported frame: how many lie inside `inside`, and how many lie outside
 * every box of `allowed` (each grown by 8 pixels: an edge's own halo). A pixel is sharp when its
 * luma differs from its right or its lower neighbour's by `SHARP` or more.
 */
export function sharpPixels(
  luma: Uint8Array,
  inside: Box,
  allowed: readonly Box[],
): { inside: number; elsewhere: number } {
  let [inCount, elsewhere] = [0, 0];
  for (let y = 0; y < CANVAS.h - 1; y += 1) {
    for (let x = 0; x < CANVAS.w - 1; x += 1) {
      const here = luma[y * CANVAS.w + x] ?? 0;
      const sharp =
        Math.abs(here - (luma[y * CANVAS.w + x + 1] ?? 0)) >= SHARP ||
        Math.abs(here - (luma[(y + 1) * CANVAS.w + x] ?? 0)) >= SHARP;
      if (!sharp) {
        continue;
      }
      if (within(x, y, inside, 0)) {
        inCount += 1;
      } else if (!allowed.some((box) => within(x, y, box, 8))) {
        elsewhere += 1;
      }
    }
  }
  return { inside: inCount, elsewhere };
}

/** How far apart the lightest and the darkest of an 8 x 8 grid of averages over `box` are: 0 for one plain colour. */
export function spreadOf(luma: Uint8Array, box: Box): number {
  const [x0, y0, x1, y1] = [
    Math.ceil(box.x),
    Math.ceil(box.y),
    Math.floor(box.x + box.w),
    Math.floor(box.y + box.h),
  ];
  let [low, high] = [255, 0];
  for (let gy = 0; gy < 8; gy += 1) {
    for (let gx = 0; gx < 8; gx += 1) {
      const [ax, bx] = [
        x0 + Math.floor(((x1 - x0) * gx) / 8),
        x0 + Math.floor(((x1 - x0) * (gx + 1)) / 8),
      ];
      const [ay, by] = [
        y0 + Math.floor(((y1 - y0) * gy) / 8),
        y0 + Math.floor(((y1 - y0) * (gy + 1)) / 8),
      ];
      let [sum, count] = [0, 0];
      for (let y = ay; y < by; y += 1) {
        for (let x = ax; x < bx; x += 1) {
          sum += luma[y * CANVAS.w + x] ?? 0;
          count += 1;
        }
      }
      const mean = count === 0 ? 0 : sum / count;
      low = Math.min(low, mean);
      high = Math.max(high, mean);
    }
  }
  return high - low;
}

// --- A clip, for its layout ---------------------------------------------------------------------

export type Laid = {
  stored: Stored;
  map: TimeMap;
  words: { start_ms: number; end_ms: number }[];
};

/**
 * Brings `fixture` in as a Creator's clip (no watermark; no plan answer, so the rules' plan) and
 * waits until its pass has stored what it found and the scene on screen is built with exactly
 * that (keys or none).
 */
export async function laidClip(
  page: Page,
  fixture: string,
  fakePlan?: FakePlan,
): Promise<Laid> {
  await openClipSignedIn(page, genFixture(fixture), {
    plan: "creator",
    ...(fakePlan === undefined ? {} : { fakePlan }),
  });
  await expect
    .poll(
      async () => {
        const now = await storedPath(page);
        return (
          now.stored !== null &&
          now.stored.outcome !== "partial" &&
          JSON.stringify(now.scene) === JSON.stringify(now.stored.keys)
        );
      },
      { timeout: 90_000 },
    )
    .toBe(true);
  const { stored } = await storedPath(page);
  if (stored === null) {
    throw new Error("no stored path");
  }
  const [clipId] = await opfsList(page, "clips");
  const record = (await readIndexedDb(page, "transcripts", clipId ?? "")) as
    | {
        value: {
          transcript: { words: { start_ms: number; end_ms: number }[] };
        };
      }
    | undefined;
  return {
    stored,
    map: await timeMapOf(page),
    words: record?.value.transcript.words ?? [],
  };
}
