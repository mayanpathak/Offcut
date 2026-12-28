// V6.11 (P584; D-1173, D-1189, D-1215, §6.9): the still picture of the panel "Background": the person in the chosen
// wall, moved by three sliders. One job at a time beside the paused preview: the still, or the empty room (D-1195). It
// is closed by play, an export, "Apply", another tab of the panel, another short and five minutes of rest; the last
// still stays, and a slider moved after that starts the job again. Nothing here throws: every ending is in the store.

import cutout from "../config/models/cutout.json";
import type { ClipId, ClipInfo, FrameKey } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as frameStore from "../persistence/frame-store";
import * as opfs from "../persistence/opfs";
import { changeRoom, readRoom, type WallRef, wholeCut, withoutCut } from "../persistence/room-files";
import { learnPace, type Paces, type Panel, panelOf, type Refusal, setPanel, type StillStep, useBackgroundStore } from "../state/background-store";
import { useClipStore } from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { usePreviewStore } from "../state/preview-store";
import { type BakeFailure, type BakePart, type BakeProgress, type CutFiles, type Cutter, type Fact, type LookAsk, type OpenLook, openLook, type PartSpan, type Place, type Tool, type WallAsk } from "../workers/bake/bake-protocol";
import { PLACE, SHORT } from "../workers/bake/look-numbers";
import { readTop } from "../workers/render/text-top";
import { pause } from "./control-preview";
import { holdReadForExport, readsOf, readWholeForExport } from "./frame-clip";
import { unreadAsPartial } from "./frame-unread";
import { isPoor } from "./poor-recording";
import { settled, undoFailedChange } from "./review-update";
import { saveEmptyRoom } from "./save-empty-room";
import { wallToDraw } from "./wall-intake";

/** The drawing's graphics device is let go after so long without a slider moved (D-1173). */
export const REST_MS = 5 * 60_000;

/** The cutout tool of `cutter`, as `cutout.json` names it. */
export function toolOf(cutter: Cutter): Tool {
  const { path, bytes, sha256 } = cutout[cutter];
  return { url: `/${path}`, bytes, sha256 };
}
/** What loading it costs, in the megabytes a person reads. */
export const toolMegabytes = (cutter: Cutter): number => Math.round(cutout[cutter].bytes / 1e6);

// ── The sliders ──────────────────────────────────────────────────────────────

type Shown = Pick<ClipInfo, "display_width" | "display_height">;
/** Each from 0 to 100. `side`: to the right the person goes right. `bottom`: the further, the higher the cut. */
export type Sliders = { size: number; side: number; bottom: number };
/** The cut at the bottom goes up to here, as a share of the recording's height. */
const FOOT_LEAST = 0.3;

const clamp = (value: number, least: number, most: number): number => Math.min(Math.max(value, least), most);

/** How small and how large the person may be: §7.1's own limits. */
function sizes({ display_width: w, display_height: h }: Shown): { least: number; most: number } {
  const cover = SHORT.w / w;
  const least = Math.max(cover, w > h ? (PLACE.wideMin * SHORT.w) / h : 0);
  return { least, most: Math.max((PLACE.most * SHORT.w) / Math.min(w, h), least) };
}

export const isSamePlace = (a: Place, b: Place): boolean => a.s === b.s && a.cx === b.cx && a.foot === b.foot;

/** `place` inside the recording: nothing beside its edges is ever shown. */
export function heldPlace(place: Place, video: Shown): Place {
  const { least, most } = sizes(video);
  const { display_width: w, display_height: h } = video;
  const s = clamp(place.s, least, most);
  const half = SHORT.w / 2 / s;
  return { ...place, s, cx: clamp(place.cx, half, Math.max(w - half, half)), foot: clamp(place.foot, FOOT_LEAST * h, h) };
}

/** The room there is to the sides, in pixels of the recording. */
const sideRoom = ({ s }: Place, { display_width: w }: Shown): number => Math.max(w - SHORT.w / s, 0);
/** Whether "Left and right" does anything: a recording that just fills the width cannot be moved. */
export const movesAside = (place: Place, video: Shown): boolean => sideRoom(place, video) >= 1;

