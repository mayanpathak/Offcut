// App (docs/app D-1023, D-1078, D-1247, §6.8a; P499): a B-roll's start and end, moved one word at a time. One that is not
// placed yet asks today's `roomFor`. A placed one cannot: the room counts the B-roll itself as standing in its own way. So
// the new range is written as an ordinary change, the scene is asked where everything stands now, and a range that does
// not fit is written back, with undo and redo exactly as they were. Nothing closed is changed; the words are the screen's.

import type { Broll, BrollAt, BrollFit, EditState } from "../gen/domain";
import { type BoxItem, useBrollStore } from "../state/broll-store";
import { programAt, useClipStore } from "../state/clip-store";
import { useHistoryStore } from "../state/history";
import { placeIn } from "../workers/asset-protocol";
import type { BrollRefusal, BrollReport } from "../workers/protocol";
import { cutWords } from "./broll-at-time";
import { brollReport, roomFor, textOf, withBrolls } from "./edit-broll";
import { wordAt } from "./replace-all";
import { settled, update } from "./review-update";

/** `hidden`: words shown as nothing. `cut`: words of which nothing is played. */
export interface StepWords {
  count: number;
  hidden: ReadonlySet<number>;
  cut: ReadonlySet<number>;
}

/** Why a range is not taken: one of the scene's six reasons, or `failed`: it was not written, or nobody can say now. */
export type NoTiming = BrollRefusal | "failed";

/** The clip that is chosen again together with the range: one step to undo. */
export interface BrollClipChange {
  item: BoxItem;
  startMs: number;
  fit: BrollFit;
}

/** The scene's own numbers (`crates/offcut-scene/src/layers/config.rs`): how early a B-roll comes, and how short and long the person's may be. */
const LEAD_MS = 80;
const SHORTEST_MS = 800;
const LONGEST_MS = 8_000;

/** The open video's words, for the steps. */
export function stepWords(): StepWords {
  const { transcript, timeMap, edit } = useClipStore.getState();
  if (transcript === undefined || timeMap === undefined) {
    return { count: 0, hidden: new Set(), cut: new Set() };
  }
  const hidden = transcript.words.flatMap((_, i) => (edit.word_edits[wordAt(i)] === "" ? [i] : []));
  return { count: transcript.words.length, hidden: new Set(hidden), cut: cutWords(timeMap, transcript) };
}

/** The first and the last word of `at` that a person sees; the range's own ends where it has none. */
export function edgesOf(at: BrollAt, words: StepWords): { first: number; last: number } {
  const seen = (i: number): boolean => !words.hidden.has(i) && !words.cut.has(i);
  let first: number = at.start;
  let last: number = at.end - 1;
  while (first < last && !seen(first)) {
    first += 1;
  }
  while (last > first && !seen(last)) {
    last -= 1;
  }
  return { first, last };
}

/** `at` with its start or its end one word earlier or later: over cut and hidden words, never past its other end, never past the video's first and last word. `at` itself where there is no such word. */
export function stepEdge(at: BrollAt, edge: "start" | "end", by: -1 | 1, words: StepWords): BrollAt {
  const { first, last } = edgesOf(at, words);
  let to = (edge === "start" ? first : last) + by;
  while (words.hidden.has(to) || words.cut.has(to)) {
    to += by;
  }
  if (to < 0 || to >= words.count || (edge === "start" ? to > last : to < first)) {
    return at;
  }
  return edge === "start" ? { ...at, start: wordAt(to) } : { ...at, end: wordAt(to + 1) };
}

/** About how long a B-roll on these words is shown: their time in the program inside the scene's limits, and no longer than the clip has left. The scene has the last word: once it is placed, the row shows its answer. */
export function shownLength(at: BrollAt, clipLeftMs: number): number {
  const { transcript, timeMap } = useClipStore.getState();
  if (transcript === undefined || timeMap === undefined) {
    return 0;
  }
  const { first, last } = edgesOf(at, { ...stepWords(), hidden: new Set() });
  const [from, until] = [transcript.words[first]?.start_ms, transcript.words[last]?.end_ms];
  const said = from === undefined || until === undefined ? 0 : programAt(timeMap, until) - programAt(timeMap, from);
  return Math.min(Math.max(said + LEAD_MS, SHORTEST_MS), LONGEST_MS, clipLeftMs);
}

