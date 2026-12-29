// The preview of the render worker (TS §20): play until the clip ends or a
// pause, the page's audio clock, and the program time it implies; the frame
// of a time while paused (a seek, a change, the first frame); the 360 x 640
// fallback. Moved from `render.worker.ts` (v4implementation D-150). This file
// owns the clock, the loop and its stop flag, and the position last drawn;
// the worker's state reaches it through one argument, `WorkerState`, and it
// never imports the worker.

import { type ExportProfile, LIMITS, type OutMs, type Px, type StyleId } from "../../gen/domain";
import type { CaptionMirror, ClockSync, Hit, PreviewStats, VideoMirror } from "../protocol";
// V6.8 (P393): the B-rolls of the open short, for the page.
import type { BrollReport, BrollRoom, RenderWorkerApi } from "../protocol";
import type { ShownBroll } from "../../wasm/load-render";
import { WorkerFailure } from "../rpc-worker";
import type { Session, WorkerState } from "./export-job";
// V6.9 (D-908): a still, a thumbnail and a poster ask the source as the loops do.
import { lateOf } from "./late-us";
import { recorded, runPreview } from "./preview-loop";
// V6.8 (P393, D-838): the B-roll on screen.
import { drawLateBroll, drawPaused, forPreview, stoppedIn } from "./with-assets";
// V6.10 (P542, D-1119): a style card asks about the logo at its one instant.
import { stillAt } from "./brand-logo";
// V6.11 (P600c, D-1202): the opening title behind the person.
import { drewBehind, matteInPreview, withoutBehind } from "./with-matte";
// V6.11 (P600b, D-1203): one still with the title behind the person.
import { type DrawnBehind, giveCutouts, lent, settleBehind, titleStateOf, type TitleState } from "./with-matte";
import { playedCopy } from "./phone-copy";

/** Over this mean cost of drawing a frame, the preview draws at 360 x 640 (D-149). */
const DOWNSCALE_MEAN_MS = 28;
/** The mean is taken over this many frames, the last ones drawn. */
const DOWNSCALE_WINDOW = 60;
/** 540 x 960 becomes 360 x 640. */
const DOWNSCALE_FACTOR = 2 / 3;

/** The page's audio clock as the page last told it, and the preview loop that follows it. */
let clock: ClockSync | undefined;
let stopPreview = false;
let previewLoop: Promise<unknown> | undefined;
/** The program time of the frame on the canvas, or of the next one to draw: where a still frame is drawn. */
let position = 0 as OutMs;
/** What drawing the last frames cost, in milliseconds, for the fallback. */
let costs: number[] = [];
/** V6.8 (P393): the paused picture whose B-roll is still being read: for this position of this scene, and no other. */
let late: { readonly at: OutMs; readonly scene: unknown } | undefined;

/**
 * The program time that sounds now: where the audio was when the page last
 * said so, and what has passed since. The page's clock and this worker's
 * count from different starts; the sum of start and time passed is the same
 * moment in both (TS §20.2).
 */
function previewTime(): OutMs {
  if (clock === undefined) {
    return 0 as OutMs;
  }
  const since = performance.timeOrigin + performance.now() - clock.epochMs;
  return Math.max(0, clock.audioMs + since) as OutMs;
}

/** The preview's profile for this clip: 540 x 960, or 360 x 640 once it was downscaled, for good (D-149). */
export function previewProfile(state: Session): ExportProfile {
  const profile = state.api.previewProfile();
  if (state.downscaled !== true) {
    return profile;
  }
  return {
    ...profile,
    width: Math.round(profile.width * DOWNSCALE_FACTOR) as Px,
    height: Math.round(profile.height * DOWNSCALE_FACTOR) as Px,
  };
}

/** Draws at 360 x 640 from now on, with the scene set again at that size. The page's canvas keeps its CSS size. */
function downscale(w: WorkerState): void {
  const state = w.opened();
  state.downscaled = true;
  const profile = previewProfile(state);
  state.session.resize(profile.width, profile.height);
  const scene = w.scene();
  if (scene !== undefined) {
    state.session.set_scene({ ...scene, profile });
  }
}

/** V6.11 (P600c, D-1202): the title in front from here on, at the size the preview then has. */
export const fallsInPreview = (w: WorkerState) => (): void => w.dropBehind?.(previewProfile(w.opened()));