export function slidersOf(place: Place, video: Shown): Sliders {
  const { least, most } = sizes(video);
  const { display_width: w, display_height: h } = video;
  const room = sideRoom(place, video);
  const share = (part: number, whole: number): number => clamp(Math.round((100 * part) / whole), 0, 100);
  return {
    size: most > least ? share(place.s - least, most - least) : 0,
    side: room >= 1 ? share(w - SHORT.w / 2 / place.s - place.cx, room) : 50,
    bottom: share(h - place.foot, h * (1 - FOOT_LEAST)),
  };
}

/** `place` with one slider moved; what the others say stays, as far as the recording reaches. */
export function placeWith(place: Place, video: Shown, { size, side, bottom }: Partial<Sliders>): Place {
  const { least, most } = sizes(video);
  const { display_width: w, display_height: h } = video;
  const s = size === undefined ? place.s : least + (size / 100) * (most - least);
  const cx = side === undefined ? place.cx : w - SHORT.w / 2 / s - (side / 100) * sideRoom(place, video);
  const foot = bottom === undefined ? place.foot : h - (bottom / 100) * h * (1 - FOOT_LEAST);
  return heldPlace({ ...place, s, cx, foot }, video);
}

// ── What a job is asked with ─────────────────────────────────────────────────

/** The recording's files of an open clip or short, its own seconds in each, and the stored face path's keys there (4A-4). */
export type Footage = { parts: BakePart[]; spans: PartSpan[]; at: (keys: readonly FrameKey[]) => LookAsk["keys"] };

/** `null` when the record is gone or its files do not hold its parts. */
export async function footageOf(clipId: ClipId): Promise<Footage | null> {
  const record = await clipsRepo.get(clipId);
  if (record === undefined) {
    return null;
  }
  const { clipInfo, short } = record;
  const { video_codec_string: codec, display_width: width, display_height: height, rotation } = clipInfo;
  const paths = short?.partFiles.map(({ path }) => path) ?? [opfs.paths.clipSource(clipId)];
  const reads = readsOf(clipId, { clipInfo, ...(short === undefined ? {} : { short: { assembly: short.assembly, partFiles: short.partFiles } }) }).files.map((read) => ({ ...read, part: paths.indexOf(read.path) }));
  if (reads.length === 0) {
    return null;
  }
  return {
    parts: paths.map((path) => ({ path, codec, width, height, rotation })),
    spans: reads.map(({ part, startsAt, fromMs, toMs }) => ({ part, fromUs: (fromMs - startsAt) * 1000, toUs: (toMs - startsAt) * 1000 })),
    // A key's time is the clip's own clock, on which the parts follow each other.
    at: (keys) =>
      keys.flatMap((key) => {
        const read = reads.find(({ at, fromMs, toMs }) => key.at >= at && key.at < at + toMs - fromMs);
        return read === undefined ? [] : [{ part: read.part, atUs: (key.at - read.at + read.fromMs - read.startsAt) * 1000, key }];
      }),
  };
}

// ── The time (P589; D-1182, D-1183) ──────────────────────────────────────────

/** A picture's drawing before this computer has shown its own (TE-89). */
const DRAWING_MS = 40;
/** A still times the model and the drawing alone. A whole run reads, repairs and writes as well: so many times that (P589, measured). */
const WHOLE = { best: 1.4, fast: 1.8, compose: 1.6 };
/** A cutter that has not run yet, by what the other one takes; on the careful side (C3-17). */
const BESIDE: Record<Cutter, number> = { best: 1 / 0.42, fast: 0.64 };
/** Over so many times the short's length a cutter is not offered. */
const TOO_LONG = 10;

const otherOf = (cutter: Cutter): Cutter => (cutter === "best" ? "fast" : "best");

/** What a picture costs with `cutter`, in milliseconds. `cut`: 0 with a stored cut; absent when nothing is known yet. */
export function paceOf(cutter: Cutter, hasCut: boolean, paces: Paces = useBackgroundStore.getState().paces): { cut?: number; compose: number } {
  const beside = paces[otherOf(cutter)]?.ms;
  const cut = hasCut ? 0 : (paces[cutter]?.ms ?? (beside === undefined ? undefined : beside * BESIDE[cutter]));
  return { ...(cut === undefined ? {} : { cut }), compose: paces.compose?.ms ?? DRAWING_MS };
}

