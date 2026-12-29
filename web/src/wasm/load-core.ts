// Loading offcut_core.wasm. This is the only file that fetches, compiles or
// instantiates it.
//
// scripts/build-wasm.sh writes the module and its JavaScript glue to
// ./pkg/core/ (not in git). Vite serves the .wasm file from the app's own
// origin under a content-hashed name, as `application/wasm`.

import {
  type Bytes,
  type ClipInfo,
  type Dbfs,
  type Hz,
  type Lufs,
  type OutSpan,
  type ProbeInfo,
  type Prosody,
  REJECT_REASONS,
  type RejectReason,
  type Sentence,
  type TimeMap,
  type Transcript,
  type VoiceMode,
  type Word,
} from "../gen/domain";
import type { Entry, RouteFlags, RouteReject, SourceInfo, VideoDetail } from "../gen/domain";
// V6.3 (§12.2, P229): the types of the short's entries.
import type { Assembly, DurMs, SourceMs, SourceSpan } from "../gen/domain";
import initCore, {
  assemble,
  assemble_voice,
  core_version,
  type DemuxerHandle,
  level_only,
  open_demuxer_reader,
  route_probe,
  type SourceDemuxerHandle,
  StreamResampler,
  measure_prosody,
  normalize_transcript,
  open_demuxer,
  probe_and_validate,
  resample,
  run_chain,
  Sha256Stream,
} from "./pkg/core/offcut_core";
// V6.3 (§12.2, P229): additive entries.
import { assemble_cuts, concat_parts, remux_range, silence_profile, source_info } from "./pkg/core/offcut_core";
// V6.4 (D-571, P254): a long source's `pcm16.f32` in 10 ms windows.
import { silence_profile_16k } from "./pkg/core/offcut_core";
import { rebase_transcript } from "./pkg/core/offcut_core";
// V6.4 (D-562, P244): the routing entry with the Opus answer.
import { route_probe_with } from "./pkg/core/offcut_core";
// V6.5 (P276): the vision pass.
import type { FaceSample, FrameKey } from "../gen/domain";
import { build_frame_path, cut_between, face_jump, same_shot } from "./pkg/core/offcut_core";
// V6.6b (QT2): the path with the clip's one speaker's window, for a build with `finished_look`.
import { build_frame_path_look } from "./pkg/core/offcut_core";
// V6.6b (QT6): the cut rule the sampler asks under the look.
import { cut_between_look } from "./pkg/core/offcut_core";
// V6.6b (QT29): the conversion of an AV1 or VP9 file to H.264, for a build with `finished_look`.
import { ConvertedVideo, convert_plan, convert_range, convertible_video } from "./pkg/core/offcut_core";
import type { VideoCodec } from "../gen/domain";
// V6.7 (P337, D-735): the mix.
import { mix_program, mix_version } from "./pkg/core/offcut_core";
// V6.7 (P346, D-746): the voice's loudness range.
import { loudness_range } from "./pkg/core/offcut_core";
// V6.7 (P350, D-763): the source's bed.
import { bed_of } from "./pkg/core/offcut_core";
// V6.7 (P354a, CP 1 Q9): a long source's bed, read once on its kept sound.
import { source_bed_verdict, source_bed_window, source_bed_windows } from "./pkg/core/offcut_core";
// V6.7 (P352, D-761): your own file's body loudness.
import { own_body_lufs } from "./pkg/core/offcut_core";
import type { Align } from "../gen/domain";
// V6.11 (P570, D-1172): a file of pictures only, and whether a recording is full range.
import { avcc_full_range, PictureWriter } from "./pkg/core/offcut_core";
import coreWasmUrl from "./pkg/core/offcut_core_bg.wasm?url";
import { forThisDevice } from "./phone-engine";

/** One compressed audio frame, with its place on the clip's timeline in microseconds. */
export type AudioSample = { data: Uint8Array; ptsUs: number; durationUs: number };

/** One word as the recognizer returned it (TS §16.2). The times are whole milliseconds. */
export type RawWord = { text: string; startMs: number; endMs: number; confidence: number };

/** What the voice chain returns (TS §18): the cleaned voice in its own buffer, or that it was cancelled. */
export type ChainResult = { out48: Float32Array<ArrayBuffer>; loudness: Lufs; peak: Dbfs } | { cancelled: true };

