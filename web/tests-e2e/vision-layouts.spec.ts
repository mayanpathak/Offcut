// V6.5 (P287; v6.5implementation D-634 to D-637, §14): the layouts in the browser the product
// runs in, on the vision build (dist-vision/; the `media-vision` project, a development machine
// only). Each fixture's recipe fixes what is in the picture (fixtures/manifest-v65.json):
// a screen with a speaker's window is Split, and the window is the recipe's; a screen alone and
// two people are Fit; footage keeps the centre crop; a clip of a face shot and a screen shot
// changes layout exactly at the cut. In an exported frame of each, the pictures are the scaled
// source, the caption's pixels lie inside its band, and the fill behind is the blurred copy, not
// one plain colour (P283's fallback would hide a failure: a plain fill here fails the case).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { exportTo, programAt } from "./helpers/cuts";
import { genFixture, patient } from "./helpers/fixtures";
import { type Rgba, ssim } from "./helpers/ssim";
import { HEIGHT, mirrorAt, WIDTH } from "./helpers/vision";
import {
  type Box,
  CANVAS,
  fitStage,
  keyAt,
  type Laid,
  laidClip,
  lumaOf,
  regionOf,
  sharpPixels,
  splitStage,
  spreadOf,
  type Staged,
  zoomedBox,
  zoomedStage,
} from "./helpers/vision-layouts";

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-vision-layouts-"));

test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** The export's frames a second, and the fixtures'. */
const FPS = 30;
/** The stage's top (`frame_layout.rs` `STAGE_TOP`): above it a Fit or a Split shot draws only the fill. */
const STAGE_TOP = 250;
/** The recipe's window in `screen_window.mp4`, as shares of the frame. */
const WINDOW = {
  x: 936 / WIDTH,
  y: 516 / HEIGHT,
  w: 320 / WIDTH,
  h: 180 / HEIGHT,
};

/** A recording time near `near` at which a word is being said and which plays; the export's frame and the source's at it. */
function spoken(
  laid: Laid,
  near: number,
): { at: number; frame: number; source: number } {
  const words = [...laid.words].sort(
    (a, b) => Math.abs(a.start_ms - near) - Math.abs(b.start_ms - near),
  );
  for (const word of words) {
    const at = word.start_ms + 120;
    const program =
      word.end_ms - word.start_ms >= 200 ? programAt(laid.map, at) : null;
    if (program !== null) {
      return {
        at,
        frame: Math.round((program * FPS) / 1000),
        source: Math.round((at * FPS) / 1000),
      };
    }
  }
  throw new Error(`no word near ${String(near)} ms plays`);
}

/** How alike the part `dst` of the export's frame and the part `src` of the source's frame are, both at a small size of `dst`'s shape. */
function alike(
  exported: string,
  frame: number,
  dst: Box,
  source: string,
  sourceFrame: number,
  src: Box,
): number {
  const width = 96;
  const height = Math.max(8, Math.round((width * dst.h) / dst.w / 8) * 8);
  return ssim(
    regionOf(exported, frame, dst, width, height),
    regionOf(source, sourceFrame, src, width, height),
  );
}

/**
 * An exported frame of a Fit or a Split shot: each picture is the scaled source; a caption is on
 * and its pixels are inside its band, and nothing sharp is anywhere but in the pictures, that
 * band and `more` (a Fit's band above the picture, where an event's visual may be); the fill is
 * not one plain colour.
 */
function expectStage(
  name: string,
  exported: string,
  source: string,
  at: { frame: number; source: number },
  staged: Staged,
  more: Box[] = [],
): void {
  const scores = staged.pictures.map((picture) =>
    alike(exported, at.frame, picture.dst, source, at.source, picture.src),
  );
  const luma = lumaOf(exported, at.frame);
  const sharp = sharpPixels(luma, staged.captions, [
    staged.captions,
    ...staged.pictures.map((picture) => picture.dst),
    ...more,
  ]);
  const lowest = Math.max(
    staged.captions.y + staged.captions.h,
    ...staged.pictures.map((picture) => picture.dst.y + picture.dst.h),
  );
  const fill = [
    spreadOf(luma, { x: 0, y: 0, w: CANVAS.w, h: STAGE_TOP - 16 }),
    spreadOf(luma, {
      x: 0,
      y: lowest + 16,
      w: CANVAS.w,
      h: CANVAS.h - lowest - 16,
    }),
  ];
  process.stdout.write(
    `      ${name}: pictures ${scores.map((s) => s.toFixed(4)).join(", ")}; caption pixels ${String(sharp.inside)} in the band, ${String(sharp.elsewhere)} elsewhere; the fill's spread ${fill.map((f) => f.toFixed(1)).join(" and ")}\n`,
  );
  for (const score of scores) {
    expect(
      score,
      `${name}: a picture against the scaled source`,
    ).toBeGreaterThanOrEqual(0.9);
  }
  expect(sharp.inside, `${name}: a caption is on`).toBeGreaterThan(300);
  expect(
    sharp.elsewhere,
    `${name}: nothing sharp outside the pictures and the caption band`,
  ).toBeLessThanOrEqual(20);
  // P283's fallback is one plain colour: its spread is 0.
  expect(
    Math.max(...fill),
    `${name}: the blurred fill, not a plain colour`,
  ).toBeGreaterThanOrEqual(3);
}

