// C-5: the preview player. The page plays the clip's audio; the render worker
// draws the frame that belongs to the audio's time (TS §20). This file owns
// the one `AudioContext` and tells the worker the time four times a second,
// and brings a preview that stopped back (`reloadPreview`, D-153).

import { track } from "../analytics/client";
import { type ClipId, LIMITS, type OutMs } from "../gen/domain";
// The reload fix (v6.8implementation X-7): a short is opened again from its record's parts.
import * as clipsRepo from "../persistence/clips-repo";
import { clearFailure, noteFailure, setChunks, setPlanKept, useClipStore } from "../state/clip-store";
// V6.5 (D-641): the keys of the clip's path, for a scene set again.
import { sceneFrame } from "../state/clip-store";
import * as previewStore from "../state/preview-store";
// V6.7 (P354b, CP 1 Q10, D-758): a play waits for the sound's reads of the render worker (milliseconds).
import { FEATURES } from "../config/features";
import { stereoReadsDone } from "../state/stereo-reads";
import { type Cancelled, pool, WorkerCallError, whenFree, whenReleased } from "../workers/pool";
import type { ClockSync, PreviewStats, ShortMedia } from "../workers/protocol";
// V6.6b (D-673): the edit as this build draws it.
import { drawnEdit } from "./look-defaults";
// V6.11 (P578): what the session opens; a finished picture that cannot be decoded.
import { undecoded } from "../state/background-store";
// V6.11 (P585): a preview waits until a new background is made and its short is open again.
import { bakeOver, useBackgroundStore } from "../state/background-store";
import { type OpenedAs, openDrawn } from "./opened-as";

/** How often the worker is told the audio's time (TS §20.2). */
const CLOCK_SYNC_INTERVAL_MS = 250;
/** The rate of `prog48`. */
const AUDIO_RATE = 48_000;

/** What is attached: the audio of one clip, and where its playing is. */
type Player = {
  buffer: AudioBuffer;
  /** The node that sounds, while the preview plays. */
  node: AudioBufferSourceNode | undefined;
  /** The context's time at which the node was started, in seconds, and the place in the clip it started at. */
  startedAt: number;
  startOffsetMs: number;
  /** Where a play starts: where the preview was paused or scrubbed to; 0 at the start and after the end. */
  resumeAtMs: number;
  syncTimer: ReturnType<typeof setInterval> | undefined;
  /** Goes up with every play and every pause: what an older play still has to do is dropped. */
  turn: number;
  pausing: boolean;
  /** The scrub bar was taken while the preview played: it plays on when let go. */
  playAfterSeek: boolean;
};

let player: Player | undefined;

/** The seek being drawn, and the latest target asked for since: sent when it answers (D-148). */
let seekInFlight: Promise<void> | undefined;
let seekPending: OutMs | undefined;

/** The one place of this file that turns a number into a program time (v2implementation D-59, D-126). */
function toOutMs(ms: number): OutMs {
  return Math.max(0, Math.round(ms)) as OutMs;
}

function status(): previewStore.PreviewStatus {
  return previewStore.usePreviewStore.getState().status;
}

/** The place in the program that is sounding now, in milliseconds. */
function positionMs(p: Player): number {
  return (audioContext().currentTime - p.startedAt) * 1000 + p.startOffsetMs;
}

/** The audio's time, with the moment it was read at: what the worker's clock runs on from. */
function clockNow(p: Player): ClockSync {
  return { audioMs: toOutMs(positionMs(p)), epochMs: performance.timeOrigin + performance.now() };
}

function stopSound(p: Player): void {
  if (p.syncTimer !== undefined) {
    clearInterval(p.syncTimer);
    p.syncTimer = undefined;
  }
  if (p.node !== undefined) {
    p.node.stop();
    p.node.disconnect();
    p.node = undefined;
  }
}

/**
 * A failure of the worker is stored where the page shows it; while one is
 * shown it stays, so the card says the first thing that went wrong. Anything
 * else is a fault of this file.
 */
