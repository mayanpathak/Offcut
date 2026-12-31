// The media worker: copies a dropped file to OPFS, probes and validates it,
// and decodes its audio to PCM at 48 kHz and 16 kHz (TS §15). The rules are
// in Rust; this file is the browser glue around them.

import { type Bytes, type ClipId, type ClipInfo, type Hz, LIMITS, type RejectReason } from "../gen/domain";
import { type CoreApi, loadCore } from "../wasm/load-core";
import { decodeAudio } from "./media/audio-decode";
import { byteSize, importToOpfs, openSource } from "./media/import";
import type { MediaWorkerApi } from "./protocol";
import type { Entry, ProbeInfo, RouteFlags, RouteReject, SourceInfo, VideoDetail } from "../gen/domain";
import { SOURCE_LIMITS } from "../gen/domain";
import { fileHandle, OpfsError, paths } from "../persistence/opfs";
import type { CoreSourceDemuxer, Routed } from "../wasm/load-core";
import { type PcmFile, SourceAudioError, writeWholePcm16 } from "./media/audio-region";
import { fileRandomAccess, SourceReadError } from "./media/file-random-access";
import type { SourceFailed, SourceId } from "./protocol";
import { CANCELLED, type Handlers, type JobContext, serveWorker, WorkerFailure } from "./rpc-worker";
// V6.3 (§12.2, P229): a short's part files.
import type { Assembly, DurMs, PartFile, SourceSpan, Transcript } from "../gen/domain";
import type { PartSink } from "../wasm/load-core";
import { OpfsSink } from "./render/opfs-sink";
// V6.3 (§12.5, P233): a short's sound, from its part files.
import { decodeAudioRegion, type DecodedChunk, regionOf } from "./media/audio-region";
import type { PartRead } from "./protocol";
// V6.4 (D-562, D-567, P244): Opus behind `opus_audio` (the page's `accept`), asked of the browser per file.
import type { AudioAccept } from "./protocol";
// V6.4 (D-571, P254): the whole source's profile, for the Director.
import { silenceOfPcm16 } from "./media/source-silence";
// V6.6b (QT30): an AV1 or VP9 file converted on the clip page, with `finished_look`.
import type { VideoCodec } from "../gen/domain";
import { convertClip } from "./media/convert-clip";
// V6.6b (QT31): an AV1 or VP9 long video's shorts, converted span by span.
import type { ConvertibleVideo } from "../wasm/load-core";
import { ConvertError } from "./media/convert";
import { asConverted, conversionCodec, convertibleOf, convertPart, keepKind } from "./media/convert-source";
import { hevcClipOk } from "./media/phone-hevc";
// Link release (docs/link D-810): a file that came from a pasted link.
import { routeLink } from "./media/route-link";

/** The rate an Opus decoder always outputs (RFC 7845 §4.2; `opus.rs`' `OPUS_RATE`). */
const OPUS_RATE = 48_000;

type Probed = { ok: ClipInfo } | { rejected: RejectReason };

// The clip this worker accepted last. `extractAudio` is given a clip id only
// (TS §14.2) and needs the clip's `ClipInfo`.
let accepted: { clipId: ClipId; info: ClipInfo } | undefined;

/** Steps 3 to 6 of `importAndProbe`, on a source file that is open. */
async function probeSource(core: CoreApi, handle: FileSystemSyncAccessHandle): Promise<Probed> {
  const size = byteSize(handle);
  const demuxer = core.openDemuxer(handle);
  if ("rejected" in demuxer) {
    return demuxer;
  }
  try {
    const video = demuxer.probe(size).video;
    const description = demuxer.videoDescription();
    let supported = false;
    if (video?.codec === "h264" && description !== undefined) {
      try {
        const answer = await VideoDecoder.isConfigSupported({
          codec: video.codec_string,
          description,
          codedWidth: video.coded_width,
          codedHeight: video.coded_height,
        });
        supported = answer.supported === true;
      } catch {
        // A config the browser cannot even read is one it cannot decode.
        supported = false;
      }
    }
    return core.probeAndValidate(demuxer, size, supported);
  } finally {
    demuxer.free();
  }
}