/**
 * V6.5.1 (D-637 as changed): `staged` as the scene draws it at the export's frame `frame`, each picture
 * zoomed by the scale of the Single frame then. The scale is read from the page's mirror of the first
 * picture, which must be that picture's part zoomed about its centre (to within a pixel). In a Split
 * that is the screen's scale (drift and jump zoom; V651-A6), the window's found by `windowZoom`.
 */
/**
 * V6.5.1 (V651-A6): a Split's window zooms by the plan's zoom too, which the page's mirror (the screen)
 * does not show: the scale of 1 to 1.35 at which the window's part of the source is most like the
 * export's window, and how alike.
 */
function windowZoom(
  file: string,
  frame: number,
  window: Staged["pictures"][number],
  source: string,
  sourceFrame: number,
): { scale: number; score: number } {
  let best = { scale: 1, score: -1 };
  for (let scale = 1; scale <= 1.351; scale += 0.025) {
    const score = alike(
      file,
      frame,
      window.dst,
      source,
      sourceFrame,
      zoomedBox(window.src, scale),
    );
    if (score > best.score) {
      best = { scale, score };
    }
  }
  return best;
}

async function zoomedAt(
  page: Page,
  staged: Staged,
  frame: number,
): Promise<{ staged: Staged; scale: number }> {
  const mirror = await mirrorAt(page, Math.round((frame * 1000) / FPS));
  const base = staged.pictures[0]?.src;
  if (base === undefined) {
    throw new Error("no picture");
  }
  const scale = base.w / mirror.src.w;
  const zoomed = zoomedStage(staged, scale);
  const want = zoomed.pictures[0]?.src ?? base;
  const off = Math.max(
    Math.abs(mirror.src.x - want.x),
    Math.abs(mirror.src.y - want.y),
    Math.abs(mirror.src.h - want.h),
  );
  expect(
    off,
    `frame ${String(frame)}: the first picture is its part zoomed ${scale.toFixed(3)} about its centre`,
  ).toBeLessThanOrEqual(1);
  return { staged: zoomed, scale };
}

async function exported(page: Page, name: string): Promise<string> {
  const file = path.join(scratch, `${name}.mp4`);
  await exportTo(page, file);
  return file;
}

