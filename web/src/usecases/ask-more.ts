// V6.9 (v6.9implementation §6.4 "Later batches", D-927, D-928, D-929, D-938,
// D-939; P444): new shorts under the ones a ready list has. A later batch
// runs beside the source's machine: it adds rows as `queued`, after the
// highest row in the database, and then calls the copying and the preparing
// that exist. **No worker is ever asked twice (D-938):** it starts only when
// the first list's copy has ended, no short is open, no export runs and no
// clip is importing or updating; **the queue is paused before the batch's
// first call to a worker,** and starts again when the copy has ended, also
// when it failed. "Ask for more shorts" lets the queue run while the AI
// answers and pauses it again before it validates and copies. A cancel
// removes the new rows first (the list, the database, their posters and clip
// folders), then stops the media worker, then removes the folders once more
// (the storage refuses a folder with a file the copy still holds). **The
// original video (D-929, P445):** the file still in hand in the same visit,
// if its size is the record's; else a link's stored file, which this file
// reads from the link's folder itself, with no question; else the card asks
// for it (`need_file`), and the file given is checked here by its size and
// first bytes (this file's own copy of that check: the functions of a waiting
// source send an event the ready list does not allow). After a reload, rows
// still `queued` ask for the file and are copied again over whatever an
// interrupted copy left. Nothing here is logged: the wish and the ask id are
// in no log line. Reached only by `await import()` or `lazy()` with
// `shorts_control` on.

import type { DetectedEvent, ShortId, ShortSpec, Span, Transcript } from "../gen/domain";
import { WISH_LIMITS } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as linkFolder from "../persistence/link-opfs";
import * as opfs from "../persistence/opfs";
import type { ShortRow, SourceId, SourceRecord } from "../persistence/schema";
import * as shortsRepo from "../persistence/shorts-repo";
import * as sources from "../persistence/sources-repo";
import { useClipStore } from "../state/clip-store";
import type { ClipStatus } from "../state/machines/clip-machine";
import type { SourceStatus } from "../state/machines/source-machine";
import { type AskNote, type MoreFailure, type MorePhase, moreRuns, useMoreStore } from "../state/more-store";
import { type ExportBatch, type ListedShort, useShortsStore } from "../state/shorts-store";
import { useSourceStore } from "../state/source-store";
import { newAskId, notedWish, savedWish, storedWish, type WishDraft } from "../state/wish-store";
import { type Cancelled, pool } from "../workers/pool";
import { haveSpans } from "../workers/protocol-control";
import { askShorts } from "./ask-shorts";
import { copySourceShorts } from "./copy-short-parts";
// V6.10 (P557, D-1108): the mark a reload in the middle of a request finds.
import { markAsking, unmarkAsking } from "./cut-ask";
import { newClipId } from "./import-clip";
import { pauseShorts, shortsRunning } from "./prepare-shorts";
import { fileInHand, resumeShorts } from "./run-source-pipeline";
import { sourceBedRead } from "./source-bed";

/** The rules' batch asks the validator for this many: the rules make at most 5, so only what the list has is left out (§6.2). */
const RULES_WANT = 10;
const COPY_FAILED = "E_SOURCE_PART_COPY";
const IDLE: MorePhase = { kind: "idle" };
const failed = (why: MoreFailure): MorePhase => ({ kind: "failed", why });

/** Why a later batch cannot start now (§12 "While something else runs"); the card words it. */
export type MoreBlock = "open" | "exporting" | "making" | "clip";

/** What the gate reads: the source's status, the open short, the export, the clip store's status and the batch's own phase. */
export type GateInput = { status: SourceStatus; open: ShortId | null; opening?: boolean; exporting: ExportBatch | null; clip: ClipStatus; phase: MorePhase };

/**
 * D-938's gate, pure: `null` when a later batch may start. The first list's
 * copy must have ended (`preparing_shorts` or `shorts_ready`: a queue that is
 * preparing is allowed), no short may be open, no export may run, no other
 * batch, and no clip may be importing or updating. P454 (D-957): a short
 * that is being opened (`opening`: it waits for the queue) counts as open.
 */
