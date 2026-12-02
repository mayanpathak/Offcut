// V6.4: a source's shorts among the clips (v6.4implementation §11.3, D-581).
// Until V7 the device keeps one clip, and every import sweeps the clips before
// it; V6.4 keeps the current source's shorts through that sweep, whatever the
// flag, by their `short.sourceKey`. Only the clip path's store (version 1) is
// read to learn whether any short exists: with none, nothing else is opened,
// so the callers can do exactly what they did before. A short found here was
// made by a build that directs, so its database is already at structure
// version 4 and opening the plans or shorts store upgrades no one.

import type { ClipId } from "../gen/domain";
import * as clipsRepo from "./clips-repo";
import * as editsRepo from "./edits-repo";
import * as opfs from "./opfs";
import * as plansRepo from "./plans-repo";
import * as renderCacheRepo from "./render-cache-repo";
import type { ClipRecord, ShortRecord, SourceId, SourceRecord } from "./schema";
import * as shortsRepo from "./shorts-repo";
import * as sources from "./sources-repo";
import * as transcriptRepo from "./transcript-repo";

/** A clip record that is a short. */
export type ShortClip = ClipRecord & { short: ShortRecord };

function isShort(record: ClipRecord): record is ShortClip {
  return record.short !== undefined;
}

/** Every clip on the device that is a short; `[]` when there is none. */
export async function shortClips(): Promise<ShortClip[]> {
  return (await clipsRepo.all()).filter(isShort);
}

/** The clips that are `sourceId`'s shorts. */
export async function shortsOfSource(sourceId: SourceId): Promise<ShortClip[]> {
  return (await shortClips()).filter((clip) => clip.short.sourceKey === sourceId);
}

/**
 * The current source (the newest `sources` row) and its shorts' clips, or
 * `null` when no clip is one of its shorts. The source stores are read only
 * when some clip is a short.
 */
export async function currentShorts(): Promise<{ source: SourceRecord; clips: ShortClip[] } | null> {
  const shorts = await shortClips();
  if (shorts.length === 0) {
    return null;
  }
  const source = await sources.newest();
  if (source === undefined) {
    return null;
  }
  const clips = shorts.filter((clip) => clip.short.sourceKey === source.sourceId);
  return clips.length === 0 ? null : { source, clips };
}

/**
 * Step 4's sweep with shorts to keep (§11.3 path 1): every other folder under
 * `clips/` (one by one, a leftover without a record too), then every other
 * clip's rows in clips, transcripts, edits and plans, then the render cache
 * (one export kept, D-40).
 */
export async function sweepKeeping(keep: readonly ClipId[]): Promise<void> {
  const root = opfs.paths.clipsRoot();
  const kept: readonly string[] = keep;
  for (const name of await opfs.list(root)) {
    if (!kept.includes(name)) {
      await opfs.remove(`${root}/${name}`);
    }
  }
  await Promise.all([
    clipsRepo.keepOnly(keep),
    transcriptRepo.keepOnly(keep),
    editsRepo.keepOnly(keep),
    plansRepo.keepOnly(keep),
    renderCacheRepo.clear(),
  ]);
}

/** One short's folder, then its rows in clips, transcripts, edits and plans. */
export async function removeShortClip(clipId: ClipId): Promise<void> {
  await opfs.remove(opfs.paths.clipDir(clipId));
  await Promise.all([clipsRepo.remove(clipId), transcriptRepo.remove(clipId), editsRepo.remove(clipId), plansRepo.remove(clipId)]);
}

/** What removing a source's shorts is told: whether to open the shorts store anyway, and how to let go of an open short first. */
export type RemoveShorts = {
  /** Open the shorts store even with no short's clip here (`director` on: its rows come before its clips). */
  rows: boolean;
  /** Closes the session of the clip open as one of these, before their files go (the caller's: the store and the workers). */
  release: (clipIds: readonly ClipId[]) => Promise<void>;
};

/**
 * The source's shorts, gone (a cancel, or a new video replacing it): each
 * short's clip as `removeShortClip`, then the source's rows of the shorts
 * store. The store is opened only when one of its shorts was here, or when
 * `director` is on (`rows`), so a build with the flag off upgrades no one.
 */
export async function removeSourceShorts(sourceId: SourceId, clips: readonly ShortClip[], o: { rows: boolean }): Promise<void> {
  for (const clip of clips) {
    await removeShortClip(clip.clipId);
  }
  if (clips.length > 0 || o.rows) {
    await shortsRepo.removeBySource(sourceId);
  }
}

/** `sourceId`'s shorts found and removed as `removeSourceShorts`, an open one's session released first. */
export async function removeShortsOf(sourceId: SourceId, o: RemoveShorts): Promise<void> {
  const mine = await shortsOfSource(sourceId);
  if (mine.length > 0) {
    await o.release(mine.map((short) => short.clipId));
  }
  await removeSourceShorts(sourceId, mine, o);
}

/**
 * Start on a new video (D-581, F-11): the old source's shorts, gone before the
 * old source is. With no short on the device and the store not asked for,
 * only the clip records are read.
 */
export async function removeReplacedShorts(o: RemoveShorts): Promise<void> {
  if (!o.rows && (await shortClips()).length === 0) {
    return;
  }
  const old = await sources.newest();
  if (old !== undefined) {
    await removeShortsOf(old.sourceId, o);
  }
}