/** A file the demuxer has opened. `free()` gives its memory in the module back. */
export type CoreDemuxer = {
  probe(fileSize: Bytes): ProbeInfo;
  /** The raw `avcC` payload. */
  videoDescription(): Uint8Array | undefined;
  /** The `AudioSpecificConfig`. */
  audioDescription(): Uint8Array | undefined;
  audioSampleCount(): number;
  readAudioSample(index: number): AudioSample;
  free(): void;
  /** V6.1 (D-398): HDR and the HEVC string, for the clip page with `high_res`. */
  videoDetail(): VideoDetail;
  /** V6.1: the raw `hvcC` payload of an HEVC track. */
  hevcDescription(): Uint8Array | undefined;
};

/** V6.1 (D-399, D-400): what the demuxer reads a dropped `File` through, in place. */
export type ByteReader = { size(): number; readAt(offset: number, length: number): Uint8Array };

/** V6.1: a long source the demuxer opened in place. `free()` gives its memory back. */
export type CoreSourceDemuxer = {
  probe(fileSize: Bytes): ProbeInfo;
  videoDetail(): VideoDetail;
  hevcDescription(): Uint8Array | undefined;
  videoDescription(): Uint8Array | undefined;
  audioDescription(): Uint8Array | undefined;
  audioSampleCount(): number;
  /** When sample `index` is presented, in microseconds; `undefined` past the end. */
  audioSampleTimeUs(index: number): number | undefined;
  readAudioSample(index: number): AudioSample;
  /**
   * V6.5 (v6.5implementation §8): every video sample in decode order, three numbers each: when it
   * is shown and for how long, in microseconds, and 1 for a keyframe, else 0.
   */
  videoSampleTable(): Float64Array;
  /** V6.5: the bytes of video sample `index` (decode order), in a buffer of their own. */
  readVideoSample(index: number): Uint8Array;
  free(): void;
};

/** V6.1 (D-401): `resample_mono` in pieces. After `finish` the object is spent. */
export type CoreStreamResampler = {
  push(input: Float32Array): Float32Array;
  finish(totalInput: number): Float32Array;
  free(): void;
};

/** V6.1: which path a file takes, or why it is refused. */
export type Routed = { clip: ClipInfo } | { long: SourceInfo } | { rejected: RouteReject };

/**
 * V6.3 (D-546): one part's decoded audio for `concatParts`, mono 48 kHz:
 * `head` samples before the part, `body` inside it, `tail` after it, with
 * `head + body + tail === pcm48.length`.
 */
export type PartPcm = { pcm48: Float32Array; head: number; body: number; tail: number };

/** V6.3 (§11.3): what `remuxRange` writes a part file through; a throw is a failed write. */
export type PartSink = { writeAt(offset: Bytes, data: Uint8Array): void };

/** V6.3 (§11.3): what a part file holds: the source range it covers, the source time of its first frame, its size. */
export type PartCopy = { covers: SourceSpan; starts_at: SourceMs; bytes: Bytes };

/** V6.6b (QT29): an AV1 or VP9 track as a decoder is asked about it; `width` and `height` are the coded size. */
export type ConvertibleVideo = { kind: VideoCodec; codec: string; description: Uint8Array | null; width: number; height: number };
/** V6.6b (QT29): a source frame a conversion decodes, in decode order: its sample number and its times (µs). */
export type PlannedFrame = { sample: number; pts_us: number; duration_us: number; key: boolean };
/** V6.6b (QT29): the encoder's output for a plan, a frame at a time, in the plan's order. */
export type CoreConvertedVideo = { push(data: Uint8Array, key: boolean): void; frames(): number; free(): void };

/** V6.11 (P570): what a file of pictures says of itself. `avcc` is the encoder's `decoderConfig.description`. */
export type PictureSpec = { width: number; height: number; avcc: Uint8Array; matrix: "bt709" | "bt601"; fullRange: boolean };
/**
 * V6.11 (P570, D-1172): a file of pictures being written, through a `PartSink`, in decode order, each
 * with its own time and length (whole µs). It can be read only after `finish`; the first picture shown
 * is at 0. `free()` at any time.
 */