export function moreBlock(now: GateInput): MoreBlock | null {
  if (now.open !== null || now.opening === true) {
    return "open";
  }
  if (now.exporting !== null && now.exporting.phase !== "done") {
    return "exporting";
  }
  if ((now.status !== "preparing_shorts" && now.status !== "shorts_ready") || moreRuns(now.phase)) {
    return "making";
  }
  return now.clip === "importing" || now.clip === "updating" ? "clip" : null;
}

/** The gate now. `again`: the batch's own rows wait (for the file, or for "Try again"), so its phase does not hold it back. */
function blockedNow(again = false): MoreBlock | null {
  const shorts = useShortsStore.getState();
  return moreBlock({
    status: useSourceStore.getState().status,
    open: shorts.open,
    opening: shorts.opening === true,
    exporting: shorts.exporting,
    clip: useClipStore.getState().status,
    phase: again ? IDLE : useMoreStore.getState().phase,
  });
}

/** What a batch's maker gets, with the queue paused: the source, what the list has, and the two calls that let the queue run while the AI answers. */
export type Batch = {
  record: SourceRecord;
  master: Transcript;
  /** Where the shorts of the list lie, the newest first, at most 60 (D-926). */
  have: Span[];
  /** One after the highest row known: the kept shorts count from here until the database numbers them (D-928). */
  firstId: number;
  signal: AbortSignal;
  /** The queue may run (the AI answers); `pause` stops it again before the next call to a worker. */
  release: () => void;
  pause: () => Promise<void>;
};

/** What a maker made: the shorts to add (none: only the note), and whether an AI request was answered for them. */
export type Made = {
  shorts: ShortSpec[];
  /** What the list says of the batch. Left out by a pick (P447): the last request's note stays as it is. */
  note?: AskNote;
  /** An answered request: its ask id is spent. Otherwise the entry keeps the id for the same request asked again. */
  request: boolean;
  /** A short picked by hand (D-934). */
  picked?: true;
  /** Called once the rows are written (a pick's marker record, D-932). */
  stored?: (rows: readonly ListedShort[]) => Promise<void>;
  /** What else a cancel takes back, for the rows it removes. */
  undo?: (rows: readonly ListedShort[]) => Promise<void>;
};

type Running = {
  sourceId: SourceId;
  controller: AbortController;
  /** The rows this batch wrote, or the ones it cuts again. */
  rows: ListedShort[];
  undo?: Made["undo"];
  /** The copy in flight; it never rejects. */
  copying?: Promise<unknown>;
  /** A cancel in flight: the batch's end waits for it before the queue starts again. */
  cancelling?: Promise<void>;
};

let running: Running | undefined;
/** The id of the last batch of this visit that wrote rows: "Try again" and "Cancel" after a failed copy are for its rows. */
let lastBatch: string | undefined;

/** A worker's call cancelled under it: the batch reads its own signal. */
class CallCancelled extends Error {}

export async function answer<T extends object>(call: Promise<T | Cancelled>): Promise<T> {
  const result = await call;
  if ("cancelled" in result) {
    throw new CallCancelled("Cancelled");
  }
  return result;
}

/** P454 (D-957; D-927: a batch belongs to one source): the source whose batch left the phase; `null` while it is idle. */
let phaseOf: SourceId | null = null;

function setPhase(phase: MorePhase): void {
  useMoreStore.setState({ phase });
  phaseOf = phase.kind === "idle" ? null : useSourceStore.getState().sourceId;
  // D-938: while a batch asks or copies, Open, "Export kept shorts" and "Start over" are held back.
  useShortsStore.getState().setLater(phase.kind === "asking" || phase.kind === "copying");
}

/** D-938: the queue stops after the short in hand, which can take a while: the card says that it waits. */
async function pause(): Promise<void> {
  // Only while the queue has a short in hand: with none the pause is at once, and the card has nothing to say.
  useMoreStore.setState({ waits: shortsRunning() });
  try {
    await pauseShorts();
  } finally {
    useMoreStore.setState({ waits: false });
  }
}

