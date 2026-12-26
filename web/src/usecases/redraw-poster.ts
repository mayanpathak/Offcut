// V6.5 (P286; v6.5implementation D-644, the founder's F-6): a card's poster
// drawn again once the short's path is known. A short whose path came after
// its poster (a late path, or one the unhurried pass finished) has its row
// marked (`posterStale`, P278). While the list rests, such a short is loaded
// as an opened short is (`load-prepared.ts`: nothing written, no event, no
// plan asked for), its poster drawn at the path's time (`short-poster.ts`),
// and let go of. Nobody sees the short in the editor: the list stays on
// screen, and a failure of any step leaves the poster as it was, silently.
//
// It runs as the queue's resting work (`prepare-shorts.ts` `whileResting`),
// so opening a short, or a new pass of the queue, stops it and waits for its
// letting go: the session and the audio worker are never shared.

import { FEATURES } from "../config/features";
import * as clipsRepo from "../persistence/clips-repo";
import * as editsRepo from "../persistence/edits-repo";
import * as shortsRepo from "../persistence/shorts-repo";
import type { SourceId } from "../persistence/schema";
import * as transcriptRepo from "../persistence/transcript-repo";
import { posterKey, useBrandStore } from "../state/brand-store";
import * as clipStore from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";
import { pool } from "../workers/pool";
import { loadPrepared } from "./load-prepared";
import { type Run } from "./pipeline-steps";
import { drawShortPoster } from "./short-poster";

/** The session and the audio worker let go of the short, and the clip store emptied, whatever state the load left. */
async function letGo(): Promise<void> {
  await pool.render.closeSession().catch(() => undefined);
  pool.audio.notify("release", {});
  if (clipStore.useClipStore.getState().status === "processing") {
    // Stopped part-way: through `accepted`, as a cancelled run, and on to idle in the same moment.
    clipStore.cancelledRun();
  }
  const status = clipStore.useClipStore.getState().status;
  if (status === "ready" || status === "failed" || status === "rejected" || status === "accepted") {
    clipStore.reset();
  }
}

/** V6.10 (D-1128): the row's poster was drawn with another brand than today's. Never so with the flag off. */
function otherBrand(row: { posterBrand?: string }): boolean {
  return FEATURES.brand_kit && (row.posterBrand ?? "") !== posterKey(useBrandStore.getState().drawn);
}

/**
 * The shorts of `sourceId` whose poster was drawn before their path came, or
 * (V6.10) with another brand, by short. None when the store cannot be read.
 */
export async function stalePosters(sourceId: SourceId): Promise<Set<number>> {
  const rows = await shortsRepo.listBySource(sourceId).catch(() => []);
  return new Set(rows.filter((row) => (row.posterStale === true || otherBrand(row)) && row.state === "ready" && !row.deleted).map((row) => row.shortId));
}

/**
 * The poster of the ready short `row`, drawn again from its stored files
 * and path. `true` once the new poster is written and its row no longer
 * says stale; `false` when something else holds the clip store, the short
 * has no record, a step failed, or `signal` stopped it: the poster is then
 * as it was, and its row still says stale.
 */
export async function redrawPoster(row: ListedShort, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted || clipStore.useClipStore.getState().status !== "idle") {
    return false;
  }
  const [record, stored, edits] = await Promise.all([
    clipsRepo.get(row.clipId).catch(() => undefined),
    transcriptRepo.get(row.clipId).catch(() => undefined),
    editsRepo.get(row.clipId).catch(() => undefined),
  ]);
  const short = record?.short;
  if (record === undefined || short === undefined || stored === undefined) {
    return false;
  }
  // Something may have begun while the records were read.
  if (signal.aborted || clipStore.useClipStore.getState().status !== "idle") {
    return false;
  }
  clipStore.begin(row.clipId, "user");
  clipStore.markShort();
  clipStore.accepted(record.clipInfo);
  const edit = edits?.editState ?? clipStore.useClipStore.getState().edit;
  clipStore.restoreEdit(edit);
  clipStore.processing("probe_audio", false);
  const run: Run = { stage: "storage", sessionOpened: false, audioStarted: false };
  let posterPath: string | undefined;
  let posterBrand: string | undefined;
  try {
    await loadPrepared(row.clipId, { clipInfo: record.clipInfo, short: { assembly: short.assembly, partFiles: short.partFiles }, transcript: stored.transcript, edit }, run, signal);
    if (!signal.aborted) {
      ({ posterPath, posterBrand } = await drawShortPoster(row));
    }
  } catch {
    // A poster is nobody's failure: the card keeps the one it has.
    posterPath = undefined;
  }
  await letGo();
  if (posterPath === undefined) {
    return false;
  }
  await shortsRepo.posterRedrawn(row.sourceId, row.shortId, posterPath, posterBrand).catch(() => undefined);
  const now = useShortsStore.getState().rows.find((r) => r.shortId === row.shortId && r.sourceId === row.sourceId);
  if (now !== undefined) {
    // The file's path is the same: `posterDrawn` tells the card to read it again.
    useShortsStore.getState().putRow({ ...now, posterPath, ...(posterBrand !== undefined && { posterBrand }), posterDrawn: Date.now() });
  }
  return true;
}