function stored(error: unknown): void {
  if (!(error instanceof WorkerCallError)) {
    throw error;
  }
  undecoded(error.failure);
  if (useClipStore.getState().failure === undefined) {
    noteFailure(error.failure);
  }
}

let crashWatched = false;

/**
 * A render worker that crashes while nothing waits for it, the preview
 * paused, is shown as a call's failure would be (D-153): its session is
 * gone, and "Reload preview" brings it back. A change in flight shows its
 * own failure, and an export handles its own worker (start-export.ts).
 */
function watchCrash(): void {
  if (crashWatched) {
    return;
  }
  crashWatched = true;
  pool.render.onCrash((failure) => {
    const clip = useClipStore.getState();
    if (clip.status === "ready" && clip.failure === undefined && status() !== "locked") {
      noteFailure(failure);
    }
  });
}

let shared: AudioContext | undefined;

/**
 * The page's one `AudioContext`, made at the first play and kept: every
 * clip's preview plays through it. Chrome's first context in a page takes
 * about 250 ms of the main thread to make (D1, Prompt 124), and one made
 * while another lives takes almost none. A context made for each clip at
 * `ready` held the main thread that long at the end of every run
 * (v4implementation D-156); one made when the editor opened slowed every
 * page of a machine with no sound device (CI's Windows runner). The first
 * play follows a click, the moment a browser lets a page sound anyway.
 */
function audioContext(): AudioContext {
  if (shared === undefined || shared.state === "closed") {
    shared = new AudioContext();
  }
  return shared;
}

/**
 * Hands the page's canvas to the render worker and makes the clip's audio
 * ready to play. A preview that is attached already is detached first.
 */
export async function attach(canvas: HTMLCanvasElement, prog48: Float32Array): Promise<void> {
  watchCrash();
  // V6.11 (P585, 4H-7): a detach ends the lock, so a player that appears while a new background is made waits.
  if (useBackgroundStore.getState().bake !== null) {
    await bakeOver();
  }
  await detach();
  // A buffer needs no context: none is made before the first play.
  const buffer = new AudioBuffer({ numberOfChannels: 1, length: prog48.length, sampleRate: AUDIO_RATE });
  buffer.getChannelData(0).set(prog48);
  const offscreen = canvas.transferControlToOffscreen();
  try {
    await pool.render.attachPreview({ canvas: offscreen }, { transfer: [offscreen] });
  } catch (error) {
    stored(error);
    return;
  }
  player = {
    buffer,
    node: undefined,
    startedAt: 0,
    startOffsetMs: 0,
    resumeAtMs: 0,
    syncTimer: undefined,
    turn: 0,
    pausing: false,
    playAfterSeek: false,
  };
  previewStore.attached();
  // The worker drew the first frame: the position is known, for the gestures too (D-183).
  previewStore.at(toOutMs(0));
}

/**
 * V6.2 (D-488, P208): the voice switched, so the clip's audio is `prog48` from
 * now on. The preview is paused for the change (review-update.ts), so the
 * next play starts from where it was paused, in the new audio. Nothing is
 * attached: nothing to swap.
 */
export function swapAudio(prog48: Float32Array): void {
  if (player === undefined) {
    return;
  }
  const buffer = new AudioBuffer({ numberOfChannels: 1, length: prog48.length, sampleRate: AUDIO_RATE });
  buffer.getChannelData(0).set(prog48);
  player.buffer = buffer;
}

/** What a play does when the worker's loop has returned: the clip's end, or a failure. */
async function afterPlay(p: Player, turn: number, loop: Promise<PreviewStats | Cancelled>): Promise<void> {
  try {
    const stats = await loop;
    // What the loop drew reaches the page, never the network (D-155).
    if (!("cancelled" in stats)) {
      previewStore.played(stats);
    }
  } catch (error) {
    stored(error);
    await detach();
    return;
  }
  // A pause, or a detach, took this play's turn: the end is theirs to handle.
  if (player === p && p.turn === turn && status() === "playing") {
    stopSound(p);
    p.resumeAtMs = 0;
    previewStore.ended();
  }
}

