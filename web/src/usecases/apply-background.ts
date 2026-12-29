// V6.11 (P586; D-1173, D-1178, D-1182, D-1209, §6.9): "Apply": the short in the chosen room, whole, in its record. All
// of it happens inside `heldWhile`, which closes the short and opens it again. Nothing here throws: every ending is an
// answer, and is in the panel's state. The recording is only read; what is made lies in the short's `room/`.

import { FEATURES } from "../config/features";
import type { ClipId } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as frameStore from "../persistence/frame-store";
import * as opfs from "../persistence/opfs";
import * as roomFiles from "../persistence/room-files";
import type { BackgroundRecord, RoomRecord } from "../persistence/room-files";
import * as shortsRepo from "../persistence/shorts-repo";
import { type ApplyEnd, learnPace, type Paces, type Panel, panelOf, setBake, setPanel, setTitle, useBackgroundStore, type WallRef } from "../state/background-store";
import { useClipStore } from "../state/clip-store";
import { useShortsStore } from "../state/shorts-store";
import { type BakeProgress, type CutFiles, type Cutter, type Light, type Place, runBake, type TitleMade, type WallAsk } from "../workers/bake/bake-protocol";
import { bakedClipInfo, bakedParts, wholePart } from "../workers/render/baked";
import { pool } from "../workers/pool";
import type { Opened } from "./control-preview";
import { heldWhile } from "./one-heavy-thing";
import { blamesCut, closeStill, dropCut, type Footage, footageOf, keptCut, paceOf, showStill, toolOf } from "./still-background";
import { hasTitle, titleAskOf } from "./title-behind";
import { listWalls, wallToDraw } from "./wall-intake";

export type { ApplyEnd };

// ── The time ─────────────────────────────────────────────────────────────────

const MINUTE_MS = 60_000;
/** So many pictures of a step are looked at before its own speed counts: the first ones are slow. */
const SURE_AFTER = 60;

/** Rounded up to whole minutes, one at least. */
export const minutesOf = (ms: number): number => Math.max(Math.ceil(ms / MINUTE_MS), 1);

/** What a person is told is left. It grows only when it is really half a minute off: never up and down in turns. */
export function shownMinutes(before: number | undefined, leftMs: number): number {
  const now = minutesOf(leftMs);
  return before === undefined || now < before || leftMs > (before + 0.5) * MINUTE_MS ? now : before;
}

/** A picture's time in each step, as the panel says it. */
type Speed = ReturnType<typeof paceOf>;

/** How far both steps are together, and what is left: from the still's numbers, then from what was really done. */
export function clockOf(speed: Speed, now: () => number = () => performance.now()): (progress: BakeProgress) => { done: number; total: number; leftMs?: number } {
  const { compose } = speed;
  let stage: BakeProgress["stage"] | undefined;
  let began = 0;
  let from = 0;
  /** What a picture's cut weighs beside its drawing. Set once, so that the bar never goes back. */
  let weight: number | undefined;
  return (progress) => {
    const { done, total } = progress;
    if (progress.stage !== stage) {
      ({ stage } = progress);
      began = now();
      from = done;
    }
    const isCut = stage === "cut";
    const seen = done - from;
    const own = seen >= SURE_AFTER ? (now() - began) / seen : isCut ? speed.cut : compose;
    // Without a number the cut weighs twice the drawing: only the bar needs it.
    weight ??= isCut ? speed.cut || 2 * compose : 0;
    return {
      done: isCut ? done * weight : total * weight + done * compose,
      total: total * (weight + compose),
      ...(own === undefined ? {} : { leftMs: (total - done) * own + (isCut ? total * compose : 0) }),
    };
  };
}

/** How long the drawing of a stored cut takes, in milliseconds. */
export function drawingMs(cut: Pick<CutFiles, "cutter"> & { parts: readonly { frames: number }[] }, paces?: Paces): number {
  return cut.parts.reduce((sum, { frames }) => sum + frames, 0) * paceOf(cut.cutter, true, paces).compose;
}

