// V6.4: copying the parts (v6.4implementation §11.1, D-583, D-593, D-601,
// D-603, A-21; TS §44.8). While the long video's file is in hand, every short
// of the list has its parts copied from it into its own part files, without
// re-encoding, and its `ClipRecord` written (`short.sourceKey` = the
// `SourceId`, which the one-clip sweep keeps). After this the file is no
// longer needed. `copyShortParts` is V6.3's `copyParts` taken out of
// `prepare-short.ts` without its clip-store calls (A-21: the shorts are copied
// in a batch nobody watches); `prepareShort` keeps them, around its own call.
// The disk is checked first (D-593). A copy that fails is that short's
// failure only (`E_SOURCE_PART_COPY`, D-603); a file that can no longer be
// read stops the stage, and the page asks for it (`awaiting_file`).

import type { Assembly, ClipId, ClipInfo, DurMs, PartFile, SourceInfo, SourceSpan } from "../gen/domain";
import { LIMITS } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as opfs from "../persistence/opfs";
import type { SourceRecord } from "../persistence/schema";
import * as shortsRepo from "../persistence/shorts-repo";
import { type ListedShort, useShortsStore } from "../state/shorts-store";
import { type Cancelled, pool } from "../workers/pool";
import type { SourceFailed } from "../workers/protocol";
import { answered, goOn, type Run } from "./pipeline-steps";

/** What a short's copy needs: its source's identity and `SourceInfo`, and its `Assembly`. */
export type CopySpec = {
  /** The source's identity: a `SourceId` (V6.4), or V6.3's source clip id. */
  sourceKey: string;
  /** V6.3 only: the source clip whose transcript is the master (D-583). */
  sourceClip?: ClipId;
  sourceInfo: SourceInfo;
  assembly: Assembly;
  /** The source's hash prefix when it is already known (the sources store's); made from the file otherwise. */
  sourceHashPrefix?: string;
};

export type CopyOptions = {
  run: Run;
  signal: AbortSignal;
  /** Called with the short's `ClipInfo` before any part is copied: `prepareShort`'s clip-store calls go here. */
  onInfo?: (clipInfo: ClipInfo) => void;
};

/** A short's part files, copied, and its record written. */
export type Copied = { clipInfo: ClipInfo; files: PartFile[] };

/** The one place of this file that makes a duration (v2implementation D-59): the media calls take `DurMs`. */
function durationOf(ms: number): DurMs {
  return ms as DurMs;
}

/**
 * The short's `ClipInfo` (D-539), its part files and its record. Each span is
 * already widened by the copy handle and is copied with none more (TS §44.8),
 * into `clips/<id>/parts/<n>.mp4`. Shorts that share source time copy it
 * each into their own files (TS §44.8). A source that cannot be read is the
 * value it gave; the record is written only once every part is copied.
 */
export async function copyShortParts(spec: CopySpec, file: Blob, clipId: ClipId, o: CopyOptions): Promise<Copied | SourceFailed> {
  const { run, signal } = o;
  const { assembly } = spec;
  const clipInfo = answered(await pool.render.shortClipInfo({ source: spec.sourceInfo, assembly }), run.stage, signal);
  o.onInfo?.(clipInfo);

  const spans = answered(await pool.render.planPartFiles({ assembly, handle: LIMITS.PART_COPY_HANDLE }), run.stage, signal);
  const files: PartFile[] = [];
  let bytes = 0;
  for (const [part, span] of spans.entries()) {
    // V6.6b (QT31): an AV1 or VP9 source's parts are converted to H.264; any other's are copied, as today.
    const params = { file, span, handle: durationOf(0), clipId, part };
    const copied = answered(
      await (isConverted(spec.sourceInfo) ? pool.media.convertRange(params) : pool.media.remuxRange(params)),
      run.stage,
      signal,
    );
    if ("failed" in copied) {
      return copied;
    }
    files.push(copied.file);
    bytes += copied.bytes;
  }

  run.stage = "storage";
  const now = Date.now();
  await clipsRepo.put({
    clipId,
    createdAt: now,
    lastOpenedAt: now,
    clipInfo,
    sourceBytes: clipsRepo.toBytes(bytes),
    // A short's prefix is its source's (TS §44.7).
    sourceHashPrefix: spec.sourceHashPrefix ?? (await clipsRepo.hashPrefix(file)),
    short: {
      sourceKey: spec.sourceKey,
      ...(spec.sourceClip !== undefined && { sourceClip: spec.sourceClip }),
      sourceInfo: spec.sourceInfo,
      assembly,
      partFiles: files,
    },
  });
  goOn(signal);
  run.stage = "probe_audio";
  return { clipInfo, files };
}