/** The sound from `resumeAtMs`, the worker's loop after it, and the clock four times a second. */
function startPlaying(p: Player): void {
  const offsetMs = p.resumeAtMs;
  const context = audioContext();
  const node = context.createBufferSource();
  node.buffer = p.buffer;
  node.connect(context.destination);
  node.start(0, offsetMs / 1000);
  p.node = node;
  p.startedAt = context.currentTime;
  p.startOffsetMs = offsetMs;
  p.turn += 1;
  p.syncTimer = setInterval(() => {
    const clock = clockNow(p);
    pool.render.notify("previewClock", { clock });
    previewStore.at(clock.audioMs);
  }, CLOCK_SYNC_INTERVAL_MS);
  // The worker may be drawing the style cards: the play waits for it, and its
  // clock is read when it starts. Paused meanwhile, it does not start at all.
  const turn = p.turn;
  const loop = whenFree(() =>
    player === p && p.turn === turn
      ? pool.render.previewPlay({ clock: clockNow(p) })
      : Promise.resolve<Cancelled>({ cancelled: true }),
  );
  void afterPlay(p, turn, loop);
}

/**
 * Plays from where the preview was paused or scrubbed to, or from the start.
 * The first play follows a click, which is what lets the browser sound (TS
 * §20.3). Resolves when the preview is playing, not when it ends.
 */
export async function play(): Promise<void> {
  const p = player;
  if (p === undefined || (status() !== "stopped" && status() !== "paused")) {
    return;
  }
  // V6.7 (P354b, CP 1 Q10, D-758): with `music` on, the mix's reads of the render worker go first: while
  // the preview plays, that worker answers only the preview's own calls. Never the download or the mix.
  if (FEATURES.music) {
    await stereoReadsDone();
  }
  await audioContext().resume();
  // The wait may have been long: the preview may be gone, or playing already.
  if (player !== p || (status() !== "stopped" && status() !== "paused")) {
    return;
  }
  const first = !previewStore.usePreviewStore.getState().playedOnce;
  previewStore.play();
  if (first) {
    track({ name: "preview_played" });
  }
  startPlaying(p);
}

/** Stops the sound and the drawing where they are. The last frame stays on the canvas. */
export async function pause(): Promise<void> {
  const p = player;
  if (p === undefined || p.pausing || status() !== "playing") {
    return;
  }
  p.pausing = true;
  p.resumeAtMs = positionMs(p);
  previewStore.at(toOutMs(p.resumeAtMs));
  p.turn += 1;
  stopSound(p);
  try {
    // Answers when the worker's loop has returned. The canvas then shows the
    // frame of where the sound stopped, as the time does: what a gesture on
    // the preview is about (D-183), and where a play goes on from.
    await whenFree(() => pool.render.previewPause());
    const at = toOutMs(p.resumeAtMs);
    await whenFree(() => pool.render.previewSeek({ at }));
  } catch (error) {
    stored(error);
  } finally {
    p.pausing = false;
  }
  if (player === p) {
    previewStore.pause();
  }
}

/**
 * The scrub bar is taken (D-148): a preview that plays stops its sound and
 * its loop, and plays on from the new place when the bar is let go.
 */
export async function seekStart(): Promise<void> {
  const p = player;
  if (p === undefined) {
    return;
  }
  if (status() === "playing") {
    await pause();
    p.playAfterSeek = player === p;
  }
  if (status() === "paused") {
    previewStore.seekStart();
  }
}

/**
 * Draws the frame of `at` (D-148). One seek is drawn at a time: a target
 * asked for meanwhile waits, and only the latest is drawn after it. A play
 * that follows starts at `at`. Resolves when the latest target is drawn.
 */