/** The PCM as exactly `length` samples: cut, or padded with silence (D-34). */
function fit(pcm: Float32Array, length: number): Float32Array {
  if (pcm.length === length) {
    return pcm;
  }
  const fitted = new Float32Array(length);
  fitted.set(pcm.subarray(0, length));
  return fitted;
}

async function importAndProbe(p: { clipId: ClipId; file: File }, ctx: JobContext): Promise<Probed | typeof CANCELLED> {
  // The size rule comes before any copy (TS §15.2).
  if ((p.file.size as Bytes) > LIMITS.MAX_FILE_SIZE) {
    return { rejected: "REJECT_FILE_SIZE" };
  }
  const handle = await importToOpfs(
    p.clipId,
    p.file,
    () => ctx.isCancelled(),
    (progress) => {
      ctx.progress(progress);
    },
  );
  if (handle === CANCELLED) {
    return CANCELLED;
  }
  try {
    const result = await probeSource(await loadCore(), handle);
    accepted = "ok" in result ? { clipId: p.clipId, info: result.ok } : undefined;
    return result;
  } finally {
    // The render worker opens the source later; it must be closed here (TS §31).
    handle.close();
  }
}

async function extractAudio(
  p: { clipId: ClipId },
  ctx: JobContext,
): Promise<{ pcm48: Float32Array; pcm16: Float32Array } | typeof CANCELLED> {
  const core = await loadCore();
  const handle = await openSource(p.clipId, { create: false });
  try {
    // A clip this worker did not just accept is probed again.
    if (accepted?.clipId !== p.clipId) {
      const result = await probeSource(core, handle);
      if (!("ok" in result)) {
        throw new WorkerFailure("E_INTERNAL", "NotAccepted");
      }
      accepted = { clipId: p.clipId, info: result.ok };
    }
    const info = accepted.info;
    const mono = await decodeAudio(handle, info, () => ctx.isCancelled());
    if (mono === CANCELLED) {
      return CANCELLED;
    }
    const rate = info.audio_sample_rate;
    return {
      pcm48: fit(core.resample(mono, rate, 48_000 as Hz), Math.round(info.duration * 48)),
      pcm16: fit(core.resample(mono, rate, 16_000 as Hz), Math.round(info.duration * 16)),
    };
  } finally {
    handle.close();
  }
}

// --- V6.1: the long path (v6.1implementation §6.4, §7.2) ---------------------

/** The demuxer calls routing needs; both demuxers have them. */
type Routable = Pick<CoreSourceDemuxer, "probe" | "videoDetail" | "hevcDescription" | "videoDescription" | "audioDescription">;

/** The browser's answer for the video: H.264 with its `avcC`, HEVC with its `hvcC` (D-398). */
async function decodeSupported(d: Routable, probe: ProbeInfo, detail: VideoDetail): Promise<boolean> {
  const video = probe.video;
  if (video === null) {
    return false;
  }
  const config =
    video.codec === "h264"
      ? { codec: video.codec_string, description: d.videoDescription() }
      : video.codec === "hevc"
        ? { codec: detail.hevc_codec_string ?? undefined, description: d.hevcDescription() }
        : undefined;
  if (config?.codec === undefined || config.description === undefined) {
    return false;
  }
  try {
    const answer = await VideoDecoder.isConfigSupported({
      codec: config.codec,
      description: config.description,
      codedWidth: video.coded_width,
      codedHeight: video.coded_height,
    });
    return answer.supported === true;
  } catch {
    // A config the browser cannot even read is one it cannot decode.
    return false;
  }
}

/**
 * V6.4 (D-567): the browser's answer for an Opus track, asked with the
 * demuxer's description, which is none for Opus (TE-33, D-563). Any other
 * track is `false`: rule 8 decides it.
 */