// --- The copying stage (§11.1) ----------------------------------------------

/** D-593: the posters' room, for the whole list. */
export const POSTER_ROOM_BYTES = 2 * 1024 * 1024;
/** D-593: `out48`, `prog48` and `lvl48`, 4-byte floats at 48 kHz, for each short. */
const AUDIO_FILES = 3;
const FLOAT_BYTES = 4;
const SAMPLES_PER_MS = 48;

function spanMs(span: SourceSpan): number {
  return span.end - span.start;
}

/**
 * D-593: the room the copying stage and what follows it need. For each short,
 * the spans `planPartFiles` gives (they already hold the copy handle and are
 * widened to the keyframe before) at the source's bytes per millisecond, plus
 * its three sound files at its length; plus the posters. A short's length is
 * the sum of its parts, never less than its joined length.
 */
export function copyRoomBytes(record: Pick<SourceRecord, "sourceBytes" | "sourceInfo">, shorts: readonly { spans: readonly SourceSpan[]; parts: readonly SourceSpan[] }[]): number {
  const sourcePerMs = record.sourceInfo.duration > 0 ? record.sourceBytes / record.sourceInfo.duration : 0;
  // V6.6b (QT31): a converted part holds H.264 at the conversion's rate, added to the source's own.
  const perMs = isConverted(record.sourceInfo) ? sourcePerMs + convertedBytesPerMs(record.sourceInfo) : sourcePerMs;
  let needed = POSTER_ROOM_BYTES;
  for (const short of shorts) {
    const copied = short.spans.reduce((n, s) => n + spanMs(s), 0);
    const length = short.parts.reduce((n, s) => n + spanMs(s), 0);
    needed += copied * perMs + AUDIO_FILES * FLOAT_BYTES * SAMPLES_PER_MS * length;
  }
  return Math.ceil(needed);
}

/** V6.6b (QT31): a long source whose shorts' parts are converted, AV1 or VP9 (`routeConvertFile` keeps its kind). */
export function isConverted(info: Pick<SourceInfo, "video_codec">): boolean {
  return info.video_codec === "av1" || info.video_codec === "vp9";
}

/**
 * V6.6b (QT31): the bytes a millisecond of converted video takes: the conversion's bitrate
 * (`workers/media/convert.ts`' `convertBitrate`: 10 Mb/s at 1080p, by area, 2 to 40 Mb/s), which
 * this layer may not import; this file's test and `convert.test.ts` pin the same rates.
 */
export function convertedBytesPerMs(info: Pick<SourceInfo, "display_width" | "display_height">): number {
  const bitrate = Math.min(40_000_000, Math.max(2_000_000, Math.round((10_000_000 * info.display_width * info.display_height) / (1920 * 1080))));
  return bitrate / 8 / 1000;
}

/** How the copying stage ended. */
export type CopyStageOutcome =
  /** Every short tried; each row is "copied" or "failed" (`E_SOURCE_PART_COPY`). */
  | { kind: "copied"; copied: number; failed: number }
  /** D-593: not enough room; nothing was copied. */
  | { kind: "storage_low"; neededBytes: number }
  /** The file can no longer be read: the shorts already copied stay, the page asks for it (D-601). */
  | { kind: "file_unreadable"; detail: string }
  /** The job was cancelled meanwhile; nothing more is written. */
  | { kind: "stopped" };

/** A worker's call cancelled under it is the job's cancel here: the signal says so after each await. */
class CallCancelled extends Error {}

async function answer<T extends object>(call: Promise<T | Cancelled>): Promise<T> {
  const result = await call;
  if ("cancelled" in result) {
    throw new CallCancelled();
  }
  return result;
}

