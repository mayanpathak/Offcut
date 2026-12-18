// V6.3 (§12.5, TS §44.4, §44.5, §44.8, D-513, D-546, D-548, D-550, P233): a
// fixed `Assembly` over a source becomes a ready short, a virtual clip the
// editor opens as any other. Its parts are copied from the source into part
// files without re-encoding (`remuxRange`); each part's sound is decoded from
// its file, a little either side of it, where parts share a file only once
// (D-513); the bodies are joined end to end, faded at each join (D-546); the
// master transcript is rebased onto the short's clock. Then the voice chain
// runs on the short here, with the same checks as `run-pipeline.ts`' steps 9
// and 10, and `processPrepared` (steps 11 to 14) makes it ready, its render
// session reading the part files. V6.4's `validate_shorts` will make the
// `Assembly`; until then the development hook `makeShort` gives a fixed one
// over the clip on screen.

import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type { Assembly, ClipId, ClipInfo, DurMs, Part, PartFile, SourceInfo, Transcript } from "../gen/domain";
import { LIMITS } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as opfs from "../persistence/opfs";
import * as sources from "../persistence/sources-repo";
import * as transcriptRepo from "../persistence/transcript-repo";
import * as clipStore from "../state/clip-store";
import * as exportStore from "../state/export-store";
import { pool, WorkerCallError } from "../workers/pool";
import type { PartPcm, PartRead, SourceFailed } from "../workers/protocol";
import { failureShown, signalFor } from "./cancel-job";
import { copyShortParts } from "./copy-short-parts";
import {
  answered,
  capMs,
  failureOf,
  goOn,
  owned,
  type PreparedOptions,
  processPrepared,
  releaseAudio,
  type Run,
  settle,
} from "./pipeline-steps";
import { startShortEdit } from "./start-short";

/**
 * `offcut-dsp`'s `JOIN_XFADE` (TS §44.5): each join of a short is faded over
 * this, and each part's sound is read half of it either side (D-546). A Rust
 * test holds the two equal.
 */
export const JOIN_XFADE_MS = 30;
/** Samples of `pcm48` in one millisecond. */
const SAMPLES_PER_MS = 48;

/** The one place of this file that makes a duration (v2implementation D-59): the media calls take `DurMs`. */
function durationOf(ms: number): DurMs {
  return ms as DurMs;
}

/** What a short is made from (§12.5): no `ShortSpec` before V6.4. */
export type ShortInput = {
  /** The short's own id; the clip store holds it, `importing`. */
  clipId: ClipId;
  /** The source's identity (V6.4's sources store); in V6.3 the source clip's id. */
  sourceKey: string;
  /** V6.3: the source clip, whose stored transcript is the master a restart reads (P234). */
  sourceClip: ClipId;
  /** The source file, read in place by `remuxRange` (the long path's `JsByteReader`). */
  source: Blob;
  sourceInfo: SourceInfo;
  /** The source's words, on the source's clock. */
  master: Transcript;
  assembly: Assembly;
};

/** Where one part's sound is read: its file, and `[fromMs, toMs)` on the source's clock around the part's `[start, end)`. */
export type Region = { file: PartFile; start: number; end: number; fromMs: number; toMs: number };

function internal(detail: string): WorkerCallError {
  return new WorkerCallError({ code: "E_INTERNAL", stage: "probe_audio", retryable: false, detail });
}

/**
 * Each part's region (D-546): the part and `JOIN_XFADE / 2` either side,
 * clamped to the source and to the part file that holds it. A part file
 * holds every part whose span lies within what it covers (TS §44.8).
 */
export function regionsOf(assembly: Assembly, files: readonly PartFile[]): Region[] {
  const half = JOIN_XFADE_MS / 2;
  return assembly.parts.map((part) => {
    const file = files.find((f) => f.covers.start <= part.src.start && part.src.end <= f.covers.end);
    if (file === undefined) {
      throw internal("NoPartFile");
    }
    return {
      file,
      start: part.src.start,
      end: part.src.end,
      fromMs: Math.max(0, part.src.start - half, file.covers.start),
      toMs: Math.min(assembly.source_duration, part.src.end + half, file.covers.end),
    };
  });
}