export async function seek(at: OutMs): Promise<void> {
  const p = player;
  if (p === undefined || status() === "locked" || status() === "detached") {
    return;
  }
  p.resumeAtMs = at;
  previewStore.at(at);
  if (seekInFlight !== undefined) {
    seekPending = at;
    return seekInFlight;
  }
  previewStore.seekBusy(true);
  seekInFlight = (async () => {
    let target: OutMs | undefined = at;
    while (target !== undefined) {
      seekPending = undefined;
      // The worker may be drawing the style cards or answering a change: the seek waits for it.
      const frame: OutMs = target;
      await whenFree(() => pool.render.previewSeek({ at: frame }));
      target = seekPending;
    }
  })();
  try {
    await seekInFlight;
  } catch (error) {
    // A decode failure shows as V3 shows it (E_DECODE_VIDEO); the targets after it are dropped.
    seekPending = undefined;
    stored(error);
  } finally {
    seekInFlight = undefined;
    previewStore.seekBusy(false);
  }
}

/** The scrub bar's value, in milliseconds: a seek there. From the keyboard while playing, the play goes on from it. */
export async function scrub(ms: number): Promise<void> {
  if (status() === "playing") {
    await seekStart();
    await seek(toOutMs(ms));
    await seekDone();
    return;
  }
  await seek(toOutMs(ms));
}

/** Space (D-185): plays a paused or stopped preview, pauses one that plays. */
export function togglePlay(): Promise<void> {
  return status() === "playing" ? pause() : play();
}

/** The program's length, in milliseconds: as long as its audio. */
function lengthMs(p: Player): number {
  return (p.buffer.length / AUDIO_RATE) * 1000;
}

/**
 * ← and → (D-185): one output frame back or forward, while the preview is
 * paused or stopped. Frame n is shown from n * 1000 / 30 ms; the time is
 * rounded up, because the worker takes the frame of a time rounded down.
 */
export async function stepFrame(direction: -1 | 1): Promise<void> {
  const p = player;
  if (p === undefined || (status() !== "paused" && status() !== "stopped")) {
    return;
  }
  const now = Math.floor(((previewStore.usePreviewStore.getState().position ?? 0) * LIMITS.OUTPUT_FPS) / 1000);
  const ms = Math.ceil((Math.max(0, now + direction) * 1000) / LIMITS.OUTPUT_FPS);
  if (ms <= lengthMs(p)) {
    await seek(toOutMs(ms));
  }
}

/** Shift+← and Shift+→ (D-185): one second back or forward. A preview that plays goes on playing from there. */
export async function stepSecond(direction: -1 | 1): Promise<void> {
  const p = player;
  if (p === undefined || status() === "seeking") {
    return;
  }
  const now = status() === "playing" ? positionMs(p) : (previewStore.usePreviewStore.getState().position ?? 0);
  await scrub(Math.min(Math.max(now + direction * 1000, 0), lengthMs(p)));
}

/** The scrub bar is let go: once its last frame is drawn, the preview plays on if it played before. */
export async function seekDone(): Promise<void> {
  const p = player;
  if (p === undefined || status() !== "seeking") {
    return;
  }
  await seekInFlight;
  if (player !== p || status() !== "seeking") {
    return;
  }
  const playing = p.playAfterSeek;
  p.playAfterSeek = false;
  previewStore.seekDone(playing);
  if (playing) {
    startPlaying(p);
  }
}

/** Gives up the preview: the sound stops and the audio is let go; the page's context waits, suspended, for the next clip. */
export async function detach(): Promise<void> {
  const p = player;
  if (p !== undefined) {
    await pause();
    player = undefined;
    stopSound(p);
    await shared?.suspend();
  }
  previewStore.detached();
}

/** Before an export: the preview stops and cannot be played until the export is over (TS §12.4). */
export async function lockForExport(): Promise<void> {
  await pause();
  previewStore.lock();
}

/** After an export. A preview that has a canvas is paused; one that has none is detached, as it was. */
export function unlockAfterExport(): void {
  previewStore.unlock();
  if (player === undefined) {
    previewStore.detached();
  }
}