/** How long "Apply" takes with each cutter. `ms` is absent when nothing is known of it yet; `isTooSlow` only by a number. */
export type Times = Record<Cutter, { ms?: number; isTooSlow: boolean }>;
export function timesOf({ still, room }: Pick<Panel, "still" | "room">, { duration }: Pick<ClipInfo, "duration">, paces?: Paces): Times {
  const of = (cutter: Cutter): Times[Cutter] => {
    const { cut, compose } = paceOf(cutter, room?.cuts?.[cutter] !== undefined, paces);
    if (cut === undefined || still === undefined) {
      return { isTooSlow: false };
    }
    const ms = still.frames * (cut + compose);
    return { ms, isTooSlow: ms > TOO_LONG * duration };
  };
  return { best: of("best"), fast: of("fast") };
}

/** The other cutter. Its tool is loaded when a still or "Apply" needs it, not before; with its cut kept none is needed. */
export function chooseCutter(cutter: Cutter): void {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined || panelOf(clipId).cutter === cutter) {
    return;
  }
  closeStill();
  setPanel(clipId, { cutter, problem: undefined });
  const { wall, still, room } = panelOf(clipId);
  if (wall !== null && still !== undefined && still.cutter !== cutter && room?.cuts?.[cutter] !== undefined) {
    void showStill(wall, cutter);
  }
}

// ── What is refused (P588) ───────────────────────────────────────────────────

/** Of two reasons the first is said (D-1190's order). */
const REFUSING = ["two_people", "head_cut", "nobody"] as const;

/**
 * Whether the short shows two pictures or a screen (D-1191): a key with the layout `Split`; or, once the whole short
 * was read, a stretch shown whole in which no face was found. That is only ever a screen (`layout.rs`); a stretch shown
 * whole with a face in it may be a doubt, and refuses nobody.
 */
export function showsScreen({ keys, outcome, found }: Pick<frameStore.StoredFrame, "keys" | "outcome" | "found">): boolean {
  return keys.some(({ at, layout }, i) => layout.kind === "split" || (layout.kind === "fit" && outcome === "ok" && !found.some((one) => one >= at && one < (keys[i + 1]?.at ?? Infinity))));
}

/** Why the first still refuses the short. Two patches where no face was followed are things, not people; one stray find (a pattern, a poster) is none. */
function refusalOf(facts: readonly Fact[], stored: frameStore.StoredFrame | undefined): Refusal | undefined {
  const why = REFUSING.find((one) => facts.includes(one));
  const isFaceless = stored !== undefined && stored.outcome !== "partial" && stored.found.length <= 1 && stored.keys.every(({ zone }) => zone === null);
  return why === "two_people" && isFaceless ? "nobody" : why;
}

/** The person has seen themselves in a new room of this short, or has made one: that is not taken back. */
async function isAccepted(clipId: ClipId): Promise<boolean> {
  const room = await readRoom(clipId);
  return panelOf(clipId).still !== undefined || room?.background !== undefined || Object.keys(room?.cuts ?? {}).length > 0;
}

/** When the panel opens: what is known of the short already refuses it, before anybody presses anything. */
export async function refuseEarly(clipId: ClipId): Promise<void> {
  const [stored, accepted] = await Promise.all([frameStore.read(clipId), isAccepted(clipId)]).catch(() => [undefined, true] as const);
  if (stored !== undefined && !accepted && showsScreen(stored) && useClipStore.getState().clipId === clipId) {
    setPanel(clipId, { refused: "split" });
  }
}

/** D-1167's limits on the short's own files. The worker cannot tell it: this is the page's rule. */
async function isBlurry(clipId: ClipId): Promise<boolean> {
  const record = await clipsRepo.get(clipId);
  if (record === undefined) {
    return false;
  }
  const { clipInfo, short } = record;
  const picture = { width: clipInfo.display_width, height: clipInfo.display_height };
  if (short === undefined) {
    return isPoor({ ...picture, bytes: record.sourceBytes, durationMs: clipInfo.duration });
  }
  const bytes = await Promise.all(short.partFiles.map(({ path }) => opfs.size(path)));
  return isPoor({ ...picture, bytes: bytes.reduce<number>((sum, one) => sum + (one ?? 0), 0), durationMs: short.partFiles.reduce((sum, { covers }) => sum + covers.end - covers.start, 0) });
}

// ── The one job ──────────────────────────────────────────────────────────────

