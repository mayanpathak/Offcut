// V6.8 (v6.8implementation §1.4, D-845, D-846, D-852 to D-854; P398): the
// person's B-rolls of the open short. Each change is one ordinary change of
// the edit (review-update.ts, mode `scene`), so undo, redo, the save and the
// export need nothing new. The edit leaves `broll` out while it is empty, so a
// short whose only B-roll was removed is byte for byte what it was (DC-46).
//
// Where a B-roll may stand is asked of the render module (`broll_room`), never
// worked out here (D-852). What the page decides is only which words a click
// on one word means: its part of the sentence.

import type { AssetRef, Broll, BrollAt, BrollFit, EditState, Transcript, WordIdx } from "../gen/domain";
import { FEATURES } from "../config/features";
import { type BoxItem, type BrollSpot, useBrollStore } from "../state/broll-store";
import { useClipStore } from "../state/clip-store";
import { usePreviewStore } from "../state/preview-store";
import { placeIn } from "../workers/asset-protocol";
import { pool, whenFree } from "../workers/pool";
import type { BrollRefusal, BrollReport, BrollRoom } from "../workers/protocol";
import { pause, scrub } from "./control-preview";
import { wordAt } from "./replace-all";
import { update } from "./review-update";

/** A click on one word means at most this much of its sentence (the build plan's P398, U). */
const PART_MS = 4_000;
/** A part shorter than this is joined by what stands beside it in the sentence: "Yes," alone has no room. */
const PART_AT_LEAST_MS = 1_200;
/** After an addition, and from a row, the preview goes this far into the B-roll: past the frame that still is the speaker's. */
export const SHOW_MS = 40;