/** D-926: the places of the shorts the person has (a deleted short is not one), the newest first, at most 60. */
export function haveOf(rows: readonly Pick<ListedShort, "shortId" | "deleted" | "spec">[]): Span[] {
  const newest = rows.filter((row) => !row.deleted).sort((a, b) => b.shortId - a.shortId);
  return haveSpans(newest.flatMap((row) => row.spec.assembly.parts.map((part) => part.src))).slice(0, WISH_LIMITS.WISH_HAVE_MAX);
}

/** A note with no line: every short that was wanted is there. */
function quiet(count: number): AskNote {
  return { asked: count, got: count, leftOutLength: 0, leftOutHave: 0, topic: null, why: "answered" };
}

function listed(sourceId: SourceId): ListedShort[] {
  const shorts = useShortsStore.getState();
  return shorts.sourceId === sourceId ? shorts.rows : [];
}

/**
 * The rows of a later batch that are not cut yet: still `queued` (a reload, a
 * missing file, a full disk), and, after a copy that failed for every short
 * of this visit's last batch, those failed ones.
 */
function leftRows(sourceId: SourceId): ListedShort[] {
  return listed(sourceId).filter(
    (row) => row.ask !== undefined && (row.state === "queued" || (row.state === "failed" && row.failure === COPY_FAILED && row.ask === lastBatch)),
  );
}

async function removeFolders(rows: readonly Pick<ListedShort, "clipId">[]): Promise<void> {
  for (const row of rows) {
    await opfs.remove(opfs.paths.clipDir(row.clipId)).catch(() => undefined);
  }
}

/** D-938: the rows gone from the list and the database, with their posters and clip folders, and what else the batch stored for them. */
async function sweep(sourceId: SourceId, rows: readonly ListedShort[], undo: Made["undo"]): Promise<void> {
  const ids = new Set(rows.map((row) => row.shortId));
  const shorts = useShortsStore.getState();
  if (shorts.sourceId === sourceId) {
    shorts.setRows(
      sourceId,
      shorts.rows.filter((row) => !ids.has(row.shortId)),
    );
  }
  for (const row of rows) {
    await shortsRepo.removeRow(sourceId, row.shortId).catch(() => undefined);
    await opfs.remove(opfs.paths.sourceThumb(sourceId, row.shortId)).catch(() => undefined);
  }
  await removeFolders(rows);
  await undo?.(rows).catch(() => undefined);
}

/**
 * P445 (D-929): whether `file` is the source's video: its size, and the hash
 * of its first bytes (D-81), as the record has them. This file's own copy of
 * the check. A file that cannot be read is not the same file.
 */
async function sameFile(file: Blob, record: Pick<SourceRecord, "sourceBytes" | "sourceHashPrefix">): Promise<boolean> {
  if (file.size !== record.sourceBytes) {
    return false;
  }
  try {
    return (await clipsRepo.hashPrefix(file)) === record.sourceHashPrefix;
  } catch {
    return false;
  }
}

