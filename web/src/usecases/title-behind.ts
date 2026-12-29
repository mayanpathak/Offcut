// V6.11 (P601; D-1199, D-1203 to D-1205, §6.9): the opening title behind the person, by the one switch. Its cutouts are
// made when they are missing: by the cutter on the own room, without a model for a new background. That is done in the
// frame of a new background (`heldWhile`): nothing changes the short meanwhile, no other tab opens it, and every way out
// ends it. The switch alone only writes the record and has the scene made again. Nothing here throws.

import { FEATURES } from "../config/features";
import type { ClipId } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as frameStore from "../persistence/frame-store";
import * as opfs from "../persistence/opfs";
import * as roomFiles from "../persistence/room-files";
import type { RoomRecord } from "../persistence/room-files";
import { type ApplyEnd, panelOf, setBake, setTitle, showsNewRoom, useBackgroundStore } from "../state/background-store";
import { effectiveNow, forBake } from "../state/blockers";
import { listedItems, useClipStore } from "../state/clip-store";
import { type BakeProgress, runBake, type TitleAsk, type TitleFrom, type TitleMade, type TitleRecord } from "../workers/bake/bake-protocol";
import { pool, WorkerCallError, whenFree } from "../workers/pool";
import type { TitleState } from "../workers/render/with-matte";
import { wholePart } from "../workers/render/baked";
import { titleAgain } from "./drawn-media";
import { heldWhile } from "./one-heavy-thing";
import { effectiveLook } from "./look-defaults";
import { undoFailedChange } from "./review-update";
import { footageOf, keptCut, toolOf } from "./still-background";
import { MARGIN_MS, TITLE_MS, titleSeconds } from "./title-seconds";
import { rulesHookRow } from "./toggle-rules-hook";

type Over = "own" | "background";
/** The room that the short is drawn in now: each keeps its own cutouts (D-1203). */
const overNow = (): Over => (showsNewRoom() ? "background" : "own");

/** Whether the open short shows an opening title: the plan's, or the one the scene adds. */
export function hasTitle({ plan, planKept, edit } = useClipStore.getState()): boolean {
  const added = rulesHookRow(plan, planKept, edit, effectiveLook(FEATURES, edit.look) !== undefined);
  return added?.on === true || listedItems(plan, planKept, FEATURES.ai_plan).some(({ id, kind }) => kind === "hook_title" && (edit.event_overrides[id] ?? true));
}

/** The seconds of the open short's title in its files; `null`: no such short, or no part holds them. */
export async function titleAskOf(clipId: ClipId, over: Over, marginMs: number = MARGIN_MS[over]): Promise<TitleAsk | null> {
  const [record, { timeMap }] = [await clipsRepo.get(clipId), useClipStore.getState()];
  return record === undefined || timeMap === undefined ? null : titleSeconds({ timeMap, shownMs: TITLE_MS, marginMs, media: record.short ?? wholePart(record.clipInfo, opfs.paths.clipSource(clipId)) });
}

/** Whether the cutouts there are of this very room, whole, and of the seconds that the title shows now. */
async function isOfNow(clipId: ClipId, over: Over, title: TitleRecord, room: RoomRecord): Promise<boolean> {
  const folder = over === "own" ? undefined : room.background === undefined ? "" : `${opfs.paths.roomBake(clipId, room.background.id)}/`;
  const needed = await titleAskOf(clipId, over, 0);
  const isCut = needed?.spans.every(({ part, fromUs, toUs }) => title.spans.some((span) => span.part === part && span.fromUs <= fromUs && span.toUs >= toUs)) === true;
  return isCut && (folder === undefined || title.path.startsWith(folder)) && ((await opfs.size(title.path)) ?? 0) > 0;
}