/** A worker's answer to a call nothing cancels: one that says it was cancelled has gone wrong. */
function answered<T>(result: T | Cancelled): T {
  if (typeof result === "object" && result !== null && "cancelled" in result) {
    throw new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false, detail: "Cancelled" });
  }
  return result;
}

let reloading: Promise<void> | undefined;

/**
 * V6.11 (P585, §6.9): how the short is there again after a new background was made, or was not. `held`: another tab has
 * its files. `another`: the page has gone on to something else, and nothing was done to it.
 */
export type Opened = "open" | "failed" | "held" | "another";

/** The swap that runs, and how it stands: `reload`'s lines for it act only then. */
let swapping: { clipId: ClipId; opened: Opened } | undefined;

/** The page has left the swap's clip: what it still has open must not stand in the next one's way. */
function isLeft(): boolean {
  if (swapping === undefined) {
    return false;
  }
  const { clipId, status: clip } = useClipStore.getState();
  if (clipId !== swapping.clipId || clip !== "ready") {
    swapping.opened = "another";
  }
  return swapping.opened === "another";
}

/**
 * The lock of an export, kept also where something lets go of the preview meanwhile (a player that goes, a reload),
 * until the answer is called.
 */
export function keepLocked(): () => void {
  if (status() !== "locked") {
    previewStore.lock();
  }
  return previewStore.usePreviewStore.subscribe((now) => {
    if (now.status === "detached") {
      previewStore.lock();
    }
  });
}

/**
 * The reload fix (X-7): the media of the short on screen, from its record, as
 * `open-short.ts` reads it. A short has no file of its own to open instead,
 * so a record that is gone is a failure.
 */
async function shortMedia(clipId: ClipId): Promise<ShortMedia> {
  const short = (await clipsRepo.get(clipId).catch(() => undefined))?.short;
  if (short === undefined) {
    throw new WorkerCallError({ code: "E_STORAGE_IO", stage: "storage", retryable: false, detail: "NoShortRecord" });
  }
  return { assembly: short.assembly, partFiles: short.partFiles };
}

async function reload(): Promise<void> {
  const clip = useClipStore.getState();
  const { clipId, clipInfo, transcript, prosody, plan, timeMap, edit, cuts } = clip;
  if (clip.status !== "ready" || clipId === undefined || clipInfo === undefined) {
    return;
  }
  if (transcript === undefined || prosody === undefined || plan === undefined || timeMap === undefined) {
    return;
  }
  // V6.11 (D-1212): a change's failure too, which is not stored here: this opening must lead out of a damaged file.
  undecoded(clip.failure);
  await detach();
  if (isLeft()) {
    return;
  }
  // A fresh worker: a crashed one is gone already, and a lost graphics device is not used again.
  pool.restartWorker("render");
  try {
    const media = clip.short === true ? { short: await shortMedia(clipId) } : {};
    // The worker before may still hold the clip's file a moment (D-152).
    // V6.11 (P578, D-1174): a new background's finished files, when the clip has one.
    const open = (as: OpenedAs) => whenReleased(() => pool.render.openSession({ clipId, clipInfo, ...media, ...as }));
    answered(await (FEATURES.new_background || FEATURES.words_behind ? openDrawn(clipId, clipInfo, open, true) : open({})));
    if (isLeft()) {
      return;
    }
    // The worker keeps what the events were found in, for the next word edit (D-146).
    answered(await pool.render.detect({ transcript, prosody, wordEdits: edit.word_edits }));
    // The reload fix (X-7): the cuts of the map, as `undoFailedChange` gives them: the worker refuses a cut map without them.
    const applied = cuts === undefined ? {} : { appliedCuts: [...cuts.applied] };
    // V6.5 (D-641): the fresh worker's scene is framed as the one before it.
    const report = answered(await pool.render.setScene({ transcript, plan, edit: drawnEdit(edit), timeMap, profile: "preview", ...applied, ...sceneFrame() }));
    if (isLeft()) {
      return;
    }
    setChunks(report.chunks);
    // V6.2 (P211a, D-504): the items the list shows.
    setPlanKept(report.kept);
  } catch (error) {
    if (isLeft()) {
      return;
    }
    if (swapping !== undefined && error instanceof WorkerCallError && error.failure.detail === "NoModificationAllowedError") {
      swapping.opened = "held";
    }
    // The reload's own failure is the one to show now.
    clearFailure();
    stored(error);
    return;
  }
  clearFailure();
  // The player draws a new canvas and hands it over, as it does when it first appears.
  previewStore.newCanvas();
  if (swapping !== undefined) {
    swapping.opened = "open";
  }
}

