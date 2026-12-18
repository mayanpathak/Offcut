// V6.7 (v6.7implementation D-763, F-6; CP 1 Q9, P354a): a long source's bed,
// read once on the whole source and given to every short made from it.
//
// A short's own sound is too dense to tell (a 41 s short holds fewer than
// `BED_MIN_GAPS` voice-free runs, so `two-80lpa`'s short read "quiet" and got
// music over its own, CP 1). The source is read instead, once, on TE-51's
// set-up: three of its 90 s windows (`SOURCE_BED_AT`) of the sound it keeps
// on disk (`pcm16.f32`), with the master transcript's words, by the audio
// worker (`sourceBed`). The read starts when the source reaches the Director
// (the audio worker is idle while the Director answers and the parts are
// copied) and the queue waits for it before its first short, since the audio
// worker takes one job at a time. The reading is kept on the source record;
// a short of it takes that reading (`sourceBedOfClip`), a short made from a
// clip takes the clip's (read on its whole sound). Without `music` nothing of
// this runs. A read that fails leaves the bed unknown: each short reads its
// own, as before (D-772: never a failed short).

import { FEATURES, type FeatureFlags } from "../config/features";
import { SOURCE_LIMITS, type SoundBed, type Transcript } from "../gen/domain";
import type { ClipId } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import { readPcm16Window } from "../persistence/opfs";
import type { SourceId, SourceRecord } from "../persistence/schema";
import * as sources from "../persistence/sources-repo";
import { pool } from "../workers/pool";
import { windowCount, windowOffsetMs } from "./transcribe-source";

/** The reads in flight, by source: each ends with the bed it kept, or `null`. */
const reads = new Map<SourceId, Promise<SoundBed | null>>();

/** Whether a worker's answer is a bed. */
function isBed(value: unknown): value is SoundBed {
  return value === "music" || value === "quiet";
}

/**
 * The source's windows the bed is read on, each with its words from its
 * start (a word read whole inside the window). The windows are those the
 * audio worker names for the source's length.
 */
async function windowsOf(record: SourceRecord, master: Transcript): Promise<{ pcm16: Float32Array; spans: Uint32Array }[]> {
  const at = await pool.audio.sourceBedWindows({ windowCount: windowCount(record.sourceInfo.duration) });
  if (!Array.isArray(at)) {
    return [];
  }
  const windowMs = SOURCE_LIMITS.CLOUD_WINDOW_S * 1000;
  const windows: { pcm16: Float32Array; spans: Uint32Array }[] = [];
  for (const k of at) {
    const from = windowOffsetMs(k);
    const words = master.words.filter((w) => w.start_ms >= from && w.end_ms <= from + windowMs);
    windows.push({
      pcm16: await readPcm16Window(record.sourceId, k),
      spans: Uint32Array.from(words.flatMap((w) => [w.start_ms - from, w.end_ms - from])),
    });
  }
  return windows;
}

/**
 * Reads the source's bed and keeps it on its record; `null` when it cannot
 * be read or the job ended. The source's job ending cancels the worker's
 * read between windows. Never throws.
 */
async function readSourceBed(record: SourceRecord, master: Transcript, signal: AbortSignal): Promise<SoundBed | null> {
  const onAbort = (): void => {
    void pool.cancel("audio");
  };
  try {
    const windows = await windowsOf(record, master);
    if (signal.aborted) {
      return null;
    }
    signal.addEventListener("abort", onAbort, { once: true });
    const bed: unknown = await pool.audio.sourceBed({ windows }, { transfer: windows.flatMap((w) => [w.pcm16.buffer, w.spans.buffer]) });
    if (!isBed(bed) || signal.aborted) {
      return null;
    }
    await sources.update(record.sourceId, { soundBed: bed });
    return bed;
  } catch {
    return null;
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

/**
 * With `music` on, starts reading the source's bed (the source reached the
 * Director; `master` is its transcript), unless it is known or being read.
 */
export function startSourceBed(record: SourceRecord, master: Transcript, signal: AbortSignal, flags: Pick<FeatureFlags, "music"> = FEATURES): void {
  if (!flags.music || record.soundBed !== undefined || reads.has(record.sourceId)) {
    return;
  }
  const id = record.sourceId;
  reads.set(
    id,
    readSourceBed(record, master, signal).finally(() => reads.delete(id)),
  );
}

/**
 * With `music` on, the source's bed once read: the read in flight awaited,
 * or, when the job continues after a reload with no bed kept, read now.
 * Resolves when the audio worker is free of it. Never throws.
 */
export async function sourceBedRead(record: SourceRecord, signal: AbortSignal, flags: Pick<FeatureFlags, "music"> = FEATURES): Promise<SoundBed | null> {
  if (!flags.music) {
    return null;
  }
  const inFlight = reads.get(record.sourceId);
  if (inFlight !== undefined) {
    return inFlight;
  }
  const kept = await sources.get(record.sourceId).catch(() => undefined);
  if (kept?.soundBed !== undefined) {
    return kept.soundBed;
  }
  const master = await sources.getMaster(record.sourceId).catch(() => undefined);
  if (master === undefined || kept === undefined) {
    return null;
  }
  startSourceBed(kept, master, signal, flags);
  return reads.get(record.sourceId) ?? null;
}

/**
 * The bed of a short's source: its long source's kept reading, or, for a
 * short made from a clip, that clip's; `undefined` for a clip that is not a
 * short, or a source whose bed is unknown.
 */
export async function sourceBedOfClip(clipId: ClipId): Promise<SoundBed | undefined> {
  const short = (await clipsRepo.get(clipId).catch(() => undefined))?.short;
  if (short === undefined) {
    return undefined;
  }
  if (short.sourceClip !== undefined) {
    return (await clipsRepo.get(short.sourceClip).catch(() => undefined))?.soundBed;
  }
  // A long source's short: its `sourceKey` is the source's id (D-583).
  return (await sources.get(short.sourceKey as SourceId).catch(() => undefined))?.soundBed;
}