/** What the worker makes the cutouts from, and where they go; `null`: what they need is not there. */
async function wayOf(clipId: ClipId, over: Over, room: RoomRecord | undefined): Promise<{ from: TitleFrom; into: string } | null> {
  const footage = await footageOf(clipId);
  if (footage === null) {
    return null;
  }
  const { parts } = footage;
  if (over === "own") {
    const path = await frameStore.read(clipId).catch(() => undefined);
    const cuts = footage.at((path?.keys ?? []).filter(({ cut }) => cut));
    const { cutter } = panelOf(clipId);
    return { from: { room: "own", parts, cuts: parts.map((_, n) => cuts.filter(({ part }) => part === n).map(({ atUs }) => atUs)), cutter }, into: opfs.paths.roomTitle(clipId, roomFiles.newRoomId()) };
  }
  const background = room?.background;
  const cut = background === undefined ? undefined : await keptCut(clipId, background.cutter);
  return background === undefined || cut === undefined
    ? null
    : { from: { room: "baked", parts, cut, place: background.place, paths: background.partFiles.map(({ path }) => path) }, into: opfs.paths.roomBake(clipId, background.id) };
}

/** How long is left, from the pictures that are done: said only once some are. */
function tell(clipId: ClipId, { stage, done, total }: BakeProgress, began: number): void {
  const { bake } = useBackgroundStore.getState();
  if (bake?.clipId === clipId && stage === "title") {
    const leftMs = done < 4 ? undefined : ((performance.now() - began) / done) * (total - done);
    setBake({ ...bake, done, total, ...(leftMs === undefined ? {} : { leftMs }) });
  }
}

/** The cutouts made, and in the record with `on`. The short is closed meanwhile and open again after it. */
async function make(clipId: ClipId, over: Over, on: boolean): Promise<ApplyEnd | "too_big"> {
  const ask = await titleAskOf(clipId, over);
  if (ask === null) {
    return "failed";
  }
  const start = performance.now();
  const run = await heldWhile(
    clipId,
    async (signal): Promise<ApplyEnd | "too_big"> => {
      const way = await wayOf(clipId, over, await roomFiles.readRoom(clipId));
      if (way === null) {
        return "failed";
      }
      const began = { ms: 0 };
      const result = await runBake(
        { job: "title", tool: toolOf(way.from.room === "own" ? way.from.cutter : way.from.cut.cutter), ask, ...way },
        {
          signal,
          onProgress: (progress) => {
            began.ms = began.ms === 0 || progress.done === 0 ? performance.now() : began.ms;
            tell(clipId, progress, began.ms);
          },
        },
      );
      if ("failed" in result) {
        return result.failed;
      }
      const made: TitleMade = result.job === "title" ? result.title : { none: "failed" };
      if ("none" in made) {
        return made.none;
      }
      return (await roomFiles.changeRoom(clipId, (room) => roomFiles.withTitle(room, over, { on, ...made }))) ? "done" : "record_gone";
    },
    "title",
  );
  if (typeof run === "string") {
    return run;
  }
  if (run.opened !== "held") {
    await roomFiles.sweepRoom(clipId).catch(() => undefined);
  }
  if (run.done === "done" && over === "own") {
    useBackgroundStore.setState({ titleMs: performance.now() - start });
  }
  return run.opened === "held" && run.done === "done" ? "held_elsewhere" : run.done;
}

/** The store as the record has it, and the scene made again with it (D-1205): no step of the undo history. */
async function drawAgain(clipId: ClipId): Promise<void> {
  await titleAgain(clipId);
  await undoFailedChange();
}

/** What the switch or the still came to, in the store; a cancel is nobody's fault. */
function tellEnd(clipId: ClipId, ended: ApplyEnd | "too_big"): void {
  setTitle(clipId, { ended: ended === "done" || ended === "cancelled" ? undefined : ended });
}

/** Whether something else is at work on this short or this computer. */
const isBusy = (clipId: ClipId): boolean => useBackgroundStore.getState().bake !== null || forBake() !== null || useClipStore.getState().clipId !== clipId || useClipStore.getState().status !== "ready";

async function set(clipId: ClipId, on: boolean, isAnew: boolean): Promise<ApplyEnd | "too_big"> {
  if (isBusy(clipId)) {
    return "busy";
  }
  const over = overNow();
  const room = await roomFiles.readRoom(clipId);
  const title = room?.titles?.[over];
  if (on && (room === undefined || title === undefined || isAnew || !(await isOfNow(clipId, over, title, room)))) {
    return make(clipId, over, true);
  }
  if (title !== undefined && !(await roomFiles.changeRoom(clipId, (now) => (now.titles?.[over] === undefined ? now : roomFiles.withTitle(now, over, { ...now.titles[over], on }))))) {
    return "record_gone";
  }
  await drawAgain(clipId);
  return "done";
}