/** Notes a frame the loop drew: the position, and its cost while the mean may still call for the fallback. */
function drawn(w: WorkerState, tn: OutMs, costMs: number): void {
  position = tn;
  if (w.opened().downscaled === true) {
    return;
  }
  costs.push(costMs);
  if (costs.length > DOWNSCALE_WINDOW) {
    costs.shift();
  }
  const mean = costs.reduce((sum, cost) => sum + cost, 0) / costs.length;
  if (costs.length === DOWNSCALE_WINDOW && mean > DOWNSCALE_MEAN_MS) {
    downscale(w);
  }
}

/** The time of the output frame that shows `at`, within the program. */
function frameTime(state: Session, at: OutMs): OutMs {
  const last = Math.max(0, state.session.frame_count() - 1);
  const n = Math.min(Math.max(0, Math.floor((at * LIMITS.OUTPUT_FPS) / 1000)), last);
  return Math.floor((n * 1000) / LIMITS.OUTPUT_FPS) as OutMs;
}

/**
 * Draws the frame at the position, waiting for the decoder: the first frame
 * after a canvas is attached, a seek, and the redraw after a change while
 * paused (D-173). Nothing while the loop runs: it draws the next frame
 * itself. The frame stays the source's, for the next still or play.
 */
export async function drawStill(w: WorkerState): Promise<void> {
  const state = w.open();
  if (previewLoop !== undefined || state === undefined || w.scene() === undefined) {
    return;
  }
  const pos = state.session.source_at(position);
  if (pos === null) {
    return;
  }
  if (w.previewCanvas() === undefined) {
    // The scene is set before the page has a canvas: its frame is decoded
    // now, so that the first still finds it (§15.3). Decoded only when the
    // canvas came, it took 600 ms of the first frame on D1 (Prompt 124).
    state.source.prefetch(recorded(pos), lateOf(pos, position));
    // V6.8 (P393): and the B-roll's, if there is one.
    awaitBroll(w, stoppedIn(state.session, w.feed, position));
    return;
  }
  const frame = await state.source.frameAtBlocking(recorded(pos), lateOf(pos, position));
  // V6.11 (P600c): no B-roll shows while the title does.
  awaitBroll(w, drewBehind(state.session, frame, position, fallsInPreview(w)) ? null : drawPaused(state.session, w.feed, frame, position));
}

/**
 * V6.8 (P393, plan §6.4): reads the frame of the B-roll that the paused
 * picture should show. `drawLate` draws it when it has come. `null`: the
 * picture is as it should be.
 */
function awaitBroll(w: WorkerState, missing: ShownBroll | null): void {
  late = undefined;
  if (missing !== null) {
    late = { at: position, scene: w.scene() };
    w.feed?.ask(missing, () => {
      drawLate(w);
    });
  }
}

/**
 * V6.8 (P393, plan §6.4): the B-roll on a paused preview, once its frame is
 * there: tried when the frame comes, and when no call runs any more. While a
 * call runs it waits for that: an export may have its own canvas on the
 * session. When the position or the scene is another, it is dropped. Looked at
 * and drawn in one step, and it never throws.
 */
export function drawLate(w: WorkerState): void {
  const state = w.open();
  if (late === undefined || previewLoop !== undefined || w.feed === undefined || w.running?.() !== 0) {
    return;
  }
  const dropped = state === undefined || w.previewCanvas() === undefined || late.at !== position || late.scene !== w.scene();
  if (dropped || drawLateBroll(state.session, w.feed, position)) {
    late = undefined;
  }
}

/**
 * Draws the preview until the clip ends or `previewPause` stops it. Answers
 * when the loop has returned, with what it drew.
 */