type Job = {
  kind: "still" | "room";
  clipId: ClipId;
  stop: AbortController;
  cutter: Cutter;
  /** The still's: open once its first answer is there. */
  open?: OpenLook;
  /** The wall that the worker has. It is read again only when it is another object. */
  wall?: { ref: WallRef; ask: WallAsk };
  drawing?: true;
  rest?: ReturnType<typeof setTimeout>;
  unwatch?: () => void;
};
let job: Job | undefined;

const isSame = (a: WallRef, b: WallRef): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Ends whatever runs or is open. The last still and the place stay. */
export function closeStill(): void {
  const { clipId, stop, rest, unwatch } = job ?? {};
  job = undefined;
  clearTimeout(rest);
  unwatch?.();
  stop?.abort();
  if (clipId !== undefined && useBackgroundStore.getState().panel?.clipId === clipId) {
    setPanel(clipId, { step: undefined, saving: undefined });
  }
}

/** D-1173's list, as far as a store says it; the panel closes the job when it goes, "Apply" before it begins. */
function watchEvents(mine: Job): () => void {
  const over = [
    usePreviewStore.subscribe(({ status }) => {
      if (status === "playing" || status === "locked") {
        closeStill();
      }
    }),
    useExportStore.subscribe(({ status }) => {
      if (!["idle", "done", "failed"].includes(status)) {
        closeStill();
      }
    }),
    useClipStore.subscribe(({ clipId }) => {
      if (clipId !== mine.clipId) {
        closeStill();
      }
    }),
  ];
  return () => over.forEach((stop) => stop());
}

function rested(mine: Job): void {
  clearTimeout(mine.rest);
  mine.rest = setTimeout(closeStill, REST_MS);
}

/** The job that runs before, if any, ended; a preview that plays, paused; the events watched. `null`: something else has begun meanwhile. */
async function begin(kind: Job["kind"], clipId: ClipId, cutter: Cutter, first: Partial<Panel>): Promise<Job | null> {
  closeStill();
  const mine: Job = { kind, clipId, cutter, stop: new AbortController() };
  job = mine;
  setPanel(clipId, first);
  await pause();
  if (job !== mine) {
    return null;
  }
  mine.unwatch = watchEvents(mine);
  return mine;
}

const stepOf = ({ stage, done, total }: BakeProgress): StillStep => (stage === "download" && done < total ? { percent: Math.floor((100 * done) / total) } : "cutting");

/** What a job says of its end, if it is still the one that runs. */
function fails(mine: Job, said: Partial<Panel>): void {
  if (job === mine) {
    closeStill();
    setPanel(mine.clipId, said);
  }
}

/** The kept cut, if it is whole. One that is not is taken out of the record: the person is then cut out again (P587). */
export async function keptCut(clipId: ClipId, cutter: Cutter): Promise<CutFiles | undefined> {
  const room = await readRoom(clipId);
  const cut = await wholeCut(room, cutter);
  if (cut === undefined && room?.cuts?.[cutter] !== undefined) {
    await dropCut(clipId, cutter);
  }
  return cut;
}
export const dropCut = (clipId: ClipId, cutter: Cutter): Promise<boolean> => changeRoom(clipId, (room) => withoutCut(room, cutter)).catch(() => false);
/** A kept cut with which something has failed once, by its first file. */
const doubted = new Set<string>();
/**
 * Whether the kept cut is not tried again. One that cannot be read is at fault itself. "failed" says no more than that
 * something did, the chip or the wall as well: it takes a second time, since a new cut takes minutes (D-1209, P595).
 */
export function blamesCut(why: BakeFailure, { parts }: CutFiles): boolean {
  const name = parts[0]?.matte ?? "";
  if (why === "decode" || (why === "failed" && doubted.delete(name))) {
    return true;
  }
  if (why === "failed") {
    doubted.add(name);
  }
  return false;
}

/**
 * The face path read whole, as an export does it; but here the editor is open. That call sets the scene of the edit it
 * found, so a change made meanwhile could end up under an older picture: then the scene is set once more, from what the
 * short holds, in the line of its changes (P595).
 */
