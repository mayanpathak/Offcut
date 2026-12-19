// YouTube's words in Offcut's own transcription windows (docs/link D-803): after the sound is read and before
// `transcribeSourceWindows` runs, every window is filled from the stored captions, so that it finds none missing,
// sends no sound and builds the transcript as today. Whatever is wrong with the captions, nothing is written and
// today's cloud path runs (D-805, plan section 13.6).

import type { CloudWord } from "../gen/api";
import { SOURCE_LIMITS } from "../gen/domain";
import { readCaptions as readTrack } from "../net/helper-types";
import * as linkFolder from "../persistence/link-opfs";
import { readPcm16Window } from "../persistence/opfs";
import type { SourceRecord, SourceWindowRecord } from "../persistence/schema";
import * as sources from "../persistence/sources-repo";
import { pool } from "../workers/pool";
import type { WindowWord } from "../workers/protocol";
import { CAPTIONS_MODEL, captionsOn } from "./captions-config";
import { captionWords } from "./captions-words";
import { type CaptionVerdict, guardVerdict, judgeCaptions } from "./judge-captions";
import { captionsSettled } from "./link-event";
import { windowCount, windowOffsetMs } from "./transcribe-source";

const WINDOW_MS = SOURCE_LIMITS.CLOUD_WINDOW_S * 1000;

/**
 * The words of each window the cloud path would send for a file of `durationMs`, as its answer would hold them:
 * times from the window's start. A word that starts where two windows overlap is in both, and the merge takes it
 * from one (plan section 8).
 */
export function cutWindows(words: readonly CloudWord[], durationMs: number): CloudWord[][] {
  return Array.from({ length: windowCount(durationMs) }, (_, k) => {
    const from = windowOffsetMs(k);
    const lengthMs = Math.min(WINDOW_MS, durationMs - from);
    return words
      .filter((word) => word.start_ms >= from && word.start_ms < from + lengthMs)
      .map((word) => ({ text: word.text, start_ms: word.start_ms - from, end_ms: Math.min(word.end_ms - from, lengthMs) }));
  });
}

/** What the use-case calls; the tests hand in fakes. */
export type PrefillDeps = {
  on(): boolean;
  folder: Pick<typeof linkFolder, "readMeta" | "writeMeta" | "readCaptions">;
  sources: Pick<typeof sources, "windows" | "putWindow" | "update">;
  readWindow(id: string, k: number): Promise<Float32Array<ArrayBuffer>>;
  /** The silence guard, in the worker, as the cloud path calls it. */
  windowWords(p: { words: CloudWord[]; pcm16: Float32Array<ArrayBuffer>; refLevel: number }): Promise<
    { words: WindowWord[]; lengthMs: number } | { cancelled: true }
  >;
};

const browserDeps: PrefillDeps = {
  on: captionsOn,
  folder: linkFolder,
  sources,
  readWindow: readPcm16Window,
  windowWords: (p) => pool.asr.cloudWindowWords(p, { transfer: [p.pcm16.buffer] }),
};

/** What is read of the source. */
type CaptionedSource = Pick<SourceRecord, "sourceId" | "sourceHashPrefix" | "sourceInfo" | "levelP95">;

async function prefill(record: CaptionedSource, signal: AbortSignal, deps: PrefillDeps): Promise<CaptionVerdict> {
  const meta = deps.on() ? await deps.folder.readMeta() : undefined;
  if (meta === undefined || meta.hashPrefix !== record.sourceHashPrefix) {
    return "none";
  }
  if (meta.captions !== "kept" && meta.captions !== "used") {
    // Judged before a reload, or there never were any.
    return meta.captions;
  }
  const settled = async (verdict: CaptionVerdict): Promise<CaptionVerdict> => {
    // A note for after a reload, which then judges again if it is missing: the verdict stands without it.
    await deps.folder.writeMeta({ ...meta, captions: verdict }).catch(() => undefined);
    return verdict;
  };
  const stored = await deps.sources.windows(record.sourceId);
  if ([...stored.values()].some((window) => window.modelVersion !== CAPTIONS_MODEL)) {
    // The cloud has begun: the two are never mixed.
    return settled("none");
  }
  const durationMs = record.sourceInfo.duration;
  const read = readTrack(await deps.folder.readCaptions());
  const track = "ok" in read ? read.ok : undefined;
  const failed = judgeCaptions(track, meta.language, durationMs);
  if (track === undefined || failed !== undefined) {
    return settled(failed ?? "none");
  }

  const ready: SourceWindowRecord[] = [];
  let given = 0;
  let kept = 0;
  for (const [k, words] of cutWindows(captionWords(track.words, durationMs), durationMs).entries()) {
    const pcm16 = await deps.readWindow(record.sourceId, k);
    const spoken = await deps.windowWords({ words, pcm16, refLevel: record.levelP95 ?? Number.NEGATIVE_INFINITY });
    if (signal.aborted || "cancelled" in spoken) {
      return "none";
    }
    given += words.length;
    kept += spoken.words.length;
    ready.push({ words: spoken.words, lengthMs: spoken.lengthMs, modelVersion: CAPTIONS_MODEL });
  }
  const verdict = guardVerdict(given, kept);
  if (verdict !== "used") {
    return settled(verdict);
  }
  for (const [k, window] of ready.entries()) {
    if (signal.aborted) {
      // The source may be gone already: nothing more is written for it.
      return "none";
    }
    if (!stored.has(k)) {
      await deps.sources.putWindow(record.sourceId, k, window);
    }
  }
  await deps.sources.update(record.sourceId, { windowsDone: ready.length, windowsTotal: ready.length });
  return settled(verdict);
}

/**
 * Fills the windows of `record` from the captions kept beside its video, when they are good enough, and says what
 * became of them. It never throws: whatever goes wrong, the answer is `none` and the cloud path runs.
 */
export async function prefillFromCaptions(record: CaptionedSource, signal: AbortSignal, deps: PrefillDeps = browserDeps): Promise<CaptionVerdict> {
  // Not hidden: `none` is the handling (plan section 13.6). The windows that are missing are transcribed as today.
  const verdict = await prefill(record, signal, deps).catch(() => "none" as const);
  // The link's usage event waits for it (section 6.4); a run that was stopped has none.
  captionsSettled(signal.aborted ? "unknown" : verdict);
  return verdict;
}