/**
 * The picker's words become `at`, and it stays open on its clip. For a new B-roll the scene is asked whether it fits:
 * `null` when it does. For a placed one that is asked at "Done". `undefined`: a later step, or the picker's close, made
 * the answer worthless.
 */
export async function moveSpot(at: BrollAt): Promise<NoTiming | null | undefined> {
  const { picking, pick } = useBrollStore.getState();
  if (picking === null) {
    return undefined;
  }
  const spot = { ...picking, at, words: textOf(at) };
  pick(spot);
  if (spot.changes !== undefined) {
    return null;
  }
  const room = await roomFor(at);
  if (useBrollStore.getState().picking !== spot) {
    return undefined;
  }
  if (room === null) {
    return "failed";
  }
  if ("refused" in room) {
    return room.refused;
  }
  pick({ ...spot, span: room.span });
  return null;
}

/** Whether every other B-roll that was shown still is, at its own time. */
function othersStand(id: string, before: BrollReport, now: BrollReport): boolean {
  return before.placed.every(
    (one) => one.id === id || now.placed.some((other) => other.id === one.id && other.span.start === one.span.start && other.span.end === one.span.end),
  );
}

/** The row on its new words, and on its new clip where one was chosen: then as `changeBroll` makes it. */
function moved(row: Broll, at: BrollAt, clip: BrollClipChange | undefined): Broll {
  if (clip === undefined) {
    return { ...row, at };
  }
  const { id, picture, width, height, rotation, duration } = clip.item;
  return { ...row, at, asset: { id, picture, width, height, rotation, duration, start: placeIn(clip.item, clip.startMs) }, fit: clip.fit, by: row.asset.id === id ? row.by : "person" };
}

const rowOf = (edit: EditState, id: string): Broll | undefined => edit.broll?.find((broll) => broll.id === id);
const withRow = (edit: EditState, row: Broll): EditState => withBrolls(edit, (edit.broll ?? []).map((broll) => (broll.id === row.id ? row : broll)));
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * A placed B-roll on other words, and on another clip where one was chosen: one step to undo. `null`: it stands there,
 * or there was nothing to change. Else why not: the edit, undo and redo are then what they were before the tap.
 */
export async function retimeBroll(id: string, at: BrollAt, alsoClip?: BrollClipChange): Promise<NoTiming | null> {
  // What is still being changed belongs to the "before".
  await settled();
  const before = useClipStore.getState().edit;
  const old = rowOf(before, id);
  if (old === undefined || same(old, moved(old, at, alsoClip))) {
    return null;
  }
  const row = moved(old, at, alsoClip);
  const stood = await brollReport();
  if (stood === null) {
    return "failed";
  }
  const { past, future, canUndo, canRedo } = useHistoryStore.getState();

  await update((edit) => withRow(edit, row), "scene", null);
  // A change that failed is not thrown: the old edit is back, and no step was kept.
  const written = useClipStore.getState().edit;
  if (!same(rowOf(written, id), row)) {
    return "failed";
  }

  const now = await brollReport();
  const refused = now?.refused.find((one) => one.id === id)?.why;
  if (now !== null && refused === undefined && othersStand(id, stood, now)) {
    return null;
  }

  const mine = useHistoryStore.getState().past.at(-1) === before;
  await update((edit) => (edit === written ? before : withRow(edit, old)), "scene", null, undefined, () => true);
  // Undo and redo as they were: the write had emptied redo, and at its limit had dropped the oldest step. Not where the old row could not be written back: its step is then the way back.
  if (mine && useClipStore.getState().edit === before) {
    useHistoryStore.setState({ past, future, canUndo, canRedo });
  }
  // A neighbour that would have to move is no reason of its own; there is a B-roll here already.
  return now === null ? "failed" : (refused ?? "too_many");
}