async function readWhole(clipId: ClipId, signal: AbortSignal): Promise<void> {
  const holds = () => {
    const { edit, plan, timeMap } = useClipStore.getState();
    return [edit, plan, timeMap] as const;
  };
  await settled();
  const before = holds();
  await readWholeForExport(clipId, signal);
  await settled();
  const now = useClipStore.getState();
  if (now.clipId === clipId && now.failure === undefined && usePreviewStore.getState().status !== "locked" && holds().some((one, i) => one !== before[i])) {
    await undoFailedChange();
  }
}

/**
 * The person in front of `wall`: with the job open one more drawing, else the job from its start. The panel's state says
 * how it goes. `chosen`: the way that "Apply" will take, where the picture on the page is another one's.
 */
export async function showStill(wall: WallRef, cutter: Cutter, chosen = cutter): Promise<void> {
  const { clipId, clipInfo } = useClipStore.getState();
  if (clipId === undefined || clipInfo === undefined || panelOf(clipId).refused !== undefined) {
    return;
  }
  setPanel(clipId, { wall, cutter: chosen, problem: undefined });
  if (job?.kind === "still" && job.clipId === clipId && job.cutter === cutter) {
    // Before its first answer the job finds the new wall in the panel by itself.
    await draw(job);
    return;
  }
  const mine = await begin("still", clipId, cutter, { step: "reading" });
  if (mine === null) {
    return;
  }
  const { signal } = mine.stop;
  try {
    // D-1215: what an export calls first, so that the place is found from the whole path.
    holdReadForExport(clipId);
    await unreadAsPartial(clipId);
    await readWhole(clipId, signal);
    const [ask, footage, stored, textTop, cut, accepted, blurry] = await Promise.all([
      wallToDraw(wall),
      footageOf(clipId),
      frameStore.read(clipId),
      readTop(clipId),
      keptCut(clipId, cutter),
      isAccepted(clipId),
      isBlurry(clipId).catch(() => false),
    ]);
    if (job !== mine) {
      return;
    }
    if (ask === null || footage === null) {
      fails(mine, { problem: ask === null ? "wall" : "failed" });
      return;
    }
    if (!accepted && stored !== undefined && showsScreen(stored)) {
      fails(mine, { refused: "split" });
      return;
    }
    setPanel(clipId, { step: "cutting" });
    // Without the automatic place it is asked for first: "Back to automatic" needs it.
    const { place, auto } = panelOf(clipId);
    const given = auto === undefined ? undefined : place;
    const open = openLook(
      {
        tool: toolOf(cutter),
        parts: footage.parts,
        spans: footage.spans,
        keys: footage.at(stored?.keys ?? []),
        cutter,
        wall: ask,
        ...(textTop === undefined ? {} : { textTop }),
        ...(cut === undefined ? {} : { cut }),
        ...(given === undefined ? {} : { place: given }),
      },
      {
        signal,
        onProgress: (progress) => {
          // With a still of this cutter on the page its tool was loaded before: it comes from the browser's own store in a moment.
          if (job === mine && panelOf(clipId).still?.cutter !== cutter) {
            setPanel(clipId, { step: stepOf(progress) });
          }
        },
      },
    );
    const first = await open.first;
    if (job !== mine) {
      if (!("failed" in first)) {
        first.still.close();
      }
      return;
    }
    if ("failed" in first) {
      if (cut !== undefined && blamesCut(first.failed, cut)) {
        await dropCut(clipId, cutter);
      }
      fails(mine, { problem: first.failed });
      return;
    }
    const refused = accepted ? undefined : refusalOf(first.facts, stored);
    if (refused !== undefined) {
      first.still.close();
      fails(mine, { refused });
      return;
    }
    const { still: picture, place: found, ...rest } = first;
    const facts: Fact[] = blurry ? [...rest.facts, "blurry"] : rest.facts;
    mine.open = open;
    mine.wall = { ref: wall, ask };
    if (rest.cutMs > 0) {
      learnPace(cutter, { ms: rest.cutMs * WHOLE[cutter], whole: false });
    }
    if (rest.composeMs > 0) {
      learnPace("compose", { ms: rest.composeMs * WHOLE.compose, whole: false });
    }
    const panel = panelOf(clipId);
    setPanel(clipId, { step: undefined, still: { ...rest, facts, picture, wall, cutter }, place: panel.place ?? found, auto: panel.auto ?? found });
    // Too slow here with this one: the other is the choice, if it is not too slow as well.
    const times = timesOf(panelOf(clipId), clipInfo);
    if (times[cutter].isTooSlow && !times[otherOf(cutter)].isTooSlow) {
      setPanel(clipId, { cutter: otherOf(cutter) });
    }
    rested(mine);
    // A slider or a wall may have moved while the first picture was made.
    await draw(mine, given ?? found);
  } catch {
    fails(mine, { problem: "failed" });
  }
}