export type CorePictureWriter = {
  add(data: Uint8Array, ptsUs: number, dtsUs: number, durationUs: number, key: boolean): void;
  finish(): { frames: number; duration_us: number; bytes: Bytes };
  free(): void;
};

/**
 * What the module offers. A rejection is a value; a failure is thrown as the
 * plain object `{ code, detail }` the module made (TS §11.1, §11.3).
 */
/**
 * V6.7 (P337, D-735): the track for `mixProgram`, two planes at 48 kHz: a
 * library track with its measured timing (`library-v1.json`), or your own
 * file with its body loudness.
 */
export type MixMusic =
  | {
      kind: "library";
      left: Float32Array;
      right: Float32Array;
      timing: { bpm: number; firstDownbeatS: number; naturalEndS: number; bodyLufs: number };
    }
  | { kind: "own"; left: Float32Array; right: Float32Array; bodyLufs: number };

/** V6.7 (P337, D-740): one cue's sound for `mixProgram`, at its time on the program. */
export type MixSound = {
  left: Float32Array;
  right: Float32Array;
  atS: number;
  align: Align;
  relDb: number;
  bodyLufs: number;
  peakOffsetS: number;
};

export type CoreApi = {
  coreVersion(): string;
  openDemuxer(handle: FileSystemSyncAccessHandle): CoreDemuxer | { rejected: RejectReason };
  probeAndValidate(
    d: CoreDemuxer,
    fileSize: Bytes,
    decodeSupported: boolean,
  ): { ok: ClipInfo } | { rejected: RejectReason };
  resample(input: Float32Array, from: Hz, to: Hz): Float32Array;
  /** The transcript of these words: their sentences, and the numbers that were spoken. */
  normalizeTranscript(raw: readonly RawWord[], modelVersion: string): Transcript;
  newSha256(): { update(chunk: Uint8Array): void; finalizeHex(): string };
  /** The voice chain (TS §18). `onBlock` gets the samples done so far once per second of audio; `true` cancels. */
  runChain(pcm48: Float32Array, onBlock: (done: number) => boolean): ChainResult;
  /** Per-word prosody of the cleaned audio. Reads only. */
  measureProsody(out48: Float32Array, words: readonly Word[], sentences: readonly Sentence[]): Prosody;
  /**
   * The program's audio: `out48` played on `timeMap`, in a buffer of its own,
   * and its loudness (TS §40.6). V4 takes the identity map only; any other
   * is thrown as `E_DSP` `Unsupported`.
   */
  assemble(
    out48: Float32Array,
    timeMap: TimeMap,
    speech: readonly OutSpan[],
  ): { prog48: Float32Array<ArrayBuffer>; loudness: Lufs };
  /** V6.2 (D-487): `pcm48` brought to the loudness target under the ceiling, nothing else: `lvl48`. */
  levelOnly(pcm48: Float32Array): { lvl48: Float32Array<ArrayBuffer>; loudness: Lufs };
  /** V6.2 (D-487): `assemble` on the voice `voice` names: `voice48` is `out48` ("clean") or `lvl48` ("level"). */
  assembleVoice(
    voice48: Float32Array,
    voice: VoiceMode,
    timeMap: TimeMap,
    speech: readonly OutSpan[],
  ): { prog48: Float32Array<ArrayBuffer>; loudness: Lufs };
  /** V6.1: opens a dropped file through `reader`, copying nothing (D-399). */
  openDemuxerReader(reader: ByteReader): CoreSourceDemuxer | { rejected: RejectReason };
  /** V6.1: `route_probe` (TS §43.1) over a probe and a detail from either demuxer. */
  routeProbe(probe: ProbeInfo, detail: VideoDetail, decodeSupported: boolean, entry: Entry, flags: RouteFlags): Routed;
  /** V6.1: a resampler fed in pieces. Throws `E_SOURCE_AUDIO` for a rate of 0. */
  newStreamResampler(from: Hz, to: Hz): CoreStreamResampler;
  /** V6.3 (D-545): the loudness of `out48` every 10 ms in dBFS (`SilenceProfile.rms_db_10ms`), in a buffer of its own. */
  silenceProfile(out48: Float32Array): Float32Array<ArrayBuffer>;
  /** V6.4 (D-571, P254): `silenceProfile` of 16 kHz samples (160 a window); reads split at whole windows join up. */
  silenceProfile16k(pcm16: Float32Array): Float32Array<ArrayBuffer>;
  /**
   * V6.3 (D-546): a short's audio from its parts, `sum(body)` samples, faded
   * over `xfade` at each join. Parts whose counts do not add up are thrown
   * as `E_INTERNAL` `Parts`.
   */
  concatParts(parts: readonly PartPcm[], xfade: DurMs): Float32Array<ArrayBuffer>;
  /** V6.3 (founder B3-Q1): `assembleVoice` through `assemble_cuts`: a map with cuts is spliced; the identity is `assembleVoice`'s. */
  assembleCuts(
    voice48: Float32Array,
    voice: VoiceMode,
    timeMap: TimeMap,
    speech: readonly OutSpan[],
  ): { prog48: Float32Array<ArrayBuffer>; loudness: Lufs };
  /**
   * V6.3 (§11.3, D-549): `span` of the file behind `reader`, widened by
   * `handle`, copied into `sink` without re-encoding. Throws
   * `E_SOURCE_READ` `Read` when the source cannot be read, `E_MUX` named by
   * the reason when the copy cannot be made (`Codec`, `NoSyncSample`,
   * `Write`).
   */
  remuxRange(reader: ByteReader, span: SourceSpan, handle: DurMs, sink: PartSink): PartCopy;
  /** V6.3 (D-539): the `SourceInfo` of the file behind `reader`, read in place; `null` without a video and an audio track. */
  sourceInfo(reader: ByteReader): SourceInfo | null;
  /** V6.6b (QT29): the AV1 or VP9 track of the file behind `reader`; `null` for any other. */
  convertibleVideo(reader: ByteReader): ConvertibleVideo | null;
  /** V6.6b (QT29): the source frames a conversion of `span`, widened by `handle`, decodes (the frames `remuxRange` copies). */
  convertPlan(reader: ByteReader, span: SourceSpan, handle: DurMs): PlannedFrame[];
  /** V6.6b (QT29): an empty encoder output with the encoder's `avcC`. */
  newConvertedVideo(avcc: Uint8Array): CoreConvertedVideo;
  /** V6.6b (QT29): `span`, widened by `handle`, written as an H.264 part with `video` as its frames; throws as `remuxRange`. */
  convertRange(reader: ByteReader, span: SourceSpan, handle: DurMs, video: CoreConvertedVideo, sink: PartSink): PartCopy;
  /** V6.11 (P570): a new file of pictures only; throws `E_MUX` (`BadConfig`, `Write`), as its `add` and `finish` do. */
  newPictureWriter(sink: PartSink, spec: PictureSpec): CorePictureWriter;
  /** V6.11 (P570): whether an H.264 recording says it is full range, from its `avcC`; `undefined` when it does not say. */
  fullRange(avcc: Uint8Array): boolean | undefined;
  /**
   * V6.3 (§11.1, TS §44.4, P229b): a short's transcript on its own timeline,
   * from the source's `master`. Here, not in the render module: TS §7 keeps
   * `offcut-text` out of it.
   */
  rebaseTranscript(master: Transcript, assembly: Assembly): Transcript;
  /**
   * V6.5 (v6.5implementation §6, D-635): `build_frame_path`: a clip's face samples, the times
   * where two of its parts join, and its shape, to the keys of its `FramePath`; empty for no path.
   * `maps` (P288a): each sample's cell map, `VISION_LIMITS.CELL_MAP_BYTES` apiece, or empty.
   */
  buildFramePath(samples: readonly FaceSample[], joins: readonly number[], clip: ClipInfo, maps?: Uint8Array): FrameKey[];
  /**
   * V6.6b (QT2): `build_frame_path_look`: `buildFramePath`'s arguments and its path, with every shot that
   * shows the speaker in the clip's window framed by that one window (offcut-vision `look_path.rs`).
   * Called only on a build with `finished_look`.
   */
  buildFramePathLook(samples: readonly FaceSample[], joins: readonly number[], clip: ClipInfo, maps?: Uint8Array): FrameKey[];
  /** V6.5 (D-634): whether two samples' luma histograms are one shot's, by the core's own rule. */
  sameShot(a: readonly number[], b: readonly number[]): boolean;
  /** V6.5 (P280a): whether the one sure face of `before` is, in `after`, where a person could not have got to, by the core's own rule. */
  faceJump(before: FaceSample, after: FaceSample): boolean;
  /**
   * V6.5 (P281): whether a shot starts at `at`, the sample after `before`, by the core's own rule (the histogram changed,
   * the face jumped, or the picture changed all at once: far less still than `before` and than `after`, the sample after it).
   */
  cutBetween(before: FaceSample, at: FaceSample, after: FaceSample | undefined): boolean;
  /**
   * V6.6b (QT6): `cut_between_look`: `cutBetween`, or the look's own rule (offcut-vision `look_shots.rs`: a picture
   * that is all new, its histogram moved, the followed face not where it was). Called only on a build with `finished_look`.
   */
  cutBetweenLook(before: FaceSample, at: FaceSample, after: FaceSample | undefined): boolean;
  /**
   * V6.4 (D-562, DC-23): `route_probe_with`: `routeProbe` with the browser's
   * answer for an Opus track (D-567) and the build's acceptance of Opus
   * (`FEATURES.opus_audio`). With `accept.opus` false it is `routeProbe`.
   */
  routeProbeWith(
    probe: ProbeInfo,
    detail: VideoDetail,
    answers: { video: boolean; opus: boolean },
    entry: Entry,
    flags: RouteFlags,
    accept: { opus: boolean },
  ): Routed;
  /**
   * V6.7 (P337, D-735): the stereo mix of `voice48` with the track and the
   * sounds, as long as `voice48`; with neither, the voice in both channels.
   * Throws `E_DSP` (`Empty`, `NonFinite`) or `E_INTERNAL` (`Music`, `Sounds`).
   */
  mixProgram(
    voice48: Float32Array,
    music: MixMusic | undefined,
    sounds: readonly MixSound[],
  ): { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer>; loudness: Lufs };
  /** V6.7 (D-760): `MIX_VERSION`, part of the render-cache key. */
  mixVersion(): number;
  /** V6.7 (P346, D-746): the loudness range of `pcm48` in LU; `undefined` under 3 s. */
  loudnessRange(pcm48: Float32Array): number | undefined;
  /** V6.7 (P350, D-763): the source's bed, read on it and its cleaned voice; `spans` the words' [start, end] ms, flat. */
  bedOf(pcm48: Float32Array, clean48: Float32Array, spans: Uint32Array): string;
  /** V6.7 (P354a): the windows of a source of `windowCount` 90 s windows whose bed is read. */
  sourceBedWindows(windowCount: number): Uint32Array;
  /** V6.7 (P354a): one window (mono 16 kHz) of a long source read for its bed: `[gaps, bedGaps]`, empty when not read. */
  sourceBedWindow(pcm16: Float32Array, spans: Uint32Array): Uint32Array;
  /** V6.7 (P354a): a long source's gaps judged together: `"music"` or `"quiet"`. */
  sourceBedVerdict(gaps: number, bedGaps: number): string;
  /** V6.7 (P352, D-761): your own file's body loudness on its two kept channels, after the EQ; `undefined` when not measurable. */
  ownBodyLufs(left: Float32Array, right: Float32Array): number | undefined;
};