/**
 * D-513: the reads that cover every region, a file's regions merged where
 * they overlap or touch, so no stretch of a file is decoded twice. In the
 * order of the files' first regions, each file's reads ascending.
 */
export function coveredReads(regions: readonly Region[]): PartRead[] {
  const byFile = new Map<string, Region[]>();
  for (const region of regions) {
    const list = byFile.get(region.file.path) ?? [];
    list.push(region);
    byFile.set(region.file.path, list);
  }
  const reads: PartRead[] = [];
  for (const [path, list] of byFile) {
    let current: PartRead | undefined;
    for (const region of [...list].sort((a, b) => a.fromMs - b.fromMs)) {
      if (current !== undefined && region.fromMs <= current.toMs) {
        current.toMs = Math.max(current.toMs, region.toMs);
      } else {
        current = { path, startsAt: region.file.starts_at, fromMs: region.fromMs, toMs: region.toMs };
        reads.push(current);
      }
    }
  }
  return reads;
}

/** Each part's sound, cut from the read that covers it, as `concatParts` takes it: head, body, tail (D-546). */
export function partPcmOf(regions: readonly Region[], reads: readonly PartRead[], pcm48: readonly Float32Array[]): PartPcm[] {
  return regions.map((region) => {
    const index = reads.findIndex(
      (read) => read.path === region.file.path && read.fromMs <= region.fromMs && region.toMs <= read.toMs,
    );
    const read = reads[index];
    const pcm = pcm48[index];
    if (read === undefined || pcm === undefined) {
      throw internal("NoRead");
    }
    const head = (region.start - region.fromMs) * SAMPLES_PER_MS;
    const body = (region.end - region.start) * SAMPLES_PER_MS;
    const tail = (region.toMs - region.end) * SAMPLES_PER_MS;
    const offset = (region.fromMs - read.fromMs) * SAMPLES_PER_MS;
    const part = pcm.slice(offset, offset + head + body + tail);
    if (part.length !== head + body + tail) {
      throw internal("ShortRead");
    }
    return { pcm48: part, head, body, tail };
  });
}

/** `pcm48` as exactly the short's samples: TS §44.5 pads or trims one sample at most, never more. */
function exactly(pcm48: Float32Array<ArrayBuffer>, duration: DurMs): Float32Array<ArrayBuffer> {
  const length = Math.round(duration * SAMPLES_PER_MS);
  if (Math.abs(pcm48.length - length) > 1) {
    throw new WorkerCallError({ code: "E_INTERNAL", stage: "audio_chain", retryable: false, detail: "ShortLength" });
  }
  if (pcm48.length === length) {
    return pcm48;
  }
  const fitted = new Float32Array(length);
  fitted.set(pcm48.subarray(0, length));
  return fitted;
}

/** A source or part file that could not be read, as the failure the clip keeps. */
function sourceFailure(failed: SourceFailed): WorkerCallError {
  return new WorkerCallError({
    code: failed.failed === "E_SOURCE_AUDIO" ? "E_DECODE_AUDIO" : "E_STORAGE_IO",
    stage: "probe_audio",
    retryable: false,
    detail: failed.detail,
  });
}

/** What every run of a short starts from, once its part files exist. */
type Prepared = {
  clipId: ClipId;
  clipInfo: ClipInfo;
  sourceInfo: SourceInfo;
  master: Transcript;
  assembly: Assembly;
  files: PartFile[];
};

/**
 * 1, 2. The short's `ClipInfo` (D-539), its part files and its record. Each
 * span is already widened by the copy handle and is copied with none more
 * (TS §44.8), into `clips/<id>/parts/<n>.mp4`. The record holds what a run
 * that starts again needs (D-547): the short reads its part files, never its
 * source again.
 */