/** Draws until the picture is what the panel asks for: while one is drawn only the newest wish waits. `at`: where the picture stands now. */
async function draw(mine: Job, at?: Place): Promise<void> {
  const { clipId, open } = mine;
  if (open === undefined) {
    return;
  }
  rested(mine);
  if (mine.drawing === true) {
    return;
  }
  mine.drawing = true;
  let drawn = at;
  try {
    for (;;) {
      const { wall: ref, place, still } = panelOf(clipId);
      if (job !== mine || ref === null || place === undefined || still === undefined || (place === drawn && isSame(ref, still.wall))) {
        return;
      }
      if (mine.wall === undefined || !isSame(mine.wall.ref, ref)) {
        const ask = await wallToDraw(ref);
        if (job !== mine) {
          return;
        }
        if (ask === null) {
          fails(mine, { problem: "wall" });
          return;
        }
        mine.wall = { ref, ask };
      }
      const picture = await open.again(mine.wall.ask, place);
      const now = panelOf(clipId).still;
      if (job !== mine || now === undefined) {
        picture.close();
        return;
      }
      drawn = place;
      setPanel(clipId, { still: { ...now, picture, wall: ref } });
    }
  } catch (thrown) {
    fails(mine, { problem: thrown instanceof Error ? (thrown.message as BakeFailure) : "failed" });
  } finally {
    delete mine.drawing;
  }
}

/** A slider: at most one drawing waits. After the job was closed it starts again, and says so (4A-10). */
export function moveStill(place: Place): void {
  const { clipId, clipInfo } = useClipStore.getState();
  if (clipId === undefined || clipInfo === undefined) {
    return;
  }
  const { wall, cutter, still, place: before } = panelOf(clipId);
  const next = heldPlace(place, clipInfo);
  if (wall === null || still === undefined || (before !== undefined && isSamePlace(before, next))) {
    return;
  }
  setPanel(clipId, { place: next });
  // With the tool that made this picture: the other one is loaded only when its own is asked for.
  void showStill(wall, still.cutter, cutter);
}

/** Another wall. With a still on the page it is seen at once; without one nothing is loaded yet. */
export function chooseWall(wall: WallRef): void {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined) {
    return;
  }
  const { still, cutter } = panelOf(clipId);
  setPanel(clipId, { wall, problem: undefined });
  if (still !== undefined) {
    void showStill(wall, still.cutter, cutter);
  }
}

/** The wall was removed from this device: where it was the chosen one, none is. */
export function forgetWall(sha16: string): void {
  const { clipId } = useClipStore.getState();
  const wall = clipId === undefined ? null : panelOf(clipId).wall;
  if (clipId !== undefined && wall?.kind === "own" && wall.sha16 === sha16) {
    closeStill();
    setPanel(clipId, { wall: null, problem: undefined });
  }
}

/** "Save my empty room" (D-1195): the still's job goes first, since only one stands beside the preview. */
export async function saveRoom(): Promise<void> {
  const { clipId } = useClipStore.getState();
  if (clipId === undefined) {
    return;
  }
  const { cutter } = panelOf(clipId);
  const mine = await begin("room", clipId, cutter, { saving: "cutting", saveProblem: undefined });
  if (mine === null) {
    return;
  }
  try {
    const [footage, cut] = await Promise.all([footageOf(clipId), keptCut(clipId, cutter)]);
    if (job !== mine) {
      return;
    }
    const how: "saved" | BakeFailure =
      footage === null
        ? "failed"
        : await saveEmptyRoom(
            { tool: toolOf(cutter), parts: footage.parts, spans: footage.spans, cutter, ...(cut === undefined ? {} : { cut }) },
            {
              signal: mine.stop.signal,
              onProgress: (progress) => {
                if (job === mine) {
                  setPanel(clipId, { saving: stepOf(progress) });
                }
              },
            },
          );
    fails(mine, how === "saved" ? {} : { saveProblem: how });
  } catch {
    fails(mine, { saveProblem: "failed" });
  }
}