/** A pasted link's stored video, when the folder holds this source's (its hash is the record's) and the file is whole. */
async function linkFile(record: SourceRecord): Promise<File | undefined> {
  try {
    const meta = await linkFolder.readMeta();
    return meta?.hashPrefix === record.sourceHashPrefix ? await linkFolder.videoFile() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * D-929: the original video for a later batch: the file still in hand in the
 * same visit, if its size is the record's; else the one the person chose
 * again; else a link's stored file, with no question. Without one the batch's
 * rows wait (`need_file`).
 */
async function fileFor(record: SourceRecord): Promise<Blob | undefined> {
  const file = fileInHand();
  if (file !== undefined && file.size === record.sourceBytes) {
    return file;
  }
  const given = useMoreStore.getState().given;
  if (given?.sourceId === record.sourceId) {
    return given.file;
  }
  return linkFile(record);
}

/**
 * The end every later batch shares, with the queue paused: the file, the copy
 * of every row still `queued`, and the source's music bed (D-938: with music
 * on the queue starts only once the bed is read). The phase it ends in.
 */
async function cut(mine: Running, record: SourceRecord, note: AskNote | undefined): Promise<MorePhase> {
  const signal = mine.controller.signal;
  const file = await fileFor(record);
  if (signal.aborted) {
    return IDLE;
  }
  if (file === undefined) {
    return { kind: "need_file", rows: mine.rows.length };
  }
  setPhase({ kind: "copying" });
  const copying = copySourceShorts(record, file, signal);
  mine.copying = copying;
  const outcome = await copying;
  delete mine.copying;
  if (signal.aborted || outcome.kind === "stopped") {
    return IDLE;
  }
  if (outcome.kind === "storage_low") {
    return failed("no_room");
  }
  if (outcome.kind === "file_unreadable") {
    return failed("file");
  }
  if (outcome.copied === 0 && outcome.failed > 0) {
    return failed("copy");
  }
  await sourceBedRead(record, signal);
  return signal.aborted ? IDLE : { kind: "done", ...(note === undefined ? {} : { note }) };
}

/** The batch has ended: a cancel in flight first (it removes rows and stops the media worker), then the phase, then the queue. */
async function finish(mine: Running, end: MorePhase): Promise<void> {
  // V6.10 (P557, D-1108): every end without rows (failed, cancelled, "Start over"); with rows it is gone already.
  unmarkAsking();
  if (mine.cancelling !== undefined) {
    await mine.cancelling;
  }
  if (running === mine) {
    running = undefined;
  }
  setPhase(mine.controller.signal.aborted ? IDLE : end);
  // D-938: the queue starts again when the copy has ended, also when it failed.
  void resumeShorts();
}

function saveNote(sourceId: SourceId, made: Made): void {
  if (made.note === undefined) {
    return;
  }
  if (made.request) {
    // The shorts are stored: the request's id is spent, and the entry keeps the list's note.
    storedWish(sourceId, made.note);
  } else {
    notedWish(sourceId, made.note);
  }
}

/**
 * One later batch (§6.4): the gate, the pause before the first call to a
 * worker, `make` (which calls the workers it needs, and may let the queue run
 * while the AI answers), the rows written as `queued` after the highest row
 * (D-928), then the file, the copy and the queue. Not started while the gate
 * holds it back; never rejects.
 */
export async function laterBatch(first: "asking" | "copying", make: (batch: Batch) => Promise<Made>): Promise<void> {
  const sourceId = useSourceStore.getState().sourceId;
  if (sourceId === null || running !== undefined || blockedNow() !== null) {
    return;
  }
  const mine: Running = { sourceId, controller: new AbortController(), rows: [] };
  running = mine;
  const signal = mine.controller.signal;
  setPhase({ kind: first });
  // V6.10 (P557, D-1108): before the request leaves.
  if (first === "asking") {
    markAsking(sourceId);
  }
  let end: MorePhase = IDLE;
  try {
    // D-938: before the batch's first call to a worker.
    await pause();
    if (signal.aborted) {
      return;
    }
    const record = await sources.get(sourceId);
    const master = useSourceStore.getState().transcript ?? (await sources.getMaster(sourceId));
    if (record === undefined || master === undefined) {
      end = failed("file");
      return;
    }
    // D-928: rows the page does not know yet (another tab's) are loaded first.
    const stored = await shortsRepo.listBySource(sourceId);
    const known = new Set(listed(sourceId).map((row) => row.shortId));
    for (const row of stored) {
      if (!known.has(row.shortId)) {
        useShortsStore.getState().putRow(row);
      }
    }
    const made = await make({
      record,
      master,
      have: haveOf(stored),
      firstId: stored.reduce((most, row) => Math.max(most, row.shortId), -1) + 1,
      signal,
      release: () => {
        void resumeShorts();
      },
      pause,
    });
    if (signal.aborted) {
      return;
    }
    if (made.shorts.length === 0) {
      saveNote(sourceId, made);
      end = made.note === undefined ? IDLE : { kind: "done", note: made.note };
      return;
    }
    const batch = newAskId();
    const rows = made.shorts.map(
      (spec): ShortRow => ({
        sourceId,
        shortId: spec.id,
        spec,
        clipId: newClipId(),
        state: "queued",
        kept: false,
        deleted: false,
        ask: batch,
        ...(made.picked === true ? { picked: true } : {}),
      }),
    );
    mine.undo = made.undo;
    const written = await shortsRepo.putAfterHighest(sourceId, rows);
    // V6.10 (P557, D-1108): the rows are there and the request's id is spent: nothing is left to go on with.
    unmarkAsking();
    if (signal.aborted) {
      // P454: a cancel that came while the rows were being written found none to remove: they go now.
      await sweep(sourceId, written, made.undo);
      return;
    }
    mine.rows = written;
    lastBatch = batch;
    for (const row of mine.rows) {
      useShortsStore.getState().putRow(row);
    }
    try {
      await made.stored?.(mine.rows);
    } catch {
      // P447: what the batch keeps beside its rows could not be stored (a pick's marker): the rows are taken back.
      await sweep(sourceId, mine.rows, made.undo);
      mine.rows = [];
      end = failed("copy");
      return;
    }
    saveNote(sourceId, made);
    if (signal.aborted) {
      return;
    }
    end = await cut(mine, record, made.note);
  } catch {
    // The storage or a worker failed: nothing is invented. Rows already written wait for "Try again" or "Cancel".
    end = failed("copy");
  } finally {
    await finish(mine, end);
  }
}

/**
 * "Ask for more shorts": one request for `draft`, with what the list has.
 * The queue runs while the AI answers and is paused again before the answer
 * is validated (D-938). An answer with no short, and a request the AI did not
 * answer, leave only the list's note.
 */
export function askMore(draft: WishDraft): Promise<void> {
  return laterBatch("asking", async (batch) => {
    const saved = savedWish(batch.record.sourceId);
    const outcome = await askShorts(batch.record, batch.master, { ...draft, way: "tell" }, saved?.askId ?? newAskId(), batch.signal, {
      have: batch.have,
      firstId: batch.firstId,
      built: batch.release,
      answered: batch.pause,
    });
    return outcome.answered ? { shorts: outcome.shorts, note: outcome.note, request: true } : { shorts: [], note: outcome.note, request: false };
  });
}

/**
 * "Best moments without AI", as a later batch (D-939, §6.2): today's rules
 * list through the asked validator with no wish and no part, so what the list
 * has is left out and the ids follow the list's. Nothing new: the note says
 * so, and no file is asked for. No request leaves the device.
 */
export function rulesMore(): Promise<void> {
  return laterBatch("copying", async ({ record, master, have, firstId }) => {
    const { silence } = await answer(pool.media.sourceSilence({ sourceId: record.sourceId }));
    const events = await answer(pool.render.sourceEvents({ transcript: master })).catch((): DetectedEvent[] => []);
    const plan = await answer(pool.render.shortsFromRules({ transcript: master, events, duration: record.sourceInfo.duration, silence }));
    // No part: each sentence of the request is the master's own.
    const map = master.sentences.map((_, index) => index);
    const check = await answer(pool.render.validateShortsAsked({ plan, map, transcript: master, asked: { want: RULES_WANT, have, first_id: firstId }, silence }));
    const shorts = "refused" in check ? [] : check.shorts;
    return { shorts, note: { ...quiet(shorts.length), rules: true }, request: false };
  });
}

/**
 * The rows a batch left uncut are cut again: after "Try again", and when the
 * file is given (P445). The same gate and the same order; `before` runs with
 * the queue paused.
 */
async function cutLeft(before?: (sourceId: SourceId) => Promise<void>): Promise<void> {
  const sourceId = useSourceStore.getState().sourceId;
  if (sourceId === null || running !== undefined || blockedNow(true) !== null) {
    return;
  }
  const mine: Running = { sourceId, controller: new AbortController(), rows: leftRows(sourceId) };
  running = mine;
  setPhase({ kind: "copying" });
  let end: MorePhase = IDLE;
  try {
    await pause();
    if (mine.controller.signal.aborted) {
      return;
    }
    const record = await sources.get(sourceId);
    if (record === undefined) {
      end = failed("file");
      return;
    }
    await before?.(sourceId);
    mine.rows = leftRows(sourceId);
    // A row left `queued` can hold one file of a copy a reload interrupted: it is never trusted (P434).
    await removeFolders(mine.rows);
    end = mine.rows.length === 0 ? IDLE : await cut(mine, record, savedWish(sourceId)?.note ?? quiet(mine.rows.length));
  } catch {
    end = failed("copy");
  } finally {
    await finish(mine, end);
  }
}

/** "Try again" after a later batch failed (§12): its shorts that could not be cut are queued again, and the copy runs once more. */
export async function retryMore(): Promise<void> {
  const phase = useMoreStore.getState().phase;
  if (phase.kind !== "failed") {
    return;
  }
  await cutLeft(async (sourceId) => {
    for (const row of leftRows(sourceId)) {
      if (row.state === "failed") {
        // The failure's code stays with the row, as "Try again" on a card leaves it: only a failed row shows it.
        await shortsRepo.updateState(sourceId, row.shortId, { state: "queued" }).catch(() => undefined);
        useShortsStore.getState().putRow({ ...row, state: "queued" });
      }
    }
  });
}

/**
 * P445 (D-929, §12 "The file again", "A different file"): the video chosen
 * while a batch's rows wait for it. Checked by its size and first bytes;
 * `different`: another file, refused, and the rows go on waiting. The same
 * file: the rows are cut, in the order of every later batch.
 */
export async function giveFile(file: File): Promise<"taken" | "different" | "ignored"> {
  const sourceId = useSourceStore.getState().sourceId;
  if (sourceId === null || useMoreStore.getState().phase.kind !== "need_file") {
    return "ignored";
  }
  const record = await sources.get(sourceId).catch(() => undefined);
  if (record === undefined) {
    return "ignored";
  }
  if (!(await sameFile(file, record))) {
    return "different";
  }
  useMoreStore.setState({ given: { sourceId, file } });
  await cutLeft();
  return "taken";
}

/**
 * P445 (§6.4): a ready list shown with rows of a later batch still `queued`,
 * which only a reload in the middle of a batch leaves. They ask for the
 * file: with one this file finds by itself (a link's stored video) the copy
 * goes on at once, else the card asks. Rows already copied are prepared by
 * the restore's own line. Called when the card is first shown.
 */
export async function restoreMore(): Promise<void> {
  const { sourceId, status } = useSourceStore.getState();
  if (running === undefined && phaseOf !== null && phaseOf !== sourceId) {
    // P454 (D-957): what a batch of another video left (rows that wait, a failure, a note) is not this list's:
    // after "Start over" and a new video the card starts idle, and holds nothing back.
    lastBatch = undefined;
    useMoreStore.setState({ given: null, waits: false });
    setPhase(IDLE);
  }
  if (sourceId === null || running !== undefined || useMoreStore.getState().phase.kind !== "idle") {
    return;
  }
  const left = (status === "preparing_shorts" || status === "shorts_ready" ? leftRows(sourceId) : []).length;
  if (left === 0) {
    return;
  }
  setPhase({ kind: "need_file", rows: left });
  const record = await sources.get(sourceId).catch(() => undefined);
  if (record !== undefined && (await fileFor(record)) !== undefined) {
    await cutLeft();
  }
}

/**
 * Cancel (D-938). While a batch runs: its signal first, so nothing more is
 * written; then **the new rows, their posters and their clip folders; then
 * the media worker;** then, once the copy has let go, the folders once more.
 * The batch itself ends after this, and only then starts the queue again.
 * While its rows wait (for the file, or after a failure): only those rows go.
 * The shorts the list had are never touched.
 */
export async function cancelMore(): Promise<void> {
  const sourceId = useSourceStore.getState().sourceId;
  if (sourceId === null) {
    return;
  }
  const mine = running;
  if (mine === undefined) {
    const phase = useMoreStore.getState().phase;
    if (phase.kind === "need_file" || phase.kind === "failed") {
      await sweep(sourceId, leftRows(sourceId), undefined);
      setPhase(IDLE);
    }
    return;
  }
  mine.cancelling ??= (async () => {
    mine.controller.abort();
    await sweep(mine.sourceId, mine.rows, mine.undo);
    const copying = mine.copying;
    if (copying !== undefined) {
      await pool.cancel("media").catch(() => undefined);
      await copying;
    }
    await removeFolders(mine.rows);
  })();
  await mine.cancelling;
}