async function copyParts(input: ShortInput, run: Run, signal: AbortSignal): Promise<Prepared> {
  const { clipId, assembly } = input;
  // V6.4 (D-583, A-21): the copy is `copy-short-parts.ts`'; the clip-store calls stay here, around it.
  const copied = await copyShortParts(input, input.source, clipId, {
    run,
    signal,
    onInfo: (clipInfo) => {
      clipStore.accepted(clipInfo);
      clipStore.processing("probe_audio", false);
    },
  });
  if ("failed" in copied) {
    throw sourceFailure(copied);
  }
  return { clipId, clipInfo: copied.clipInfo, sourceInfo: input.sourceInfo, master: input.master, assembly, files: copied.files };
}

/**
 * 3 to 9: from the part files to "ready". The part files are the short's
 * `SourceMedia` (TS §44.3, §44.8): each part's sound is read from the file
 * that holds it, at the time inside it, and the render session reads the
 * same files.
 */
async function fromParts(p: Prepared, startedAt: number, run: Run, signal: AbortSignal, o: PreparedOptions = {}): Promise<void> {
  const { clipId, clipInfo, assembly, files } = p;
  // V6.4 (D-598): a short the queue prepares sends none of a clip's events.
  const quiet = o.background === true;

  // 2a. V6.6b (P324a, the founder's addition): with `finished_look`, the
  //     short starts with the remembered Enhance settings and the look, as a
  //     clip does (`run-pipeline.ts`' 1a), before its first scene. Without
  //     the flag this is the run of before: nothing is read, nothing is set.
  if (FEATURES.finished_look) {
    await startShortEdit();
  }

  // 3. Every part's sound from its file, a stretch shared by two parts decoded once (D-513).
  const regions = regionsOf(assembly, files);
  const reads = coveredReads(regions);
  const heard = answered(await pool.media.partAudio({ info: p.sourceInfo, reads }), run.stage, signal);
  if ("failed" in heard) {
    throw sourceFailure(heard);
  }
  const parts = partPcmOf(regions, reads, heard.pcm48);

  // 4. The bodies end to end, faded at each join (D-546), exactly as long as the short.
  run.stage = "audio_chain";
  const joined = answered(
    await pool.audio.concatParts(
      { parts, xfade: durationOf(JOIN_XFADE_MS) },
      { transfer: parts.map((part) => part.pcm48.buffer) },
    ),
    run.stage,
    signal,
  );
  const pcm48 = exactly(owned(joined.pcm48), clipInfo.duration);

  // 5. The short's words on its own clock (TS §44.4).
  run.stage = "probe_audio";
  const transcript = answered(await pool.media.rebaseTranscript({ master: p.master, assembly }), run.stage, signal);

  // 6. The voice chain on the short, as the clip path's steps 4 and 5; every
  //    path below waits for it (D-90).
  clipStore.pushFeed({ kind: "cleaning_voice" });
  const chainAt = performance.now();
  run.audioStarted = true;
  const chain = settle(
    pool.audio
      // V6.7 (D-763, P350): with `music` on, the source is kept for its bed.
      .runChain({ pcm48, ...(FEATURES.motion && { level: true }), ...(FEATURES.music && { keepSource: true }) }, { transfer: [pcm48.buffer] })
      .then((r) => answered(r, "audio_chain", signal)),
  ).then((c) => {
    if ("ok" in c && !quiet) {
      track({ name: "stage_timing", props: { stage: "audio_chain", duration_ms: capMs(c.at - chainAt) } });
    }
    return c;
  });

  // 7. The clip path's step 9, on the rebased words: too few to caption, and
  //    once the chain has settled the short cannot be used; its files go.
  if (transcript.words.length < LIMITS.MIN_WORDS) {
    await chain;
    releaseAudio(run);
    clipStore.noSpeech();
    if (!quiet) {
      track({ name: "clip_rejected", props: { reject_reason: "REJECT_NO_SPEECH" } });
    }
    await opfs.remove(opfs.paths.clipDir(clipId)).catch(() => undefined);
    return;
  }

  // 8. The clip path's step 10: the chain's failure, if it had one.
  run.stage = "audio_chain";
  const c = await chain;
  goOn(signal);
  if ("failure" in c) {
    throw c.failure;
  }

  // 9. Steps 11 to 14 (D-550), the render session reading the part files.
  const { edit } = clipStore.useClipStore.getState();
  const media = { transcript, clipInfo, edit, startedAt, short: { assembly, partFiles: files } };
  await (quiet ? processPrepared(clipId, media, run, signal, o) : processPrepared(clipId, media, run, signal));
}