let compiled: Promise<WebAssembly.Module> | undefined;
let loaded: Promise<CoreApi> | undefined;

/** Fetches and compiles the module, once. A failed attempt is forgotten, so a later call tries again. */
function compile(): Promise<WebAssembly.Module> {
  compiled ??= WebAssembly.compileStreaming(forThisDevice(fetch(coreWasmUrl))).catch((error: unknown) => {
    compiled = undefined;
    throw error;
  });
  return compiled;
}

/**
 * Fetches and compiles the module without running it, so the first worker
 * that needs it does not wait for the download. Compiling is the step the
 * CSP must allow (`'wasm-unsafe-eval'`). Safe to call any number of times.
 */
export async function preloadCore(): Promise<void> {
  await compile();
}

// The module's own object behind each demuxer this file handed out.
const handles = new WeakMap<CoreDemuxer, DemuxerHandle>();

function isRejection(thrown: unknown): thrown is { rejected: RejectReason } {
  if (typeof thrown !== "object" || thrown === null || !("rejected" in thrown)) {
    return false;
  }
  const reasons: readonly unknown[] = REJECT_REASONS;
  return reasons.includes(thrown.rejected);
}

function wrapDemuxer(handle: DemuxerHandle): CoreDemuxer {
  const demuxer: CoreDemuxer = {
    probe: (fileSize) => handle.probe(fileSize) as ProbeInfo,
    videoDescription: () => handle.video_description(),
    audioDescription: () => handle.audio_description(),
    audioSampleCount: () => handle.audio_sample_count(),
    readAudioSample: (index) => handle.read_audio_sample(index) as AudioSample,
    free: () => {
      handles.delete(demuxer);
      handle.free();
    },
    videoDetail: () => handle.video_detail() as VideoDetail,
    hevcDescription: () => handle.hevc_description(),
  };
  handles.set(demuxer, handle);
  return demuxer;
}