/** What each step really takes, a picture (P589): the next time that is said is this computer's own. The first pictures count: they are part of every run. */
function paceKeeper(cutter: Cutter, now: () => number = () => performance.now()): (progress: BakeProgress) => void {
  let stage: BakeProgress["stage"] | undefined;
  let began = 0;
  let from = 0;
  return ({ stage: at, done, total }) => {
    if (at !== stage) {
      stage = at;
      began = now();
      from = done;
    }
    if (at !== "download" && done === total && done - from >= SURE_AFTER) {
      learnPace(at === "cut" ? cutter : "compose", { ms: (now() - began) / (done - from), whole: true });
    }
  };
}

// ── The record ───────────────────────────────────────────────────────────────

/** The room `background` stands in, as the panel's wishes; without its picture none is chosen: another is asked for (§10.1). */
async function wishesOf({ wall, place, cutter }: BackgroundRecord): Promise<Pick<Panel, "wall" | "place" | "cutter">> {
  const isHere = wall.kind === "ready" || (await listWalls().catch((): string[] => [])).includes(wall.sha16);
  return { wall: isHere ? wall : null, place, cutter };
}

/** Reads again what the clip's record names, for the panel. One that has not been used begins with the room there is. */
export async function lookAtRoom(clipId: ClipId): Promise<void> {
  const room = await roomFiles.readRoom(clipId).catch(() => undefined);
  const wishes = room?.background === undefined ? undefined : await wishesOf(room.background);
  if (useClipStore.getState().clipId === clipId) {
    const { still, step, place } = panelOf(clipId);
    const isUnused = still === undefined && step === undefined && place === undefined;
    setPanel(clipId, { room, ...(isUnused ? wishes : {}) });
  }
}

/** "Change it": the panel with the room there is, and its still: with the kept cut no tool is loaded. */
export async function changeIt(): Promise<void> {
  const { clipId } = useClipStore.getState();
  const background = clipId === undefined ? undefined : (await roomFiles.readRoom(clipId).catch(() => undefined))?.background;
  if (clipId === undefined || background === undefined) {
    return;
  }
  const wishes = await wishesOf(background);
  if (useClipStore.getState().clipId !== clipId) {
    return;
  }
  setPanel(clipId, { ...wishes, applied: undefined, problem: undefined });
  if (wishes.wall !== null) {
    await showStill(wishes.wall, wishes.cutter);
  }
}

/** The kept cut that no background uses (D-1209), if there is one. */
export function spareCut(room: RoomRecord | undefined): CutFiles | undefined {
  return Object.values(room?.cuts ?? {}).find(({ cutter }) => cutter !== room?.background?.cutter);
}

/** `room` without that cut. */
function withoutSpare(room: RoomRecord): RoomRecord {
  const used = room.background === undefined ? undefined : room.cuts?.[room.background.cutter];
  return { ...room, cuts: used === undefined ? {} : { [used.cutter]: used } };
}

/** "Delete the cut-out": the record first, then the files it no longer names. */
export async function deleteCut(): Promise<void> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined) {
    return;
  }
  closeStill();
  await roomFiles.changeRoom(clipId, withoutSpare).catch(() => false);
  await roomFiles.sweepRoom(clipId).catch(() => undefined);
  await lookAtRoom(clipId);
}

// ── The own room, and the new one again ──────────────────────────────────────

/** The list's picture is of the room before. */
async function posterIsOld(clipId: ClipId): Promise<void> {
  const row = useShortsStore.getState().rows.find((short) => short.clipId === clipId);
  if (row !== undefined) {
    await shortsRepo.markPosterStale(row.sourceId, row.shortId).catch(() => false);
  }
}

/** The short opened again with the background on, or off. Nothing is made. How it opened; `null`: it was not tried. */
async function turn(on: boolean): Promise<Opened | null> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined) {
    return null;
  }
  closeStill();
  setPanel(clipId, { applied: undefined, needsMb: undefined, problem: undefined });
  const run = await heldWhile(clipId, () => roomFiles.changeRoom(clipId, (room) => (room.background === undefined ? room : { ...room, background: { ...room.background, on } })), "swap").catch(() => "busy" as const);
  if (typeof run === "string") {
    setPanel(clipId, { applied: run });
    return null;
  }
  await posterIsOld(clipId);
  await lookAtRoom(clipId);
  return run.opened;
}

/** "Use my own room": the new one is kept. */
export async function ownRoom(): Promise<void> {
  await turn(false);
}