export async function previewPlay(p: { clock: ClockSync }, w: WorkerState): Promise<PreviewStats> {
  const state = w.opened();
  const scene = w.scene();
  const previewCanvas = w.previewCanvas();
  if (scene === undefined || previewCanvas === undefined) {
    throw new WorkerFailure("E_INTERNAL", scene === undefined ? "NoScene" : "NoCanvas");
  }
  clock = p.clock;
  stopPreview = false;
  costs = [];
  // V6.8 (P393): the session and the source themselves, unless the scene has a B-roll.
  const given = forPreview(state.session, state.source, w.feed);
  // App (D-1099): on a phone, the clip's small copy where there is one.
  const copied = playedCopy(state.source, state.media);
  if (copied !== undefined) {
    given.source = copied.source;
  }
  // V6.11 (P600c): and unless the title stands behind the person.
  const shown = matteInPreview(state.session, given, fallsInPreview(w));
  const loop = runPreview(
    shown.session,
    shown.source,
    previewTime,
    () => stopPreview,
    (tn, costMs) => {
      drawn(w, tn, costMs);
    },
  );
  previewLoop = loop;
  let closed = false;
  let stats: PreviewStats;
  try {
    stats = await loop;
  } finally {
    previewLoop = undefined;
    copied?.close();
    // The last frame stays on the canvas; no decoded frame stays open (INV-11).
    closed = w.closeFrames(state);
  }
  if (!closed) {
    throw new WorkerFailure("E_INTERNAL", "FrameLeak");
  }
  // A play or a seek that follows finds the frames of where this one stopped decoded.
  const stoppedAt = state.session.source_at(position);
  if (stoppedAt !== null) {
    state.source.prefetch(recorded(stoppedAt), lateOf(stoppedAt, position));
  }
  // V6.8 (P393): and the B-roll's; a play that stopped before its frame came shows it then.
  awaitBroll(w, stoppedIn(state.session, w.feed, position));
  return { ...stats, downscaled: state.downscaled === true };
}

/**
 * One-way: nobody waits for an answer, and a failure thrown here would
 * reach the page as a crash of the worker. It only notes the time.
 */
export function previewClock(p: { clock: ClockSync }): void {
  clock = p.clock;
}

/** Stops the loop and answers when it has returned, however it ended: its failure is `previewPlay`'s to report. */
export async function previewPause(): Promise<void> {
  stopPreview = true;
  await previewLoop?.then(
    () => undefined,
    () => undefined,
  );
}

/**
 * The frame of `at`, drawn while the preview is paused or scrubbed (D-148):
 * a loop that runs is stopped first, so no two loops ever run, and the
 * decoder starts again at the keyframe at or before `at` when it lies
 * outside what is decoded (TS §20.2). A play that follows starts there.
 */
export async function previewSeek(p: { at: OutMs }, w: WorkerState): Promise<void> {
  await previewPause();
  const state = w.opened();
  if (w.scene() === undefined || w.previewCanvas() === undefined) {
    throw new WorkerFailure("E_INTERNAL", w.scene() === undefined ? "NoScene" : "NoCanvas");
  }
  position = frameTime(state, p.at);
  await drawStill(w);
}

/**
 * What the point `(x, y)`, fractions of the canvas, is on at `at` (D-174): at
 * the output frame that shows `at`, the frame a still of `at` draws. While
 * the loop runs, the video, without work: the page manipulates a paused
 * preview only (D-183), and the loop has the session.
 */
export async function hitTest(p: { at: OutMs; x: number; y: number }, w: WorkerState): Promise<Hit> {
  const state = w.open();
  if (previewLoop !== undefined || state === undefined) {
    return Promise.resolve({ kind: "video" });
  }
  return Promise.resolve(state.session.hit(frameTime(state, p.at), p.x, p.y) ?? { kind: "video" });
}

/** V6.8 (P393, plan §6.3): where a B-roll for those words would stand, or why not; `null` without a short, and never an error. */
export async function brollRoom(p: Parameters<RenderWorkerApi["brollRoom"]>[0], w: WorkerState): Promise<BrollRoom | null> {
  try {
    return await Promise.resolve(w.open()?.session.broll_room(p.words, p.at) ?? null);
  } catch {
    return null;
  }
}

/** V6.8 (P393, plan §6.3): what is placed, what is refused and why; `null` without a short. */
export async function brollReport(w: WorkerState): Promise<BrollReport | null> {
  return Promise.resolve(w.open()?.session.broll_report() ?? null);
}

/** The caption of the frame that shows `at`, as it is drawn: what development builds of the page mirror (D-155). */
export async function captionMirror(p: { at: OutMs }, w: WorkerState): Promise<CaptionMirror | null> {
  const state = w.open();
  return Promise.resolve(state === undefined ? null : state.session.caption_mirror(frameTime(state, p.at)));
}