test("a screen with a speaker's window is Split: the window is the recipe's, the screen above the captions and the window under them", async ({
  page,
}) => {
  test.setTimeout(patient(600_000));
  const laid = await laidClip(page, "vision/screen_window.mp4");
  expect(laid.stored.keys.length).toBeGreaterThan(0);
  for (const key of laid.stored.keys) {
    expect(key.layout.kind).toBe("split");
  }
  const key = keyAt(laid.stored.keys, 6_000);
  if (key?.layout.kind !== "split") {
    throw new Error("not a split");
  }
  const { top, bottom, cover } = key.layout;
  process.stdout.write(
    `      screen_window: the window ${[bottom.x, bottom.y, bottom.w, bottom.h].map((n) => n.toFixed(3)).join(", ")}; the recipe's ${[WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h].map((n) => n.toFixed(3)).join(", ")}\n`,
  );
  // Within 5% of the frame, each edge.
  expect(Math.abs(bottom.x - WINDOW.x)).toBeLessThanOrEqual(0.05);
  expect(Math.abs(bottom.y - WINDOW.y)).toBeLessThanOrEqual(0.05);
  expect(
    Math.abs(bottom.x + bottom.w - (WINDOW.x + WINDOW.w)),
  ).toBeLessThanOrEqual(0.05);
  expect(
    Math.abs(bottom.y + bottom.h - (WINDOW.y + WINDOW.h)),
  ).toBeLessThanOrEqual(0.05);
  // V6.5 (P288a, the founder at CP 2: "there are 2 speakers in the video not one"): the speaker shows
  // once. The screen leaves the recipe's window out (the cut), or the window's place on it is painted
  // over (the cover), each to within a cell of the 32 x 18 map.
  const cell = { x: 1 / 32, y: 1 / 18 };
  const cut =
    top.x >= WINDOW.x + WINDOW.w - cell.x ||
    top.x + top.w <= WINDOW.x + cell.x ||
    top.y >= WINDOW.y + WINDOW.h - cell.y ||
    top.y + top.h <= WINDOW.y + cell.y;
  const covered =
    cover !== undefined &&
    cover.rect.x <= WINDOW.x + cell.x &&
    cover.rect.y <= WINDOW.y + cell.y &&
    cover.rect.x + cover.rect.w >= WINDOW.x + WINDOW.w - cell.x &&
    cover.rect.y + cover.rect.h >= WINDOW.y + WINDOW.h - cell.y;
  process.stdout.write(
    `      screen_window: the screen ${[top.x, top.y, top.w, top.h].map((n) => n.toFixed(3)).join(", ")}; the cover ${cover === undefined ? "none" : `${[cover.rect.x, cover.rect.y, cover.rect.w, cover.rect.h].map((n) => n.toFixed(3)).join(", ")} rgb ${cover.rgb.join(",")}`}
`,
  );
  expect(
    cut || covered,
    "screen_window: the window is cut from the screen or painted over",
  ).toBe(true);
  const at = spoken(laid, 6_000);
  const file = await exported(page, "screen_window");
  // V6.5.1: the pictures zoomed as the Single frame is then (was: the stage's own parts); the window
  // by its own scale (V651-A6).
  const parts = splitStage(WIDTH, HEIGHT, top, bottom, cover?.rect);
  const screen = await zoomedAt(page, parts, at.frame);
  const window = parts.pictures[1];
  if (window === undefined) {
    throw new Error("no window");
  }
  const own = windowZoom(
    file,
    at.frame,
    window,
    genFixture("vision/screen_window.mp4"),
    at.source,
  );
  const staged = zoomedStage(parts, screen.scale, own.scale);
  expectStage(
    "screen_window",
    file,
    genFixture("vision/screen_window.mp4"),
    at,
    staged,
  );
  if (staged.cover !== undefined) {
    // The window's place is one flat colour in the exported frame (inset 4 px: the encoder's edges).
    const inner = {
      x: staged.cover.x + 4,
      y: staged.cover.y + 4,
      w: staged.cover.w - 8,
      h: staged.cover.h - 8,
    };
    const spread = spreadOf(lumaOf(file, at.frame), inner);
    process.stdout
      .write(`      screen_window: the cover's spread ${spread.toFixed(1)}
`);
    expect(
      spread,
      "screen_window: the window's place is painted one colour",
    ).toBeLessThanOrEqual(3);
  }
});

for (const fixture of ["screen_only", "two_faces"]) {
  test(`${fixture} is Fit: the whole frame over the blurred fill, the captions under it`, async ({
    page,
  }) => {
    test.setTimeout(patient(600_000));
    const laid = await laidClip(page, `vision/${fixture}.mp4`);
    expect(laid.stored.keys.length).toBeGreaterThan(0);
    for (const key of laid.stored.keys) {
      expect(key.layout.kind).toBe("fit");
    }
    const at = spoken(laid, 6_000);
    const file = await exported(page, fixture);
    // V6.5.1: the picture zoomed as the Single frame is then (was: the whole frame).
    const { staged } = await zoomedAt(page, fitStage(WIDTH, HEIGHT), at.frame);
    const picture = staged.pictures[0]?.dst ?? { x: 0, y: 0, w: 0, h: 0 };
    // The band above the picture is where a Fit shot draws an event's visual (D-637).
    const above = { x: 0, y: STAGE_TOP, w: CANVAS.w, h: picture.y - STAGE_TOP };
    expectStage(
      fixture,
      file,
      genFixture(`vision/${fixture}.mp4`),
      at,
      staged,
      [above],
    );
  });
}