async function opusSupported(d: Pick<CoreSourceDemuxer, "audioDescription">, probe: ProbeInfo): Promise<boolean> {
  const audio = probe.audio;
  if (audio?.codec !== "opus") {
    return false;
  }
  const description = d.audioDescription();
  try {
    const answer = await AudioDecoder.isConfigSupported({
      codec: "opus",
      sampleRate: OPUS_RATE,
      numberOfChannels: audio.channels,
      ...(description === undefined ? {} : { description }),
    });
    return answer.supported === true;
  } catch {
    // A config the browser cannot even read is one it cannot decode.
    return false;
  }
}

async function routeOpened(
  core: CoreApi,
  d: Routable,
  size: Bytes,
  entry: Entry,
  flags: RouteFlags,
  given: AudioAccept | undefined,
  found: ConvertibleVideo | null = null,
): Promise<Routed> {
  const probe = d.probe(size);
  const detail = d.videoDetail();
  // V6.4 (D-562): the build's acceptance; the browser is asked only when the build accepts Opus.
  const accept = { opus: given?.opus === true };
  // V6.6b (QT31): an AV1 or VP9 file this browser can convert is routed as the H.264 it becomes.
  const codec = found === null ? null : await conversionCodec(found, (probe.video?.avg_fps ?? 0) / 1000 || 30);
  if (found !== null && codec !== null) {
    const converting = { video: true, opus: accept.opus && (await opusSupported(d, probe)) };
    return keepKind(core.routeProbeWith(asConverted(probe, codec), detail, converting, entry, flags, accept), found.kind);
  }
  const answers = {
    video: await decodeSupported(d, probe, detail),
    opus: accept.opus && (await opusSupported(d, probe)),
  };
  return core.routeProbeWith(probe, detail, answers, entry, flags, accept);
}

/** A thrown source failure as the value the long path returns (`protocol.ts`, `SourceFailed`). */
function asSourceFailed(thrown: unknown): SourceFailed | undefined {
  if (thrown instanceof SourceReadError) {
    return { failed: "E_SOURCE_READ", detail: "Read" };
  }
  if (thrown instanceof SourceAudioError) {
    return { failed: "E_SOURCE_AUDIO", detail: thrown.detail };
  }
  if (typeof thrown === "object" && thrown !== null && "code" in thrown) {
    const detail = "detail" in thrown && typeof thrown.detail === "string" ? thrown.detail : "Error";
    if (thrown.code === "E_SOURCE_READ" || thrown.code === "E_SOURCE_AUDIO") {
      return { failed: thrown.code, detail };
    }
  }
  return undefined;
}

/** Opens a dropped file in place; a refusal or a failure to read is a value. */
function openInPlace(core: CoreApi, file: File): CoreSourceDemuxer | { rejected: RejectReason } | SourceFailed {
  try {
    return core.openDemuxerReader(fileRandomAccess(file));
  } catch (thrown) {
    const failed = asSourceFailed(thrown);
    if (failed !== undefined) {
      return failed;
    }
    throw thrown;
  }
}

async function routeFile(p: { file: File; entry: Entry; flags: RouteFlags; accept?: AudioAccept }): Promise<Routed | SourceFailed> {
  return routeFileAs(p, false);
}

/** V6.6b (QT31): `routeFile` with an AV1 or VP9 MP4 or MOV routed as the H.264 it will be converted to. */
async function routeConvertFile(p: { file: File; entry: Entry; flags: RouteFlags; accept?: AudioAccept }): Promise<Routed | SourceFailed> {
  return routeFileAs(p, true);
}