/** "Use the new background". */
export async function newRoomAgain(): Promise<void> {
  await turn(true);
}

/** What "Delete the new background" frees, in bytes. */
export function roomBytes({ background, cuts }: RoomRecord): number {
  return (background?.bytes ?? 0) + Object.values(cuts ?? {}).reduce((sum, { bytes }) => sum + bytes, 0);
}

/** "Delete the new background": the own room first, and its files only once the short is open on the recording. */
export async function deleteBackground(): Promise<void> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined) {
    return;
  }
  const isOn = (await roomFiles.readRoom(clipId).catch(() => undefined))?.background?.on === true;
  if (isOn && (await turn(false)) !== "open") {
    return;
  }
  closeStill();
  await roomFiles.changeRoom(clipId, roomFiles.withoutBackground).catch(() => false);
  await roomFiles.sweepRoom(clipId).catch(() => undefined);
  await lookAtRoom(clipId);
}

/** The camera's cuts that the stored face path knows, for each part, in microseconds of its file (D-1184). */
async function cameraCuts(clipId: ClipId, footage: Footage): Promise<number[][]> {
  const path = await frameStore.read(clipId).catch(() => undefined);
  const cuts = footage.at((path?.keys ?? []).filter(({ cut }) => cut));
  return footage.parts.map((_, n) => cuts.filter(({ part }) => part === n).map(({ atUs }) => atUs));
}

// ── The run ──────────────────────────────────────────────────────────────────

type Wish = { clipId: ClipId; wall: WallRef; picture: WallAsk; place: Place; cutter: Cutter; light: Light; speed: Speed; footage: Footage };

/** How much of the bar is full while the title's cutouts are made. */
const NEARLY = 0.99;
const titled = (room: RoomRecord, title: TitleMade | undefined): RoomRecord => (title === undefined || "none" in title ? room : roomFiles.withTitle(room, "background", { on: true, ...title }));

/** The whole job of the worker, and the record behind it. The short is closed. */
async function make(wish: Wish, signal: AbortSignal): Promise<ApplyEnd> {
  const { clipId, wall, picture, place, cutter, light, speed, footage } = wish;
  const record = await clipsRepo.get(clipId);
  if (record === undefined) {
    return "record_gone";
  }
  const cut = await keptCut(clipId, cutter);
  // D-1204: the title goes behind the person by itself, unless it was switched off for this short (4A-11).
  const isOff = (await roomFiles.readRoom(clipId))?.titles?.background?.on === false;
  const title = FEATURES.words_behind && hasTitle() && !isOff ? await titleAskOf(clipId, "background") : null;
  const id = roomFiles.newRoomId();
  const into = opfs.paths.roomBake(clipId, id);
  const clock = clockOf(speed);
  const keepPace = paceKeeper(cutter);
  let minutes: number | undefined;
  let isBegun = false;
  const result = await runBake(
    {
      job: "apply",
      tool: toolOf(cutter),
      parts: footage.parts,
      cuts: await cameraCuts(clipId, footage),
      cutter,
      wall: picture,
      place,
      light,
      intoCut: opfs.paths.roomCut(clipId, cutter),
      into,
      ...(cut === undefined ? {} : { cut }),
      ...(title === null ? {} : { title }),
    },
    {
      signal,
      // D-1209: from this moment on the cut stays, whatever happens to the drawing.
      onCut: (made) => roomFiles.changeRoom(clipId, (room) => roomFiles.withCut(room, made)),
      onProgress: (progress) => {
        if (progress.stage === "download") {
          return;
        }
        if (!isBegun && progress.done > 0) {
          isBegun = true;
          // A pass over the faces may have begun while the short was being closed (4C-7).
          void pool.cancel("vision").catch(() => undefined);
        }
        if (progress.stage === "title") {
          // The last seconds: nearly whole, and still to be cancelled.
          const { bake } = useBackgroundStore.getState();
          if (bake !== null && bake.total > 0) {
            setBake({ ...bake, done: bake.total * NEARLY });
          }
          return;
        }
        keepPace(progress);
        const { done, total, leftMs } = clock(progress);
        minutes = leftMs === undefined ? minutes : shownMinutes(minutes, leftMs);
        const { bake } = useBackgroundStore.getState();
        if (bake !== null) {
          setBake({ ...bake, stage: progress.stage, done, total, ...(minutes === undefined ? {} : { leftMs: minutes * MINUTE_MS }) });
        }
      },
    },
  );
  if ("failed" in result) {
    if (cut !== undefined && blamesCut(result.failed, cut)) {
      await dropCut(clipId, cutter);
    }
    if (result.failed !== "no_room") {
      return result.failed;
    }
    // A full disk keeps no cut that nothing uses.
    await roomFiles.changeRoom(clipId, withoutSpare).catch(() => false);
    return "no_space";
  }
  if (result.job !== "apply") {
    return "failed";
  }
  const { codec, sizes, bytes, paths } = result;
  const { partFiles } = bakedParts(record.short ?? wholePart(record.clipInfo, opfs.paths.clipSource(clipId)), paths);
  const background = { id, on: true, wall, place, cutter, sizes, bytes, light: result.light, clipInfo: bakedClipInfo(record.clipInfo, codec), partFiles };
  // The record last (D-1178), and only what is whole.
  const kept = await roomFiles.changeRoom(clipId, (room) => titled(roomFiles.withBackground(room, background), result.title)).catch((error: unknown) => (error instanceof opfs.OpfsError && error.kind === "quota" ? ("no_space" as const) : ("failed" as const)));
  if (kept !== true) {
    // With the clip's record gone no sweep ever comes to its room: the cut goes too.
    const isGone = kept === false && (await clipsRepo.get(clipId)) === undefined;
    await opfs.remove(isGone ? opfs.paths.roomDir(clipId) : into).catch(() => undefined);
    return kept === false ? "record_gone" : kept;
  }
  setTitle(clipId, { ended: result.title !== undefined && "none" in result.title ? result.title.none : undefined });
  await posterIsOld(clipId);
  return "done";
}