/** V6.2 (P209, DC-16): the main video's `src` at `at` and the clip's crop, for development and test builds. */
export async function videoMirror(p: { atMs: number }, w: WorkerState): Promise<VideoMirror | null> {
  const state = w.open();
  const at = Math.max(0, Math.round(p.atMs)) as OutMs;
  return Promise.resolve(state === undefined ? null : state.session.video_mirror(frameTime(state, at)));
}

/** V6.6b (P296, §15.1): the display list of the frame at `atMs` as it is drawn, for development and test builds; `null` before a scene. */
export async function frameList(p: { atMs: number }, w: WorkerState): Promise<unknown> {
  const state = w.open();
  const at = Math.max(0, Math.round(p.atMs)) as OutMs;
  return Promise.resolve(state === undefined ? null : state.session.frame_list(frameTime(state, at)));
}

/** The styles of the cards, in their order on the page (D-186); V6.2 adds Glow after Mono (D-480). */
const THUMBNAIL_STYLES: readonly StyleId[] = ["clean", "bold", "tech", "glow"];

/**
 * One frame of `at` in each style of the cards (Clean, Bold, Mono, Glow) with the current edits
 * (D-186): one canvas of `width` by `height`, the scene built at that size
 * for each style, an `ImageBitmap` taken after each render. The preview's
 * scene and canvas are given back before this answers and its frame is drawn
 * again, so the next frame is the one before the call. Paused only: the
 * worker refuses it beside a play.
 */
export async function styleThumbnails(
  p: { at: OutMs; width: number; height: number; styles?: readonly StyleId[] },
  w: WorkerState,
): Promise<ImageBitmap[]> {
  const state = w.opened();
  const scene = w.scene();
  const previewCanvas = w.previewCanvas();
  if (scene === undefined || previewCanvas === undefined) {
    throw new WorkerFailure("E_INTERNAL", scene === undefined ? "NoScene" : "NoCanvas");
  }
  const t = frameTime(state, p.at);
  const pos = state.session.source_at(t);
  if (pos === null) {
    throw new WorkerFailure("E_INTERNAL", "NoScene");
  }
  const frame = await state.source.frameAtBlocking(recorded(pos), lateOf(pos, t));
  const profile = { ...previewProfile(state), width: p.width as Px, height: p.height as Px };
  const canvas = new OffscreenCanvas(p.width, p.height);
  const bitmaps: ImageBitmap[] = [];
  try {
    await state.source.whileSessionHeld(() => state.session.attach_canvas(canvas, profile.width, profile.height));
    // V6.6b (P308, D-678): `lookThumbnails` names its styles; without them, the four cards of before.
    // V6.6b (P312, D-682): a card shows the style, not the short's opening: drawn at a position in
    // the first frames it would be the soft, zoomed picture of the reveal. An edit without a look
    // (every edit of a build without `finished_look`) is the object of before.
    const look = scene.edit.look === undefined ? {} : { look: { ...scene.edit.look, reveal: false } };
    for (const style of p.styles ?? THUMBNAIL_STYLES) {
      state.session.set_scene({ ...scene, edit: { ...withoutBehind(scene.edit), style, ...look }, profile, ...stillAt(scene.edit, t) });
      state.session.render_frame(frame, t);
      bitmaps.push(canvas.transferToImageBitmap());
    }
  } catch (thrown) {
    for (const bitmap of bitmaps) {
      bitmap.close();
    }
    throw thrown;
  } finally {
    // The preview as it was: its scene, its canvas, its frame (as the export's switch back).
    const back = previewProfile(state);
    state.session.set_scene({ ...scene, profile: back });
    await state.source.whileSessionHeld(() => state.session.attach_canvas(previewCanvas, back.width, back.height));
    await drawStill(w);
  }
  return bitmaps;
}

/** V6.11 (P600b): the size of the still with the title behind the person. */
const TITLE_STILL = { width: 360 as Px, height: 640 as Px };

/**
 * V6.11 (P600b, D-1203, §6.8): the frame of `atMs` with the title behind the person of `behind`, for somebody whose export
 * has it in front; or why it cannot stand there. On a canvas of its own, as `styleThumbnails`: the scene, its cutouts,
 * the canvas and the frame on it are the ones of before when this answers, also after a throw. Paused only.
 */