/** Where a sentence breathes: a word that ends so ends its part. */
const PART_ENDS = /[,;:.!?…–—]["'”’)\]]*$/u;

/** The words a click on `word` means: its part of the sentence, at most `PART_MS`, from the word on where the part is longer. */
export function partAround(transcript: Transcript, word: WordIdx): { start: WordIdx; end: WordIdx } {
  const { words, sentences } = transcript;
  const sentence = sentences.find(({ words: range }) => range.start <= word && word < range.end)?.words;
  const [from, to] = sentence === undefined ? [word, word + 1] : [sentence.start, sentence.end];
  const length = (a: number, b: number): number => (words[b - 1]?.end_ms ?? 0) - (words[a]?.start_ms ?? 0);
  const ends = (i: number): boolean => PART_ENDS.test(words[i]?.text ?? "");

  let start: number = word;
  let end: number = word + 1;
  while (start > from && !ends(start - 1)) {
    start -= 1;
  }
  while (end < to && !ends(end - 1)) {
    end += 1;
  }
  while (length(start, end) < PART_AT_LEAST_MS && (end < to || start > from)) {
    if (end < to) {
      end += 1;
    } else {
      start -= 1;
    }
  }
  if (length(start, end) > PART_MS) {
    const [first, last] = [start, end];
    start = word;
    end = word + 1;
    while (end < last && length(start, end + 1) <= PART_MS) {
      end += 1;
    }
    while (start > first && length(start - 1, end) <= PART_MS) {
      start -= 1;
    }
  }
  return { start: wordAt(start), end: wordAt(end) };
}

/** The words of `at` as the captions show them; a hidden word is left out. */
export function textOf(at: BrollAt): string {
  const { transcript, edit } = useClipStore.getState();
  const said: string[] = [];
  for (let i: number = at.start; i < at.end; i += 1) {
    const text = edit.word_edits[wordAt(i)] ?? transcript?.words[i]?.text ?? "";
    if (text !== "") {
      said.push(text);
    }
  }
  return said.join(" ");
}

/** Where a B-roll would stand on these words, or why not; `null` when nobody can say now. Beside a play it is answered at once. */
export async function roomFor(at: BrollAt): Promise<BrollRoom | null> {
  const words = useClipStore.getState().transcript?.words ?? [];
  const ask = (): ReturnType<typeof pool.render.brollRoom> => pool.render.brollRoom({ words, at });
  const answer = await (usePreviewStore.getState().status === "playing" ? ask() : whenFree(ask));
  return answer !== null && "cancelled" in answer ? null : answer;
}

/**
 * "Add B-roll here" on `word`: opens the picker for its part of the sentence,
 * or says why nothing may stand there, before any clip is chosen. `null`: the
 * picker is open, or nobody can say now (an export runs).
 */
export async function brollHere(word: WordIdx): Promise<BrollRefusal | null> {
  const { transcript, status } = useClipStore.getState();
  if (!FEATURES.layers || transcript === undefined || status !== "ready" || usePreviewStore.getState().status === "locked") {
    return null;
  }
  const at: BrollAt = { kind: "words", ...partAround(transcript, word) };
  const room = await roomFor(at);
  if (room === null) {
    return null;
  }
  if ("refused" in room) {
    return room.refused;
  }
  await pause();
  useBrollStore.getState().pick({ at, words: textOf(at), span: room.span, clicked: word });
  return null;
}

/** "Change" on a B-roll's row: the picker, on the clip it shows. */
export async function changeHere(id: string): Promise<void> {
  const row = useClipStore.getState().edit.broll?.find((broll) => broll.id === id);
  if (row === undefined || usePreviewStore.getState().status === "locked") {
    return;
  }
  await pause();
  const span = (await brollReport())?.placed.find((placed) => placed.id === id)?.span ?? (await spanOf(row.at));
  useBrollStore.getState().pick({ at: row.at, words: textOf(row.at), span, changes: row });
}

/** The room of the words of a row that is not shown now; its words' own time when there is none. */
async function spanOf(at: BrollAt): Promise<BrollSpot["span"] | undefined> {
  const room = await roomFor(at);
  return room !== null && "span" in room ? room.span : undefined;
}

/** What of the open short's B-rolls is shown, and what is not and why; `null` when nobody can say now. */
export async function brollReport(): Promise<BrollReport | null> {
  const answer = await whenFree(() => pool.render.brollReport());
  return answer !== null && "cancelled" in answer ? null : answer;
}

/** `edit` with `rows` as its B-rolls: the field left out when there is none. */
export function withBrolls(edit: EditState, rows: readonly Broll[]): EditState {
  const rest: EditState = { ...edit };
  delete rest.broll;
  return rows.length === 0 ? rest : { ...rest, broll: [...rows] };
}

/** A picture wider than it is tall is shown whole: a screenshot is never cropped to a third of itself (D-846). */
export function defaultFit(item: Pick<BoxItem, "picture" | "width" | "height">): BrollFit {
  return item.picture && item.width > item.height ? "whole" : "cover";
}

/** What an edit says of a clip: never its name, its picture or when it was added. */
function assetOf(item: BoxItem, startMs: number): AssetRef {
  const { id, picture, width, height, rotation, duration } = item;
  return { id, picture, width, height, rotation, duration, start: placeIn(item, startMs) };
}

export const newId = (): string => [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** One row changed, as one change of the edit. A row that is gone, or is like that already, changes nothing. */
async function changed(id: string, change: (row: Broll) => Broll): Promise<void> {
  const row = useClipStore.getState().edit.broll?.find((broll) => broll.id === id);
  if (row === undefined || JSON.stringify(change(row)) === JSON.stringify(row)) {
    return;
  }
  await update((edit) => withBrolls(edit, (edit.broll ?? []).map((broll) => (broll.id === id ? change(broll) : broll))), "scene", null);
}

/** Shows `item` over the words of `spot`, from `startMs` of it on, and brings the preview there. */
export async function addBroll(spot: BrollSpot, item: BoxItem, startMs: number, fit: BrollFit): Promise<void> {
  const row: Broll = { id: newId(), at: spot.at, asset: assetOf(item, startMs), fit, by: "person" };
  await update((edit) => withBrolls(edit, [...(edit.broll ?? []), row]), "scene", null);
  // Paused, or never played yet. One that plays goes on.
  if (spot.span !== undefined && ["paused", "stopped"].includes(usePreviewStore.getState().status)) {
    await scrub(spot.span.start + SHOW_MS);
  }
}

/** Another clip, another start or another fit, in one step. With another clip the row is the person's (X-4: "Regenerate plan" then leaves it). */
export function changeBroll(id: string, item: BoxItem, startMs: number, fit: BrollFit): Promise<void> {
  return changed(id, (row) => ({ ...row, asset: assetOf(item, startMs), fit, by: row.asset.id === item.id ? row.by : "person" }));
}

export function setBrollFit(id: string, fit: BrollFit): Promise<void> {
  return changed(id, (row) => ({ ...row, fit }));
}

/** Off keeps the row (D-854); on leaves the field out again. */
export function switchBroll(id: string, on: boolean): Promise<void> {
  return changed(id, (row) => {
    const rest: Broll = { ...row };
    delete rest.off;
    return on ? rest : { ...rest, off: true };
  });
}

export async function removeBroll(id: string): Promise<void> {
  if (useClipStore.getState().edit.broll?.some((broll) => broll.id === id) === true) {
    await update((edit) => withBrolls(edit, (edit.broll ?? []).filter((broll) => broll.id !== id)), "scene", null);
  }
}