async function routeFileAs(
  p: { file: File; entry: Entry; flags: RouteFlags; accept?: AudioAccept },
  convert: boolean,
): Promise<Routed | SourceFailed> {
  const core = await loadCore();
  const d = openInPlace(core, p.file);
  if ("rejected" in d || "failed" in d) {
    return d;
  }
  try {
    const found = convert ? convertibleOf(core, fileRandomAccess(p.file)) : null;
    return await routeOpened(core, d, p.file.size as Bytes, p.entry, p.flags, p.accept, found);
  } catch (thrown) {
    const failed = asSourceFailed(thrown);
    if (failed !== undefined) {
      return failed;
    }
    throw thrown;
  } finally {
    d.free();
  }
}

async function importAndRoute(
  p: { clipId: ClipId; file: File; flags: RouteFlags; accept?: AudioAccept; convert?: boolean },
  ctx: JobContext,
): Promise<{ ok: ClipInfo } | { rejected: RouteReject; unconvertible?: VideoCodec } | typeof CANCELLED> {
  // The size rule comes before any copy; 16 GB with `high_res` on (DC-3).
  const limit = p.flags.high_res ? SOURCE_LIMITS.MAX_FILE_SIZE_HIGH_RES : LIMITS.MAX_FILE_SIZE;
  if ((p.file.size as Bytes) > limit) {
    return { rejected: "REJECT_FILE_SIZE" };
  }
  // V6.6b (QT30): from `importConvertAndRoute`, an AV1 or VP9 file is converted in place of the copy.
  const conversion =
    p.convert === true
      ? await convertClip(await loadCore(), { clipId: p.clipId, file: p.file, maxDuration: LIMITS.MAX_CLIP_DURATION }, ctx)
      : { none: true as const };
  if (conversion === CANCELLED || "rejected" in conversion) {
    return conversion;
  }
  if ("unconvertible" in conversion) {
    return { rejected: "REJECT_VIDEO_CODEC", unconvertible: conversion.unconvertible };
  }
  const handle = "converted" in conversion ? conversion.converted : await importToOpfs(
    p.clipId,
    p.file,
    () => ctx.isCancelled(),
    (progress) => {
      ctx.progress(progress);
    },
  );
  if (handle === CANCELLED) {
    return CANCELLED;
  }
  try {
    const core = await loadCore();
    const d = core.openDemuxer(handle);
    if ("rejected" in d) {
      return d;
    }
    try {
      // As read (P174): the render worker, frozen, configures its decoder with the `avcC`
      // only, so an HEVC clip could not be previewed or exported. HEVC stays refused on the
      // clip page (ON section 6, "H.264 up to 4K only"); the long page reads HEVC sources' sound.
      if (d.probe(byteSize(handle)).video?.codec === "hevc" && !hevcClipOk()) {
        return { rejected: "REJECT_HEVC" };
      }
      const routed = await routeOpened(core, d, byteSize(handle), "clip", p.flags, p.accept);
      if ("clip" in routed) {
        accepted = { clipId: p.clipId, info: routed.clip };
        return { ok: routed.clip };
      }
      accepted = undefined;
      // The clip page never routes to the long path (rule 15): a long file is too long here.
      return "rejected" in routed ? routed : { rejected: "REJECT_DURATION" };
    } finally {
      d.free();
    }
  } finally {
    // The render worker opens the source later; it must be closed here (TS §31).
    handle.close();
  }
}

/** `sources/<id>/pcm16.f32` through a sync handle; the directory is made when absent. */
async function openPcm16(sourceId: SourceId): Promise<FileSystemSyncAccessHandle> {
  try {
    return await (await fileHandle(paths.sourcePcm16(sourceId), { create: true })).createSyncAccessHandle();
  } catch (error) {
    throw new WorkerFailure(
      error instanceof OpfsError && error.kind === "quota" ? "E_STORAGE_QUOTA" : "E_STORAGE_IO",
      error instanceof Error ? error.name : "Error",
    );
  }
}