/**
 * Runs `prepare` and then `fromParts` as `runPipeline` runs a clip: a failure
 * is stored on the short and reported once, a cancel ends with it `accepted`,
 * and the session and the audio worker are let go of.
 */
async function runShort(prepare: (run: Run, signal: AbortSignal) => Promise<Prepared>, o: PreparedOptions = {}): Promise<void> {
  const startedAt = performance.now();
  const signal = signalFor("pipeline");
  const run: Run = { stage: "probe_audio", sessionOpened: false, audioStarted: false };
  try {
    await fromParts(await prepare(run, signal), startedAt, run, signal, o);
  } catch (error) {
    releaseAudio(run);
    if (run.sessionOpened) {
      await pool.render.closeSession().catch(() => undefined);
    }
    if (signal.aborted) {
      clipStore.cancelledRun();
      return;
    }
    const failure = failureOf(error);
    const shown = failure ?? { code: "E_INTERNAL", stage: run.stage, retryable: false };
    clipStore.failed(shown);
    // V6.4 (D-598): the queue's short keeps its failure on its card; no clip event is sent.
    if (o.background !== true) {
      failureShown(shown);
    }
    if (failure === null) {
      throw error;
    }
  }
}

/**
 * Takes the short the clip store holds (`importing`) to `ready`, or to
 * `failed` or `rejected`: its part files copied and its record written
 * first, then its run.
 */
export async function prepareShort(input: ShortInput): Promise<void> {
  if (clipStore.useClipStore.getState().clipId !== input.clipId) {
    throw new Error("prepareShort: this is not the clip in work");
  }
  clipStore.markShort();
  await runShort((run, signal) => copyParts(input, run, signal));
}

/**
 * V6.3 (§12.6, P234): a short's run started again (Retry, "Process again"),
 * from its record and the part files it holds; nothing is copied again and
 * its source is not read. The master is its source's transcript, stored
 * under the source clip's id (`sourceClip`; V6.4's sources store replaces it). The silence profile is made again from the
 * new `out48` by the run itself (D-545). `runPipeline` sends a short here.
 */
export async function restartShort(clipId: ClipId): Promise<void> {
  const clip = clipStore.useClipStore.getState();
  if (clip.clipId !== clipId) {
    throw new Error("restartShort: this is not the clip in work");
  }
  // failed → processing, or accepted → processing; the store refuses any other state (INV-16).
  if (clip.status === "failed") {
    clipStore.retried();
  } else {
    clipStore.processing("probe_audio", false);
  }
  if (clipStore.useClipStore.getState().status !== "processing") {
    return;
  }
  await runShort(() => copiedOf(clipId));
}

/**
 * What a short with its part files starts from: its record, and its master,
 * the V6.3 source clip's transcript (`sourceClip`), or (V6.4, D-583) its long
 * source's master transcript, from the sources store, when the record has no
 * source clip and its `sourceKey` is the source on this device (D-415).
 */
async function copiedOf(clipId: ClipId): Promise<Prepared> {
  const record = await clipsRepo.get(clipId);
  const short = record?.short;
  if (record === undefined || short === undefined) {
    throw internal("NoShortRecord");
  }
  let master: Transcript | undefined;
  if (short.sourceClip === undefined) {
    const source = await sources.newest();
    master = source?.sourceId === short.sourceKey ? await sources.getMaster(source.sourceId) : undefined;
  } else {
    master = (await transcriptRepo.get(short.sourceClip))?.transcript;
  }
  if (master === undefined) {
    throw internal("NoMaster");
  }
  return {
    clipId,
    clipInfo: record.clipInfo,
    sourceInfo: short.sourceInfo,
    master,
    assembly: short.assembly,
    files: short.partFiles,
  };
}