test("footage keeps the centre crop: no layout, and the export is the middle of the frame", async ({
  page,
}) => {
  test.setTimeout(patient(600_000));
  const laid = await laidClip(page, "vision/footage.mp4");
  for (const key of laid.stored.keys) {
    expect(key.layout.kind).toBe("single");
    expect(key.cx).toBe(0.5);
  }
  const at = spoken(laid, 6_000);
  const program = programAt(laid.map, at.at) ?? 0;
  const mirror = await mirrorAt(page, Math.round(program));
  expect((mirror.crop.x + mirror.crop.w / 2) / WIDTH).toBeCloseTo(0.5, 3);
  const file = await exported(page, "footage");
  // The whole frame is the picture; compared above the captions, at the strip the scene draws there.
  const rows = { from: 0.1, to: 0.6 };
  const dst = {
    x: 0,
    y: CANVAS.h * rows.from,
    w: CANVAS.w,
    h: CANVAS.h * (rows.to - rows.from),
  };
  const src = {
    x: mirror.src.x,
    y: mirror.src.y + mirror.src.h * rows.from,
    w: mirror.src.w,
    h: mirror.src.h * (rows.to - rows.from),
  };
  const score = alike(
    file,
    at.frame,
    dst,
    genFixture("vision/footage.mp4"),
    at.source,
    src,
  );
  process.stdout.write(
    `      footage: the export against the centre strip ${score.toFixed(4)}\n`,
  );
  expect(score).toBeGreaterThanOrEqual(0.9);
});

test("a clip of a face shot and a screen shot changes layout exactly at the cut", async ({
  page,
}) => {
  test.setTimeout(patient(600_000));
  const CUT = 10_000;
  const laid = await laidClip(page, "vision/face_then_screen.mp4");
  const keys = laid.stored.keys;
  process.stdout.write(
    `      face_then_screen: ${keys.map((key) => `${String(key.at)} ${key.layout.kind}${key.cut ? " cut" : ""}`).join("; ")}\n`,
  );
  // The face shot is followed as one person; the screen shot is the whole frame, from the cut.
  expect(keyAt(keys, 5_000)?.layout.kind).toBe("single");
  const screen = keys.find((key) => key.layout.kind === "fit");
  expect(screen?.cut).toBe(true);
  expect(Math.abs((screen?.at ?? 0) - CUT)).toBeLessThanOrEqual(34);
  expect(
    keys
      .filter((key) => key.at > CUT + 34)
      .every((key) => key.layout.kind === "fit"),
  ).toBe(true);
  expect(
    keys
      .filter((key) => key.at < CUT - 34)
      .every((key) => key.layout.kind === "single"),
  ).toBe(true);

  const file = await exported(page, "face_then_screen");
  const source = genFixture("vision/face_then_screen.mp4");
  const whole = fitStage(WIDTH, HEIGHT).pictures[0];
  if (whole === undefined) {
    throw new Error("no stage");
  }
  /**
   * How much an exported frame is "the whole source frame, fitted": high in a Fit shot, low in a
   * followed one. V6.5.1: in the Fit shot, zoomed as the scene draws it then (was: the whole frame).
   */
  const fitted = (
    frame: number,
    sourceFrame: number,
    src: Box = whole.src,
  ): number => alike(file, frame, whole.dst, source, sourceFrame, src);
  const zoomedSrc = async (frame: number): Promise<Box> =>
    (await zoomedAt(page, fitStage(WIDTH, HEIGHT), frame)).staged.pictures[0]
      ?.src ?? whole.src;
  // The first recording time at or after the cut that plays, and the export's first frame at it.
  let after = CUT;
  while (programAt(laid.map, after) === null) {
    after += 1;
  }
  const first = Math.ceil(((programAt(laid.map, after) ?? 0) * FPS) / 1000);
  const [before, at] = [
    fitted(first - 1, Math.round((CUT * FPS) / 1000) - 1),
    fitted(first, Math.ceil((after * FPS) / 1000), await zoomedSrc(first)),
  ];
  const [well, later] = [
    fitted(Math.round(((programAt(laid.map, 5_000) ?? 0) * FPS) / 1000), 150),
    fitted(
      first + 45,
      Math.ceil((after * FPS) / 1000) + 45,
      await zoomedSrc(first + 45),
    ),
  ];
  process.stdout.write(
    `      face_then_screen: fitted ${well.toFixed(3)} in the face shot, ${before.toFixed(3)} one frame before the cut, ${at.toFixed(3)} at it, ${later.toFixed(3)} after\n`,
  );
  expect(well).toBeLessThan(0.6);
  expect(before).toBeLessThan(0.6);
  expect(at).toBeGreaterThanOrEqual(0.9);
  expect(later).toBeGreaterThanOrEqual(0.9);
});