function wrapSource(handle: SourceDemuxerHandle): CoreSourceDemuxer {
  return {
    probe: (fileSize) => handle.probe(fileSize) as ProbeInfo,
    videoDetail: () => handle.video_detail() as VideoDetail,
    hevcDescription: () => handle.hevc_description(),
    videoDescription: () => handle.video_description(),
    audioDescription: () => handle.audio_description(),
    audioSampleCount: () => handle.audio_sample_count(),
    audioSampleTimeUs: (index) => handle.audio_sample_time_us(index),
    readAudioSample: (index) => handle.read_audio_sample(index) as AudioSample,
    videoSampleTable: () => handle.video_sample_table(),
    readVideoSample: (index) => handle.read_video_sample(index),
    free: () => {
      handle.free();
    },
  };
}

function wrapResampler(resampler: StreamResampler): CoreStreamResampler {
  let spent = false;
  return {
    push: (input) => resampler.push(input),
    finish: (totalInput) => {
      // The module frees the resampler when it hands the tail over.
      spent = true;
      return resampler.finish(totalInput);
    },
    free: () => {
      if (!spent) {
        spent = true;
        resampler.free();
      }
    },
  };
}

const api: CoreApi = {
  coreVersion: core_version,
  openDemuxer(handle) {
    try {
      return wrapDemuxer(open_demuxer(handle));
    } catch (thrown) {
      // A file that is not an MP4 or MOV, or a broken one: a value. Anything
      // else is a failure and goes on to the caller as it was thrown.
      if (isRejection(thrown)) {
        return thrown;
      }
      throw thrown;
    }
  },
  probeAndValidate(d, fileSize, decodeSupported) {
    const handle = handles.get(d);
    if (handle === undefined) {
      throw new Error("probeAndValidate: this demuxer was freed, or was not opened by openDemuxer");
    }
    return probe_and_validate(handle, fileSize, decodeSupported) as { ok: ClipInfo } | { rejected: RejectReason };
  },
  resample: (input, from, to) => resample(input, from, to),
  normalizeTranscript: (raw, modelVersion) => normalize_transcript(raw, modelVersion) as Transcript,
  newSha256() {
    const stream = new Sha256Stream();
    return {
      update: (chunk) => {
        stream.update(chunk);
      },
      // The module frees the stream when it hands the digest over.
      finalizeHex: () => stream.finalize_hex(),
    };
  },
  runChain: (pcm48, onBlock) => run_chain(pcm48, onBlock) as ChainResult,
  measureProsody: (out48, words, sentences) => measure_prosody(out48, words, sentences) as Prosody,
  assemble: (out48, timeMap, speech) =>
    assemble(out48, timeMap, [...speech]) as { prog48: Float32Array<ArrayBuffer>; loudness: Lufs },
  levelOnly: (pcm48) => level_only(pcm48) as { lvl48: Float32Array<ArrayBuffer>; loudness: Lufs },
  assembleVoice: (voice48, voice, timeMap, speech) =>
    assemble_voice(voice48, voice, timeMap, [...speech]) as { prog48: Float32Array<ArrayBuffer>; loudness: Lufs },
  openDemuxerReader(reader) {
    try {
      return wrapSource(open_demuxer_reader(reader));
    } catch (thrown) {
      if (isRejection(thrown)) {
        return thrown;
      }
      throw thrown;
    }
  },
  routeProbe: (probe, detail, decodeSupported, entry, flags) =>
    route_probe(probe, detail, decodeSupported, entry, flags) as Routed,
  newStreamResampler: (from, to) => wrapResampler(new StreamResampler(from, to)),
  silenceProfile: (out48) => silence_profile(out48) as Float32Array<ArrayBuffer>,
  silenceProfile16k: (pcm16) => silence_profile_16k(pcm16) as Float32Array<ArrayBuffer>,
  concatParts: (parts, xfade) => concat_parts([...parts], xfade) as Float32Array<ArrayBuffer>,
  assembleCuts: (voice48, voice, timeMap, speech) =>
    assemble_cuts(voice48, voice, timeMap, [...speech]) as { prog48: Float32Array<ArrayBuffer>; loudness: Lufs },
  remuxRange: (reader, span, handle, sink) => remux_range(reader, span, handle, sink) as PartCopy,
  sourceInfo: (reader) => source_info(reader) as SourceInfo | null,
  convertibleVideo: (reader) => {
    const found = convertible_video(reader) as (Omit<ConvertibleVideo, "description"> & { description: number[] | null }) | null;
    return found === null ? null : { ...found, description: found.description === null ? null : Uint8Array.from(found.description) };
  },
  convertPlan: (reader, span, handle) => convert_plan(reader, span, handle) as PlannedFrame[],
  newConvertedVideo: (avcc) => new ConvertedVideo(avcc),
  convertRange: (reader, span, handle, video, sink) => convert_range(reader, span, handle, video as ConvertedVideo, sink) as PartCopy,
  newPictureWriter: (sink, spec) =>
    new PictureWriter(sink, spec.width, spec.height, spec.avcc, spec.matrix === "bt601", spec.fullRange),
  fullRange: (avcc) => avcc_full_range(avcc),
  rebaseTranscript: (master, assembly) => rebase_transcript(master, assembly) as Transcript,
  buildFramePath: (samples, joins, clip, maps) => build_frame_path(samples, joins, clip, maps ?? new Uint8Array(0)) as FrameKey[],
  buildFramePathLook: (samples, joins, clip, maps) => build_frame_path_look(samples, joins, clip, maps ?? new Uint8Array(0)) as FrameKey[],
  sameShot: (a, b) => same_shot(Uint8Array.from(a), Uint8Array.from(b)),
  faceJump: (before, after) => face_jump(before, after),
  cutBetween: (before, at, after) => cut_between(before, at, after ?? null),
  cutBetweenLook: (before, at, after) => cut_between_look(before, at, after ?? null),
  routeProbeWith: (probe, detail, answers, entry, flags, accept) =>
    route_probe_with(probe, detail, answers.video, answers.opus, entry, flags, accept.opus) as Routed,
  mixProgram: (voice48, music, sounds) =>
    mix_program(voice48, music, [...sounds]) as { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer>; loudness: Lufs },
  mixVersion: () => mix_version(),
  loudnessRange: (pcm48) => loudness_range(pcm48),
  bedOf: (pcm48, clean48, spans) => bed_of(pcm48, clean48, spans),
  sourceBedWindows: (windowCount) => source_bed_windows(windowCount),
  sourceBedWindow: (pcm16, spans) => source_bed_window(pcm16, spans),
  sourceBedVerdict: (gaps, bedGaps) => source_bed_verdict(gaps, bedGaps),
  ownBodyLufs: (left, right) => own_body_lufs(left, right),
};

/**
 * Instantiates the compiled module, compiling it first if needed. For the
 * workers, and for the model manager, which hashes a downloaded file on the
 * main thread in short slices (v2implementation D-36). That is the one use
 * on the main thread: no media work runs there (INV-17).
 */
export function loadCore(): Promise<CoreApi> {
  loaded ??= compile()
    .then((module) => initCore({ module_or_path: module }))
    .then((): CoreApi => api)
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}