/** How `prepareCopied` ended, as the clip store holds it afterwards. */
export type CopiedOutcome = { kind: "ready" } | { kind: "failed"; code: string } | { kind: "rejected" } | { kind: "cancelled" };

/**
 * V6.4 (D-583, D-584, D-598, P260): a short whose parts are copied, made
 * ready from its record and part files, as `restartShort` does: the clip
 * store holds it (`importing`, from `begin`), nothing is copied, its source
 * is not read. With `background` (the queue), no clip event and no notice.
 * Its session and audio stay held, as after any run; the caller lets go.
 * An error that is not an `AppFailure` is thrown, as `runShort` throws it.
 */
export async function prepareCopied(clipId: ClipId, o: PreparedOptions = {}): Promise<CopiedOutcome> {
  const clip = clipStore.useClipStore.getState();
  if (clip.clipId !== clipId || clip.status !== "importing") {
    throw new Error("prepareCopied: this is not the clip in work");
  }
  clipStore.markShort();
  const record = await clipsRepo.get(clipId).catch(() => undefined);
  if (record?.short === undefined) {
    const failure = internal("NoShortRecord").failure;
    clipStore.failed(failure);
    return { kind: "failed", code: failure.code };
  }
  clipStore.accepted(record.clipInfo);
  clipStore.processing("probe_audio", false);
  // An error that is not a failure is thrown on (the clip store holds it as failed): the caller's.
  await runShort(() => copiedOf(clipId), o);
  const after = clipStore.useClipStore.getState();
  if (after.status === "ready") {
    return { kind: "ready" };
  }
  if (after.status === "rejected") {
    return { kind: "rejected" };
  }
  if (after.status === "failed") {
    return { kind: "failed", code: after.failure?.code ?? "E_INTERNAL" };
  }
  return { kind: "cancelled" };
}

// --- The development driver (D-548) ------------------------------------------

/**
 * D-548, development builds only (`ui/dev-hooks.ts` installs it, with a new
 * id made by `import-clip.ts`' `newClipId`): the clip on screen, `ready`,
 * becomes the source of a short of `parts` in play order. Its file
 * `clips/<id>/source` is read in place, its transcript is the master. The
 * clip on screen is let go of as "Start over" does, but its files and records
 * stay: the short is copied from them, and starts again from its master.
 * Resolves with the short's id once it is ready, failed or rejected.
 */
export async function makeShort(parts: Part[], clipId: ClipId): Promise<ClipId> {
  const clip = clipStore.useClipStore.getState();
  if (clip.status !== "ready" || clip.clipId === undefined || clip.clipInfo === undefined || clip.transcript === undefined) {
    throw new Error("makeShort: no ready clip on screen");
  }
  const sourceId = clip.clipId;
  const master = clip.transcript;
  const source = await opfs.getFile(opfs.paths.clipSource(sourceId));
  const described = await pool.media.sourceInfo({ file: source });
  if (!("info" in described) || described.info === null) {
    throw new Error("makeShort: the clip's file has no SourceInfo");
  }
  const checked = await pool.render.checkAssembly({ parts, sourceDuration: clip.clipInfo.duration });
  if (!("ok" in checked)) {
    throw new Error(`makeShort: the parts were refused (${"refused" in checked ? checked.refused : "cancelled"})`);
  }

  clipStore.reset();
  const exported = exportStore.useExportStore.getState().status;
  if (exported === "done" || exported === "failed") {
    exportStore.reset();
  }
  // The worker does one thing at a time: a preview that still plays would refuse the close.
  await pool.render.previewPause().catch(() => undefined);
  await pool.render.closeSession().catch(() => undefined);

  clipStore.begin(clipId, "user");
  await prepareShort({
    clipId,
    sourceKey: sourceId,
    sourceClip: sourceId,
    source,
    sourceInfo: described.info,
    master,
    assembly: checked.ok,
  });
  return clipId;
}