/** V6.5.1: a model's plan on any 20 s transcript: a strong snap zoom on words 8 to 10, an icon on word 22; no hook. */
const ZOOM = { start: 8, end: 10 };
const ICON = 22;
const ZOOM_AND_ICON = {
  response: {
    plan: {
      format: 1,
      catalog: 2,
      source: { kind: "model", provider: "deepseek", model: "test" },
      cuts: [],
      items: [
        {
          id: "1",
          kind: "punch_in",
          anchors: ZOOM,
          params: {
            kind: "punch_in",
            params: { scale: "strong", motion: "snap" },
          },
          confidence: null,
        },
        {
          id: "2",
          kind: "icon_pop",
          anchors: { start: ICON, end: ICON + 1 },
          params: { kind: "icon_pop", params: { word: ICON, icon: "laptop" } },
          confidence: null,
        },
      ],
      chapters: [],
      extras: { hook: null, post_caption: null, hashtags: [] },
      music: null,
    },
    plans_remaining: 10,
  },
};

/** The part of the source a canvas box over `picture` shows. */
function sourceOf(box: Box, picture: { src: Box; dst: Box }): Box {
  const [sx, sy] = [
    picture.src.w / picture.dst.w,
    picture.src.h / picture.dst.h,
  ];
  return {
    x: picture.src.x + (box.x - picture.dst.x) * sx,
    y: picture.src.y + (box.y - picture.dst.y) * sy,
    w: box.w * sx,
    h: box.h * sy,
  };
}

/** The largest mean luma difference of two images' 14 x 14 blocks, but those touching `skip`. */
function blockDiff(a: Rgba, b: Rgba, skip?: Box): number {
  let most = 0;
  for (let by = 0; by + 14 <= a.height; by += 7) {
    for (let bx = 0; bx + 14 <= a.width; bx += 7) {
      const off =
        skip !== undefined &&
        bx < skip.x + skip.w &&
        bx + 14 > skip.x &&
        by < skip.y + skip.h &&
        by + 14 > skip.y;
      if (off) {
        continue;
      }
      let sum = 0;
      for (let y = by; y < by + 14; y += 1) {
        for (let x = bx; x < bx + 14; x += 1) {
          const i = (y * a.width + x) * 4;
          const luma = (d: Uint8Array): number =>
            0.299 * (d[i] ?? 0) +
            0.587 * (d[i + 1] ?? 0) +
            0.114 * (d[i + 2] ?? 0);
          sum += Math.abs(luma(a.data) - luma(b.data));
        }
      }
      most = Math.max(most, sum / 196);
    }
  }
  return most;
}