/** A row of the list changed: in the shorts store and in the page's list. */
async function mark(row: ListedShort, change: shortsRepo.ShortRowChange): Promise<void> {
  const next = { ...row, ...change };
  await shortsRepo.updateState(row.sourceId, row.shortId, change).catch(() => undefined);
  useShortsStore.getState().putRow(next);
}

/** The rows still to copy, in list order: "queued", not deleted. */
export function rowsToCopy(rows: readonly ListedShort[]): ListedShort[] {
  return rows.filter((row) => row.state === "queued" && !row.deleted);
}

/**
 * The copying stage: the disk checked, then each short still "queued", in
 * list order, copied from `file` (no clip-store call, A-21) and its row
 * "copied", or "failed" with `E_SOURCE_PART_COPY` (D-603). Rows already
 * copied (a reload, then the same file) are not copied again.
 */
export async function copySourceShorts(record: SourceRecord, file: Blob, signal: AbortSignal): Promise<CopyStageOutcome> {
  const queued = rowsToCopy(useShortsStore.getState().rows.filter((row) => row.sourceId === record.sourceId));
  let plans: { spans: SourceSpan[]; parts: SourceSpan[] }[];
  try {
    plans = [];
    for (const row of queued) {
      const spans = await answer(pool.render.planPartFiles({ assembly: row.spec.assembly, handle: LIMITS.PART_COPY_HANDLE }));
      plans.push({ spans, parts: row.spec.assembly.parts.map((p) => p.src) });
    }
  } catch {
    if (signal.aborted) {
      return { kind: "stopped" };
    }
    // The spans cannot be planned: every short is tried all the same, and fails on its own.
    plans = [];
  }
  if (signal.aborted) {
    return { kind: "stopped" };
  }
  const neededBytes = copyRoomBytes(record, plans);
  const free = await opfs.freeBytes();
  if (free !== null && free < neededBytes) {
    return { kind: "storage_low", neededBytes };
  }

  let copied = 0;
  let failed = 0;
  for (const row of queued) {
    const run: Run = { stage: "probe_audio", sessionOpened: false, audioStarted: false };
    let result: Copied | SourceFailed;
    try {
      result = await copyShortParts(
        { sourceKey: record.sourceId, sourceInfo: record.sourceInfo, assembly: row.spec.assembly, sourceHashPrefix: record.sourceHashPrefix },
        file,
        row.clipId,
        { run, signal },
      );
    } catch {
      // A copy that could not be made (`E_MUX`, a full disk) is this short's alone (D-603).
      if (signal.aborted) {
        return { kind: "stopped" };
      }
      failed += 1;
      await mark(row, { state: "failed", failure: "E_SOURCE_PART_COPY" });
      continue;
    }
    if (signal.aborted) {
      return { kind: "stopped" };
    }
    if ("failed" in result) {
      if (result.failed === "E_SOURCE_READ") {
        // The file moved or changed: the page asks for it; what was copied stays (D-601).
        return { kind: "file_unreadable", detail: result.detail };
      }
      failed += 1;
      await mark(row, { state: "failed", failure: "E_SOURCE_PART_COPY" });
      continue;
    }
    copied += 1;
    await mark(row, { state: "copied" });
  }
  return { kind: "copied", copied, failed };
}

/**
 * D-601: "Continue with the shorts already kept": the rows not yet copied are
 * removed, with whatever of their parts a stopped copy left, and the others go
 * on. Returns how many stay; with none copied nothing changes (the choice is
 * not offered).
 */
export async function keepCopiedOnly(sourceId: SourceRecord["sourceId"]): Promise<number> {
  const rows = useShortsStore.getState().rows.filter((row) => row.sourceId === sourceId);
  const kept = rows.filter((row) => row.state !== "queued");
  if (!kept.some((row) => row.state === "copied")) {
    return 0;
  }
  for (const row of rows) {
    if (row.state === "queued") {
      await shortsRepo.removeRow(sourceId, row.shortId);
      await opfs.remove(opfs.paths.clipDir(row.clipId)).catch(() => undefined);
    }
  }
  useShortsStore.getState().setRows(sourceId, kept);
  return kept.length;
}