export async function titleStill(p: { atMs: number; behind: DrawnBehind }, w: WorkerState): Promise<ImageBitmap | Exclude<TitleState, "behind">> {
  const state = w.opened();
  const scene = w.scene();
  const previewCanvas = w.previewCanvas();
  if (scene === undefined || previewCanvas === undefined) {
    throw new WorkerFailure("E_INTERNAL", scene === undefined ? "NoScene" : "NoCanvas");
  }
  const { session, source } = state;
  const t = frameTime(state, p.atMs as OutMs);
  const pos = session.source_at(t);
  if (pos === null) {
    throw new WorkerFailure("E_INTERNAL", "NoScene");
  }
  const profile = { ...previewProfile(state), ...TITLE_STILL };
  const canvas = new OffscreenCanvas(profile.width, profile.height);
  try {
    return await lent(async () => {
      const edit = await giveCutouts({ ...scene.edit, behind: p.behind });
      const drop = (): void => void session.set_scene({ ...scene, edit: withoutBehind(edit), profile });
      session.set_scene({ ...scene, edit, profile });
      await source.whileSessionHeld(() => session.attach_canvas(canvas, profile.width, profile.height));
      settleBehind(session, drop);
      const frame = await source.frameAtBlocking(recorded(pos), lateOf(pos, t));
      if (drewBehind(session, frame, t, drop)) {
        return canvas.transferToImageBitmap();
      }
      const why = titleStateOf(session);
      return why === "behind" ? "not_asked" : why;
    });
  } finally {
    const back = previewProfile(state);
    session.set_scene({ ...scene, profile: back });
    await source.whileSessionHeld(() => session.attach_canvas(previewCanvas, back.width, back.height));
    await drawStill(w);
  }
}

/** V6.4 (D-586): JPEG at this quality. */
const POSTER_QUALITY = 0.8;

/**
 * V6.4 (D-586, P261): a short's poster, the program frame at `atMs` drawn
 * as `styleThumbnails` draws one (its scene: captions and hook title), at
 * `width` and the preview's shape, on a canvas of its own (no preview canvas
 * exists while the queue prepares), then encoded JPEG at 0.8 through a 2D
 * canvas. Nothing is restored: the session is closed after it.
 */
export async function drawPoster(p: { atMs: number; width: number }, w: WorkerState): Promise<Blob> {
  const state = w.opened();
  const scene = w.scene();
  if (scene === undefined) {
    throw new WorkerFailure("E_INTERNAL", "NoScene");
  }
  const t = frameTime(state, p.atMs as OutMs);
  const pos = state.session.source_at(t);
  if (pos === null) {
    throw new WorkerFailure("E_INTERNAL", "NoScene");
  }
  const frame = await state.source.frameAtBlocking(recorded(pos), lateOf(pos, t));
  const shape = previewProfile(state);
  const width = Math.max(2, Math.round(p.width / 2) * 2);
  const height = Math.max(2, Math.round((width * shape.height) / shape.width / 2) * 2);
  const profile = { ...shape, width: width as Px, height: height as Px };
  const canvas = new OffscreenCanvas(width, height);
  await state.source.whileSessionHeld(() => state.session.attach_canvas(canvas, profile.width, profile.height));
  // V6.5 (P288c): set for a poster: its hook title keeps off the face.
  state.session.set_scene({ ...scene, profile, poster: true });
  state.session.render_frame(frame, t);
  const bitmap = canvas.transferToImageBitmap();
  try {
    const jpeg = new OffscreenCanvas(width, height);
    const context = jpeg.getContext("2d");
    if (context === null) {
      throw new WorkerFailure("E_INTERNAL", "NoContext");
    }
    context.drawImage(bitmap, 0, 0);
    return await jpeg.convertToBlob({ type: "image/jpeg", quality: POSTER_QUALITY });
  } finally {
    bitmap.close();
  }
}

/** What `closeSession` does to the preview: the loop is told to stop, and the clock and the position are forgotten. */
export function previewForget(): void {
  stopPreview = true;
  clock = undefined;
  position = 0 as OutMs;
  costs = [];
  late = undefined;
}