async function extractSourcePcm16(
  p: { sourceId: SourceId; file: File; info: SourceInfo; fromSeconds: number },
  ctx: JobContext,
): Promise<{ done: true; levelP95: number } | SourceFailed | typeof CANCELLED> {
  const core = await loadCore();
  const d = openInPlace(core, p.file);
  if ("failed" in d) {
    return d;
  }
  if ("rejected" in d) {
    // It opened before: it is not the same file any more.
    return { failed: "E_SOURCE_READ", detail: "Changed" };
  }
  let handle: FileSystemSyncAccessHandle;
  try {
    handle = await openPcm16(p.sourceId);
  } catch (error) {
    d.free();
    throw error;
  }
  const file: PcmFile = {
    getSize: () => handle.getSize(),
    truncate: (bytes) => {
      handle.truncate(bytes);
    },
    write: (data, at) => {
      if (handle.write(data, { at }) !== data.byteLength) {
        throw new WorkerFailure("E_STORAGE_IO", "ShortWrite");
      }
    },
    read: (into, at) => handle.read(into, { at }),
    flush: () => {
      handle.flush();
    },
  };
  try {
    const result = await writeWholePcm16(
      file,
      d,
      p.info,
      p.fromSeconds,
      (doneMs) => {
        ctx.progress({ stage: "import", done: doneMs, total: p.info.duration });
      },
      () => undefined,
      () => ctx.isCancelled(),
      { resampler: (from, to) => core.newStreamResampler(from as Hz, to as Hz) },
    );
    return result === CANCELLED ? CANCELLED : { done: true, levelP95: result.levelP95 };
  } catch (thrown) {
    const failed = asSourceFailed(thrown);
    if (failed !== undefined) {
      return failed;
    }
    if (thrown instanceof DOMException && thrown.name === "QuotaExceededError") {
      throw new WorkerFailure("E_STORAGE_QUOTA", thrown.name);
    }
    throw thrown;
  } finally {
    handle.close();
    d.free();
  }
}

/** A storage failure as the failure a handler throws; anything else as it was. */
function storageFailure(thrown: unknown): unknown {
  if (thrown instanceof OpfsError) {
    const detail = thrown.cause instanceof Error ? thrown.cause.name : thrown.name;
    return new WorkerFailure(thrown.kind === "quota" ? "E_STORAGE_QUOTA" : "E_STORAGE_IO", detail);
  }
  return thrown;
}

/**
 * V6.3 (§11.3, D-549): `span` of `file`, widened by `handle`, copied into the
 * short's part file `part` through the reader `routeFile` uses, in writes of
 * at most 8 MiB. The file is complete when this answers; after any failure
 * nothing of it stays. A source that cannot be read is a value.
 */
async function remuxRange(p: {
  file: Blob;
  span: SourceSpan;
  handle: DurMs;
  clipId: ClipId;
  part: number;
}): Promise<{ file: PartFile; bytes: Bytes } | SourceFailed> {
  const core = await loadCore();
  const path = paths.clipPart(p.clipId, p.part);
  let opfs: OpfsSink;
  try {
    opfs = await OpfsSink.open(path);
  } catch (thrown) {
    throw storageFailure(thrown);
  }
  // The module sees a failed write as `Write`; the storage error is kept here.
  let writeFailure: unknown;
  const sink: PartSink = {
    writeAt(offset, data) {
      try {
        opfs.writeAt(offset, data);
      } catch (thrown) {
        writeFailure = thrown;
        throw thrown;
      }
    },
  };
  try {
    const copy = core.remuxRange(fileRandomAccess(p.file), p.span, p.handle, sink);
    await opfs.close();
    return { file: { covers: copy.covers, starts_at: copy.starts_at, path }, bytes: copy.bytes };
  } catch (thrown) {
    await opfs.abort();
    const failed = asSourceFailed(thrown);
    if (failed !== undefined) {
      return failed;
    }
    throw storageFailure(writeFailure ?? thrown);
  }
}