/** Everything that can be known before the short is closed: a wish, or why there is none. */
async function wishOf(clipId: ClipId): Promise<Wish | { end: ApplyEnd; needsMb?: number }> {
  const { wall, place, cutter, still } = panelOf(clipId);
  if (wall === null || place === undefined || still === undefined) {
    return { end: "failed" };
  }
  const [picture, footage, cut, record, free] = await Promise.all([wallToDraw(wall), footageOf(clipId), keptCut(clipId, cutter), clipsRepo.get(clipId), opfs.freeBytes()]);
  if (picture === null) {
    return { end: "wall" };
  }
  if (footage === null || record === undefined) {
    return { end: "record_gone" };
  }
  const hasCut = cut !== undefined;
  const ms = (record.short?.partFiles ?? []).reduce((sum, { covers }) => sum + covers.end - covers.start, 0);
  const needed = roomFiles.roomNeeded(ms > 0 ? ms : record.clipInfo.duration, hasCut);
  if (free !== null && free < needed) {
    return { end: "no_room", needsMb: Math.ceil(needed / 1e6) };
  }
  return { clipId, wall, picture, place, cutter, light: still.light, speed: paceOf(cutter, hasCut), footage };
}

async function apply(clipId: ClipId): Promise<{ end: ApplyEnd; needsMb?: number }> {
  // Its worker reads the same recording, and holds a graphics device.
  closeStill();
  const wish = await wishOf(clipId);
  if ("end" in wish) {
    return wish;
  }
  const run = await heldWhile(clipId, (signal) => make(wish, signal));
  if (typeof run === "string") {
    return { end: run };
  }
  if (run.opened !== "held") {
    // What the new one replaced, or what a run that ended early left.
    await roomFiles.sweepRoom(clipId).catch(() => undefined);
  }
  return { end: run.opened === "held" && run.done === "done" ? "held_elsewhere" : run.done };
}

/** "Apply", with the panel's wall, place and cutter, on the open short. */
export async function applyBackground(): Promise<ApplyEnd> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined) {
    return "failed";
  }
  setPanel(clipId, { applied: undefined, needsMb: undefined, unfinished: undefined, problem: undefined });
  const { end, needsMb } = await apply(clipId).catch((): { end: ApplyEnd; needsMb?: number } => ({ end: "failed" }));
  if (useClipStore.getState().clipId === clipId) {
    setPanel(clipId, { applied: end, needsMb });
    await lookAtRoom(clipId);
  }
  return end;
}