for (const [fixture, kind] of [
  ["screen_window", "split"],
  ["screen_only", "fit"],
] as const) {
  test(`V6.5.1: a ${kind} shot zooms on the plan's zoom and draws its icon (${fixture})`, async ({
    page,
  }) => {
    test.setTimeout(patient(600_000));
    const laid = await laidClip(page, `vision/${fixture}.mp4`, ZOOM_AND_ICON);
    const key = keyAt(laid.stored.keys, 6_000);
    expect(key?.layout.kind).toBe(kind);
    await page.getByRole("tab", { name: "Visuals" }).click();
    await expect(
      page.locator('[data-testid="plan-items"] li[data-kind="punch_in"]'),
      "the zoom is kept",
    ).toHaveCount(1);
    await expect(
      page.locator('[data-testid="plan-items"] li[data-kind="icon_pop"]'),
      "the icon is kept",
    ).toHaveCount(1);
    const stage =
      key?.layout.kind === "split"
        ? splitStage(
            WIDTH,
            HEIGHT,
            key.layout.top,
            key.layout.bottom,
            key.layout.cover?.rect,
          )
        : fitStage(WIDTH, HEIGHT);
    const word = (i: number): { start_ms: number; end_ms: number } => {
      const found = laid.words[i];
      if (found === undefined) {
        throw new Error(`no word ${String(i)}`);
      }
      return found;
    };
    /** The export's frame and the source's at recording time `at`. */
    const frames = (at: number): { frame: number; source: number } => {
      const program = programAt(laid.map, at);
      if (program === null) {
        throw new Error(`${String(at)} ms does not play`);
      }
      return {
        frame: Math.round((program * FPS) / 1000),
        source: Math.round((at * FPS) / 1000),
      };
    };
    const zoomAt = frames(
      Math.round((word(ZOOM.start).start_ms + word(ZOOM.end - 1).end_ms) / 2),
    );
    const iconAt = frames(word(ICON).start_ms + 600);
    const quietAt = frames(word(ICON).start_ms - 1_500);
    const zoomed = await zoomedAt(page, stage, zoomAt.frame);
    const iconStage = (await zoomedAt(page, stage, iconAt.frame)).staged;
    const quietStage = (await zoomedAt(page, stage, quietAt.frame)).staged;
    const file = await exported(page, `${fixture}-zoom-icon`);
    const source = genFixture(`vision/${fixture}.mp4`);

    // The zoom: the picture is zoomed in by the strong zoom, and the export shows it: a Fit's one
    // picture (the page's mirror), a Split's window (found in the export), its screen not (V651-A6:
    // the drift and the jump zoom only, so no text at its edges is cut).
    const split = kind === "split";
    const plain = split ? stage.pictures[1] : stage.pictures[0];
    if (plain === undefined) {
      throw new Error("no picture");
    }
    const scale = split
      ? windowZoom(file, zoomAt.frame, plain, source, zoomAt.source).scale
      : zoomed.scale;
    const picture = { ...plain, src: zoomedBox(plain.src, scale) };
    const unzoomed = {
      ...plain,
      src: zoomedBox(plain.src, split ? zoomed.scale : 1),
    };
    const asZoomed = alike(
      file,
      zoomAt.frame,
      picture.dst,
      source,
      zoomAt.source,
      picture.src,
    );
    const asWhole = alike(
      file,
      zoomAt.frame,
      picture.dst,
      source,
      zoomAt.source,
      unzoomed.src,
    );
    const what = split
      ? `the window zoomed ${scale.toFixed(3)}, the screen ${zoomed.scale.toFixed(3)}`
      : `zoomed ${scale.toFixed(3)}`;
    process.stdout.write(
      `      ${fixture}: ${what}; the export against the zoomed part ${asZoomed.toFixed(4)}, against the unzoomed ${asWhole.toFixed(4)}\n`,
    );
    expect(
      scale,
      `${fixture}: the picture is zoomed by the plan's strong zoom`,
    ).toBeGreaterThanOrEqual(1.2);
    if (split) {
      expect(
        zoomed.scale,
        `${fixture}: the screen keeps the drift and the jump zoom only`,
      ).toBeLessThan(1.1);
    }
    expect(
      asZoomed,
      `${fixture}: the export is the zoomed part`,
    ).toBeGreaterThanOrEqual(0.9);
    expect(
      asZoomed - asWhole,
      `${fixture}: the zoom shows`,
    ).toBeGreaterThanOrEqual(0.03);

    // The icon: drawn at its time, not before it, where the layout puts the event zone.
    let [shown, before] = [0, 0];
    if (kind === "split") {
      // Over the screen, its disc (168 lp) 40 lp above the captions: compared with the picture there.
      const band = { x: 60, y: stage.captions.y - 40 - 168, w: 900, h: 168 };
      const against = (
        at: { frame: number; source: number },
        staged: Staged,
      ): number => {
        const on = staged.pictures[0];
        if (on === undefined) {
          throw new Error("no screen");
        }
        // The cover (the speaker's place on the screen, painted flat) is not the source: left out.
        const c = staged.cover;
        const skip =
          c === undefined
            ? undefined
            : {
                x: (c.x - band.x) / 4,
                y: (c.y - band.y) / 4,
                w: c.w / 4,
                h: c.h / 4,
              };
        return blockDiff(
          regionOf(file, at.frame, band, 225, 42),
          regionOf(source, at.source, sourceOf(band, on), 225, 42),
          skip,
        );
      };
      [shown, before] = [
        against(iconAt, iconStage),
        against(quietAt, quietStage),
      ];
    } else {
      // In the band above the picture, over the fill: its sharp edges.
      const top = (iconStage.pictures[0]?.dst.y ?? STAGE_TOP) - 4;
      const above = { x: 0, y: STAGE_TOP, w: CANVAS.w, h: top - STAGE_TOP };
      [shown, before] = [
        sharpPixels(lumaOf(file, iconAt.frame), above, []).inside,
        sharpPixels(lumaOf(file, quietAt.frame), above, []).inside,
      ];
    }
    process.stdout.write(
      `      ${fixture}: the icon's place ${shown.toFixed(1)} at its time, ${before.toFixed(1)} before it\n`,
    );
    expect(shown, `${fixture}: the icon is drawn`).toBeGreaterThan(
      kind === "split" ? 40 : 300,
    );
    expect(before, `${fixture}: nothing there before it`).toBeLessThan(20);
  });
}