/**
 * V6.6b (QT31): `remuxRange` for an AV1 or VP9 source: the span converted to H.264 (`convertPart`)
 * into the same part file, laid out as a copied one. A conversion that cannot be made fails `E_MUX`,
 * as a copy does; a cancel, read at each frame, stops it and nothing of it stays.
 */
async function convertRange(
  p: { file: Blob; span: SourceSpan; handle: DurMs; clipId: ClipId; part: number },
  ctx: JobContext,
): Promise<{ file: PartFile; bytes: Bytes } | SourceFailed | typeof CANCELLED> {
  const core = await loadCore();
  const path = paths.clipPart(p.clipId, p.part);
  let opfs: OpfsSink;
  try {
    opfs = await OpfsSink.open(path);
  } catch (thrown) {
    throw storageFailure(thrown);
  }
  let writeFailure: unknown;
  const sink: PartSink = {
    writeAt(offset, data) {
      try {
        opfs.writeAt(offset, data);
      } catch (thrown) {
        writeFailure = thrown;
        throw thrown;
      }
    },
  };
  const cancel = new AbortController();
  try {
    const copy = await convertPart(core, fileRandomAccess(p.file), { span: p.span, handle: p.handle, sink }, undefined, {
      signal: cancel.signal,
      onProgress: () => {
        if (ctx.isCancelled()) {
          cancel.abort();
        }
      },
    });
    await opfs.close();
    return { file: { covers: copy.covers, starts_at: copy.starts_at, path }, bytes: copy.bytes };
  } catch (thrown) {
    await opfs.abort();
    const failed = asSourceFailed(thrown);
    if (failed !== undefined) {
      return failed;
    }
    if (writeFailure === undefined && thrown instanceof ConvertError) {
      if (thrown.reason === "cancelled") {
        return CANCELLED;
      }
      throw new WorkerFailure("E_MUX", thrown.message);
    }
    throw storageFailure(writeFailure ?? thrown);
  }
}

/** V6.3 (D-539): the `SourceInfo` of `file`, read in place. */
async function sourceInfo(p: { file: Blob }): Promise<{ info: SourceInfo | null } | { rejected: RejectReason } | SourceFailed> {
  const core = await loadCore();
  try {
    return { info: core.sourceInfo(fileRandomAccess(p.file)) };
  } catch (thrown) {
    if (typeof thrown === "object" && thrown !== null && "rejected" in thrown) {
      return thrown as { rejected: RejectReason };
    }
    const failed = asSourceFailed(thrown);
    if (failed !== undefined) {
      return failed;
    }
    throw thrown;
  }
}

/** V6.3 (§11.1, P229b): a short's transcript on its own timeline. It keeps nothing. */
async function rebaseTranscript(p: { master: Transcript; assembly: Assembly }): Promise<Transcript> {
  return (await loadCore()).rebaseTranscript(p.master, p.assembly);
}

/**
 * Decoded either side of a read and cut off after resampling: the
 * resampler's filter starts and ends on silence, which would fade the read's
 * first and last samples (P233).
 */
const RESAMPLE_MARGIN_MS = 20;