/** The switch; `isAnew`: "Put it behind again", whatever is there. How it went is in the store too. */
export async function setTitleBehind(on: boolean, isAnew = false): Promise<ApplyEnd | "too_big"> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined || !FEATURES.words_behind) {
    return "failed";
  }
  setTitle(clipId, { ended: undefined });
  const ended = await set(clipId, on, isAnew).catch(() => "failed" as const);
  tellEnd(clipId, ended);
  await lookAtTitle();
  return ended;
}

/** On Free the scene has no cutouts: why the title cannot stand behind is known from the still alone. */
const isCreator = (): boolean => effectiveNow()?.plan === "creator";

/** Reads again whether the switch is on, and asks the scene where its title stands. After every scene of the open short. */
export async function lookAtTitle(): Promise<void> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined) {
    return;
  }
  const over = overNow();
  const [room, state] = await Promise.all([roomFiles.readRoom(clipId).catch(() => undefined), whenFree(() => pool.render.titleState({})).catch(() => undefined)]);
  if (useClipStore.getState().clipId === clipId && over === overNow()) {
    const title = room?.titles?.[over];
    setTitle(clipId, { on: title?.on === true, hasCutouts: title !== undefined, ...(typeof state === "string" && isCreator() ? { state } : {}) });
  }
}

/** The middle of the title's time: every line of it has come. */
const SEEN_AT_MS = 1_000;

/** How long the short may take to be on the screen again after its cutouts were made. */
const SHOWN_WAIT_MS = 20_000;
const SHOWN_RETRY_MS = 100;

/** `ask`, again while the short that was just closed is not drawn yet. Its worker reads it for longer than `whenFree` waits; its scene and its canvas come after that. */
async function onceShown<T>(clipId: ClipId, ask: () => Promise<T>): Promise<T> {
  const until = performance.now() + SHOWN_WAIT_MS;
  for (;;) {
    try {
      return await whenFree(ask);
    } catch (error) {
      const isYetToCome = error instanceof WorkerCallError && ["Busy", "NoSession", "NoScene", "NoCanvas"].includes(error.failure.detail ?? "");
      if (!isYetToCome || performance.now() >= until || useClipStore.getState().clipId !== clipId) {
        throw error;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, SHOWN_RETRY_MS));
  }
}

/** "See it", on Free (AC-30): one still with the title behind the person, or why it cannot stand there. The export stays as it is. */
export async function seeTitle(): Promise<void> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined || !FEATURES.words_behind) {
    return;
  }
  setTitle(clipId, { ended: undefined, still: undefined, state: undefined });
  const ended = await (async (): Promise<ApplyEnd | "too_big"> => {
    if (isBusy(clipId)) {
      return "busy";
    }
    const room = await roomFiles.readRoom(clipId);
    const held = room?.titles?.own;
    if (room === undefined || held === undefined || !(await isOfNow(clipId, "own", held, room))) {
      // Kept as switched off: nobody asked for it in their video.
      const made = await make(clipId, "own", held?.on ?? false);
      if (made !== "done") {
        return made;
      }
    }
    const title = (await roomFiles.readRoom(clipId))?.titles?.own;
    if (title === undefined) {
      return "failed";
    }
    const { path, spans, grid } = title;
    const seen = await onceShown(clipId, () => pool.render.titleStill({ atMs: SEEN_AT_MS, behind: { path, spans, grid } }));
    if (useClipStore.getState().clipId !== clipId) {
      return "cancelled";
    }
    if (typeof seen === "string") {
      setTitle(clipId, { state: seen satisfies TitleState });
    } else if (seen instanceof ImageBitmap) {
      setTitle(clipId, { still: seen });
    }
    return "done";
  })().catch(() => "failed" as const);
  // Another short is open by now: the one entry is that one's.
  if (useClipStore.getState().clipId === clipId) {
    tellEnd(clipId, ended);
  }
}