/**
 * "Reload preview" (D-153): a preview that stopped, because the graphics
 * device was lost or the render worker crashed, comes back with the clip's
 * edits and without processing again. A fresh render worker opens the
 * clip's session and sets its scene; the page then attaches a new canvas.
 * A second call while one runs gets the same promise; a failure is stored
 * where the page shows it, as any failure of the preview is.
 */
export function reloadPreview(): Promise<void> {
  // V6.11 (P585, B3-3): it would end the lock and the worker under a new background that is being made.
  if (useBackgroundStore.getState().bake !== null) {
    return Promise.resolve();
  }
  reloading ??= reload().finally(() => {
    reloading = undefined;
  });
  return reloading;
}

/**
 * V6.11 (P585, D-1173): the short opened again after a new background was made, cancelled or failed: that is the swap
 * itself. As `reloadPreview`, after one that runs, with the lock of an export on until the new session has its scene or
 * the opening has failed; then today's failure card shows. Its caller has waited for the last change (`settled`).
 */
export async function swapSession(): Promise<Opened> {
  const letGo = keepLocked();
  try {
    await reloading;
    const { clipId, status: clip } = useClipStore.getState();
    if (clipId === undefined || clip !== "ready") {
      return "failed";
    }
    const mine = { clipId, opened: "failed" as Opened };
    swapping = mine;
    reloading = reload().finally(() => {
      reloading = undefined;
    });
    await reloading;
    if (mine.opened === "another") {
      // The worker may have opened the clip that was left.
      await whenFree(() => pool.render.closeSession()).catch(() => undefined);
    }
    return mine.opened;
  } finally {
    swapping = undefined;
    letGo();
    if (status() === "locked") {
      unlockAfterExport();
    }
  }
}

/** V6.7 (D-758): the cross-fade of a live swap, old buffer out and new in, in seconds. */
const SWAP_RAMP_S = 0.025;

/**
 * V6.7 (v6.7implementation D-758, P343): the clip's audio is `buffer` from now
 * on, also while it plays. Paused or stopped, it is heard at the next play,
 * as `swapAudio` does. Playing, the sounding node fades out over
 * `SWAP_RAMP_S` while the new buffer fades in from the same place, read once
 * from the same clock: the position goes on without a jump, and the worker's
 * loop and its clock are not touched.
 */
export function swapBufferLive(buffer: AudioBuffer): void {
  const p = player;
  if (p === undefined) {
    return;
  }
  p.buffer = buffer;
  const old = p.node;
  if (old === undefined) {
    return;
  }
  const context = audioContext();
  const now = context.currentTime;
  const at = positionMs(p);
  const fadeOut = context.createGain();
  fadeOut.gain.setValueAtTime(1, now);
  fadeOut.gain.linearRampToValueAtTime(0, now + SWAP_RAMP_S);
  old.disconnect();
  old.connect(fadeOut).connect(context.destination);
  old.stop(now + SWAP_RAMP_S);
  const fadeIn = context.createGain();
  fadeIn.gain.setValueAtTime(0, now);
  fadeIn.gain.linearRampToValueAtTime(1, now + SWAP_RAMP_S);
  const node = context.createBufferSource();
  node.buffer = buffer;
  node.connect(fadeIn).connect(context.destination);
  node.start(now, at / 1000);
  p.node = node;
  p.startedAt = now;
  p.startOffsetMs = at;
}