/** One read of `partAudio`: the file opened in place, its region decoded, resampled to 48 kHz and cut. */
async function readPartAudio(
  core: CoreApi,
  info: SourceInfo,
  read: PartRead,
  ctx: JobContext,
): Promise<{ pcm48: Float32Array } | SourceFailed | typeof CANCELLED> {
  let file: File;
  try {
    file = await (await fileHandle(read.path, { create: false })).getFile();
  } catch (thrown) {
    throw storageFailure(thrown);
  }
  const d = openInPlace(core, file);
  if ("failed" in d) {
    return d;
  }
  if ("rejected" in d) {
    return { failed: "E_SOURCE_READ", detail: "PartFile" };
  }
  // The file's time 0 is the source's `startsAt` (TS §44.8).
  const fromMs = read.fromMs - read.startsAt;
  const toMs = read.toMs - read.startsAt;
  const lo = Math.max(0, fromMs - RESAMPLE_MARGIN_MS);
  const hi = toMs + RESAMPLE_MARGIN_MS;
  const chunks: DecodedChunk[] = [];
  try {
    const done = await decodeAudioRegion(
      d,
      info,
      lo,
      hi,
      (mono, atUs, rate) => {
        chunks.push({ mono, atUs, rate });
      },
      () => ctx.isCancelled(),
    );
    if (done === CANCELLED) {
      return CANCELLED;
    }
    const region = regionOf(chunks, lo, hi, info.audio_sample_rate);
    const at48 = region.rate === 48_000 ? region.mono : core.resample(region.mono, region.rate as Hz, 48_000 as Hz);
    const skip = (fromMs - lo) * 48;
    return { pcm48: fit(at48.slice(skip, skip + (toMs - fromMs) * 48), (toMs - fromMs) * 48) };
  } catch (thrown) {
    const failed = asSourceFailed(thrown);
    if (failed !== undefined) {
      return failed;
    }
    throw thrown;
  } finally {
    d.free();
  }
}

/**
 * V6.3 (§12.5, D-513, P233): the sound of each read, a range on the source's
 * clock of one of a short's part files, as mono 48 kHz: exactly
 * `(toMs − fromMs) × 48` samples each, in the order asked. The caller merges
 * the ranges of one file first (D-513). A file whose sound cannot be decoded
 * is a value, as on the long path.
 */
async function partAudio(
  p: { info: SourceInfo; reads: PartRead[] },
  ctx: JobContext,
): Promise<{ pcm48: Float32Array[] } | SourceFailed | typeof CANCELLED> {
  const core = await loadCore();
  const pcm48: Float32Array[] = [];
  for (const read of p.reads) {
    const one = await readPartAudio(core, p.info, read, ctx);
    if (one === CANCELLED || "failed" in one) {
      return one;
    }
    pcm48.push(one.pcm48);
  }
  return { pcm48 };
}

/**
 * V6.4 (D-571, P254): the whole source's loudness every 10 ms, from
 * `sources/<id>/pcm16.f32` read 10 s at a time (`silenceOfPcm16`); the file
 * is opened for reading, never made. Transferred out.
 */
async function sourceSilence(p: { sourceId: SourceId }): Promise<{ silence: Float32Array<ArrayBuffer> }> {
  const core = await loadCore();
  let handle: FileSystemSyncAccessHandle;
  try {
    handle = await (await fileHandle(paths.sourcePcm16(p.sourceId), { create: false })).createSyncAccessHandle();
  } catch (error) {
    throw new WorkerFailure("E_STORAGE_IO", error instanceof Error ? error.name : "Error");
  }
  try {
    const file = { getSize: () => handle.getSize(), read: (into: Float32Array, at: number) => handle.read(into, { at }) };
    return { silence: silenceOfPcm16(file, (pcm16) => core.silenceProfile16k(pcm16)) };
  } finally {
    handle.close();
  }
}

/** V6.6b (QT30): `importAndRoute` with an AV1 or VP9 file converted to H.264 in place of the copy. */
function importConvertAndRoute(
  p: { clipId: ClipId; file: File; flags: RouteFlags; accept?: AudioAccept },
  ctx: JobContext,
): ReturnType<typeof importAndRoute> {
  return importAndRoute({ ...p, convert: true }, ctx);
}

const handlers: Handlers<MediaWorkerApi> = {
  importAndProbe,
  extractAudio,
  routeFile,
  importAndRoute,
  importConvertAndRoute,
  routeConvertFile,
  routeLinkFile: (p) => routeLink(p, { open: openInPlace, route: routeOpened, asFailed: asSourceFailed }),
  convertRange,
  extractSourcePcm16,
  remuxRange,
  sourceInfo,
  rebaseTranscript,
  partAudio,
  sourceSilence,
};

serveWorker(handlers, { stage: "import", oneWay: [], duringPreview: [] });
