// The message types of all four workers (TS §14.1, §14.2). Types only: this
// file has no function and no constant. It imports from gen/ and nothing else.

import type { CloudWord } from "../gen/api";
import type {
  ChangeSummary,
  ClipId,
  ClipInfo,
  DetectedEvent,
  Dropped,
  DurMs,
  EditPlan,
  EditState,
  ErrorCode,
  EventId,
  EventKind,
  ExportId,
  ExportProfile,
  FailureStage,
  JobId,
  Lufs,
  OutMs,
  OutSpan,
  PipelineStage,
  Prosody,
  RejectReason,
  Sentence,
  SentenceIdx,
  TimeMap,
  Transcript,
  Word,
  WordIdx,
} from "../gen/domain";
import type { Entry, RouteFlags, RouteReject, SourceErrorCode, SourceInfo } from "../gen/domain";
// V6.2 (D-487): the voice a program is assembled on.
import type { VoiceMode } from "../gen/domain";
// V6.3 (§12.2, P229): the short's types.
import type { Bytes, PartFile, SourceSpan } from "../gen/domain";
import type { Assembly, Cut, CutKey, Part, Span } from "../gen/domain";
// V6.3 (P233): `partAudio`'s reads.
import type { SourceMs } from "../gen/domain";
// V6.4 (D-602, P254): the Director's types.
import type { DroppedShort, ShortSpec, ShortsPlan, ShortsRequest } from "../gen/domain";
// V6.9 (P433, plan §6.3): the control's doors; their types are in `protocol-control.ts`.
import type { AskedCheck, AskedRequest, AskedRequestInput, AskedValidateInput, PickCheck, PickInput } from "./protocol-control";
// V6.5 (v6.5implementation §6): a face the vision worker found.
import type { FaceBox, FrameKey } from "../gen/domain";
// V6.6b (P308, D-678): the styles a thumbnails call names.
import type { StyleId } from "../gen/domain";
// V6.6b (QT30): the codec an unconvertible file is named by.
import type { VideoCodec } from "../gen/domain";
import type { Baked, Owed } from "./render/baked";
import type { DrawnBehind, TitleState } from "./render/with-matte";

export type { FailureStage } from "../gen/domain";
export type { Asked, AskedCheck, AskedRequest, AskedRequestInput, AskedValidateInput, LeftOut } from "./protocol-control";
export type { PickCheck, PickInput, PickRefused } from "./protocol-control";

// --- Envelope (TS §14.1) -----------------------------------------------------

// V6.5 (DC-25): `vision`, the fifth worker, made only on a build with the `vision` flag on.
export type WorkerKind = "media" | "asr" | "audio" | "render" | "vision";

export type Req<M extends string, P> = { type: "req"; jobId: JobId; method: M; params: P };

export type Res<R> =
  | { type: "res"; jobId: JobId; ok: true; result: R }
  | { type: "res"; jobId: JobId; ok: false; failure: AppFailure }
  | { type: "res"; jobId: JobId; cancelled: true };

export type Progress = {
  type: "progress";
  jobId: JobId;
  stage: PipelineStage | "import" | "model";
  done: number;
  total: number;
  feed?: FeedLine;
  /** V6.6b (QT30): an `import` progress that counts frames converted to H.264, not bytes copied. */
  convert?: true;
};

export type Cancel = { type: "cancel"; jobId: JobId };

/** A line of the processing feed (J6). It is rendered through messages.ts. */
export type FeedLine =
  | { kind: "transcribing" }
  | { kind: "cleaning_voice" }
  // `display` stays on the device.
  | { kind: "event_found"; eventKind: EventKind; display: string; displayTo?: string };

/** `detail` is shown only in development builds and is never sent anywhere. */
export type AppFailure = {
  code: ErrorCode;
  stage: FailureStage;
  retryable: boolean;
  detail?: string;
};

// --- Methods (TS §14.2) ------------------------------------------------------

export interface MediaWorkerApi {
  importAndProbe(p: { clipId: ClipId; file: File }): Promise<{ ok: ClipInfo } | { rejected: RejectReason }>;
  /** Both arrays are transferred. */
  extractAudio(p: { clipId: ClipId }): Promise<{ pcm48: Float32Array; pcm16: Float32Array }>;
  /** V6.1 (§6.4): which path a dropped file takes, read in place; nothing is copied. */
  routeFile(p: { file: File; entry: Entry; flags: RouteFlags; accept?: AudioAccept }): Promise<Routed | SourceFailed>;
  /**
   * V6.6b (QT31, known issue 4): `routeFile` for a build with `finished_look`: an AV1 or VP9 MP4
   * or MOV this browser can convert is routed as the H.264 it becomes. A long one's `SourceInfo`
   * keeps the file's own `video_codec` (its shorts' parts are converted, `convertRange`) and has
   * the H.264 `video_codec_string` they hold. Any other file is `routeFile`'s.
   */
  routeConvertFile(p: { file: File; entry: Entry; flags: RouteFlags; accept?: AudioAccept }): Promise<Routed | SourceFailed>;
  /** Link release (docs/link D-810): `routeFile` from the long page for a pasted link's file, up to 90 minutes. */
  routeLinkFile(p: { file: File; flags: RouteFlags; accept?: AudioAccept }): Promise<Routed | SourceFailed>;
  /** V6.1 (D-427): `importAndProbe` for the clip page with `high_res` on: copy, then `route_probe`. */
  importAndRoute(p: {
    clipId: ClipId;
    file: File;
    flags: RouteFlags;
    accept?: AudioAccept;
  }): Promise<{ ok: ClipInfo } | { rejected: RouteReject }>;
  /**
   * V6.6b (QT30, known issue 4): `importAndRoute` for a build with `finished_look`: an AV1 or VP9
   * file of at most 90 s that this browser can decode is converted to H.264 in place of the copy
   * (progress `{ stage: "import", convert: true, done, total }` in frames); one it cannot convert
   * is refused for its codec, `unconvertible` naming it. Any other file is `importAndRoute`'s.
   */
  importConvertAndRoute(p: {
    clipId: ClipId;
    file: File;
    flags: RouteFlags;
    accept?: AudioAccept;
  }): Promise<{ ok: ClipInfo } | { rejected: RouteReject; unconvertible?: VideoCodec }>;
  /**
   * V6.1 (§7.2): the source's sound as `sources/<id>/pcm16.f32`, from `fromSeconds` on. Progress is
   * `{ stage: "import", done, total }` in milliseconds of sound; `done` is flushed to disk.
   */
  extractSourcePcm16(p: {
    sourceId: SourceId;
    file: File;
    info: SourceInfo;
    fromSeconds: number;
  }): Promise<{ done: true; levelP95: number } | SourceFailed>;
  /**
   * V6.3 (§11.3, D-549, DECLARED CHANGE, additive): `span` of `file`, widened
   * by `handle`, copied without re-encoding into the short's part file
   * `part` (`paths.clipPart`), read in place through the same reader as
   * `routeFile`. A source that cannot be read is a value; a copy that cannot
   * be made fails `E_MUX`, a full disk `E_STORAGE_QUOTA`, and nothing of it
   * stays.
   */
  remuxRange(p: {
    file: Blob;
    span: SourceSpan;
    handle: DurMs;
    clipId: ClipId;
    part: number;
  }): Promise<{ file: PartFile; bytes: Bytes } | SourceFailed>;
  /**
   * V6.6b (QT31): `remuxRange` for a source routed by `routeConvertFile` as AV1 or VP9: the span
   * converted to H.264 into the same part file, laid out as a copied one. A conversion that cannot
   * be made fails `E_MUX`, a full disk `E_STORAGE_QUOTA`, and nothing of it stays.
   */
  convertRange(p: {
    file: Blob;
    span: SourceSpan;
    handle: DurMs;
    clipId: ClipId;
    part: number;
  }): Promise<{ file: PartFile; bytes: Bytes } | SourceFailed>;
  /** V6.3 (D-539): the `SourceInfo` of `file`, read in place; `null` without a video and an audio track. */
  sourceInfo(p: { file: Blob }): Promise<{ info: SourceInfo | null } | { rejected: RejectReason } | SourceFailed>;
  /**
   * V6.3 (§11.1, TS §44.4, P229b): a short's transcript on its own timeline.
   * Here, not on the render worker: TS §7 keeps `offcut-text` out of the
   * render module. Stateless.
   */
  rebaseTranscript(p: { master: Transcript; assembly: Assembly }): Promise<Transcript>;
  /**
   * V6.3 (§12.5, D-513, P233, DECLARED CHANGE, additive): each of `reads`,
   * a range of a short's part file on the source's clock, decoded and
   * resampled to mono 48 kHz, exactly `(toMs − fromMs) × 48` samples, in the
   * order asked; transferred out. A file whose sound cannot be decoded is a value.
   */
  partAudio(p: { info: SourceInfo; reads: PartRead[] }): Promise<{ pcm48: Float32Array[] } | SourceFailed>;
  /**
   * V6.4 (D-571, P254, DECLARED CHANGE, additive): the whole source's loudness
   * every 10 ms (`SilenceProfile.rms_db_10ms`), measured from
   * `sources/<id>/pcm16.f32` read in 10 s windows, never whole (about 1 MB
   * out for 45 minutes); transferred out. A missing or short file fails
   * `E_STORAGE_IO`.
   */
  sourceSilence(p: { sourceId: SourceId }): Promise<{ silence: Float32Array }>;
}

/**
 * V6.3 (P233): one range `partAudio` decodes: `[fromMs, toMs)` on the
 * source's clock (whole milliseconds), from the part file at `path`, whose
 * time 0 is the source's `startsAt`.
 */
export type PartRead = { path: string; startsAt: SourceMs; fromMs: number; toMs: number };

/** V6.1: a long source's id (a UUID); `persistence/schema.ts` declares the same brand. */
export type SourceId = string & { readonly __unit: "SourceId" };

/** V6.1: which path a file takes, or why it is refused. */
export type Routed = { clip: ClipInfo } | { long: SourceInfo } | { rejected: RouteReject };

/**
 * V6.1: a source file that cannot be read (`E_SOURCE_READ`) or whose sound cannot be decoded
 * (`E_SOURCE_AUDIO`), returned as a value: `rpc.ts` carries only V5's `ErrorCode`s as failures.
 */
export type SourceFailed = { failed: SourceErrorCode; detail: string };

/**
 * V6.5 (v6.5implementation D-626): the face model's entry of `config/models/face.json`, which the
 * page hands to the vision worker (a worker reads no configuration). `path` is the file's path in
 * the build, on the page's own origin.
 */
export type FaceModel = { modelId: string; path: string; bytes: number; sha256: string };

/**
 * V6.5 (v6.5implementation D-630, §8): one stretch of a clip's picture for the vision pass, as a
 * `PartRead` names one of its sound: `[fromMs, toMs)` on the source's clock, in the file at `path`,
 * whose time 0 is the source's `startsAt`. `at` is the clip's own recording time of `fromMs`.
 * A clip's one file is `{ path, startsAt: 0, fromMs: 0, toMs: its duration, at: 0 }`.
 */
export type FrameRead = { path: string; startsAt: number; fromMs: number; toMs: number; at: number };

/** V6.5 (v6.5implementation §6): what a pass gives: the path's keys, how it ended, its time and its samples. */
// V6.5 (P278, D-644): and `found`, the recording times (ms, ascending) of the samples in which a face was found.
export type FramedClip = { keys: FrameKey[]; outcome: "ok" | "partial" | "none"; ms: number; samples: number; found: number[] };

import type { FaceSample } from "../gen/domain";
// V6.8 (P391): what a stored file is, for the development hook.
import type { AssetRef } from "../gen/domain";
// V6.8 (P393): where a B-roll stands.
import type { BrollAt, BrollFit, PlacedBy } from "../gen/domain";

/** V6.5 (P280a; P281's tables, TE-39): a pass's answer with the samples its path was built from. Numbers only; development builds. */
export type DumpedClip = FramedClip & { dump: FaceSample[] };

/** V6.5 (v6.5implementation §6, D-628, DC-25): the vision worker. */
export interface VisionWorkerApi {
  /**
   * The model fetched and checked against `model` (INV-20), and the detector's session made.
   * `ready: false` when the model is not the manifest's or the session cannot be made: never a
   * failure. `fetched`: the model or the runtime's file came over the network, not from the cache.
   */
  warm(p: { model: FaceModel }): Promise<{ ready: boolean; fetched: boolean }>;
  /** Development builds only (the specs' way in): the faces of one picture, which the worker closes. */
  detect(p: { picture: ImageBitmap }): Promise<{ faces: FaceBox[] }>;
  /**
   * V6.5 (D-630): the pass over one clip: its files' keyframes, then what refinement fits in
   * `budgetMs`, to the keys of its `FramePath`. `joins` are the clip's recording times where two
   * parts meet. Files are opened with `getFile()` only. The outcome `none` (no keys) for a source
   * the pass does not take, a detector that is not warm, or any failure: never a failed job.
   */
  frameClip(p: { files: FrameRead[]; clipInfo: ClipInfo; joins: number[]; budgetMs: number }): Promise<FramedClip>;
  /**
   * V6.6b (QT2): `frameClip` as a build with `finished_look` asks it: the same pass over the same
   * files, its path built with the clip's one speaker's window (`build_frame_path_look`). A build
   * without the look never calls it.
   */
  frameClipLook(p: { files: FrameRead[]; clipInfo: ClipInfo; joins: number[]; budgetMs: number }): Promise<FramedClip>;
  /** Development builds only (P280a; P281's tables): `frameClip`, with the samples the path was built from. */
  dumpClip(p: { files: FrameRead[]; clipInfo: ClipInfo; joins: number[]; budgetMs: number }): Promise<DumpedClip>;
}

export interface AsrWorkerApi {
  load(p: { modelId: string; backend: "webgpu" | "wasm" }): Promise<{ backend: "webgpu" | "wasm" }>;
  transcribe(p: { pcm16: Float32Array }): Promise<{ ok: Transcript } | { rejected: "NoSpeech" }>;
  unload(): Promise<void>;
  /** Cloud transcription (cloudimplementation §8.3): `pcm16` as an Ogg Opus file. No model is involved. */
  encodeForCloud(p: { pcm16: Float32Array }): Promise<{ ogg: Uint8Array; durationMs: number } | { unsupported: true }>;
  /** The provider's words as a transcript, as `transcribe` builds one, after the silence guard (D-382). */
  fromCloud(p: { words: CloudWord[]; pcm16: Float32Array; modelVersion: string }): Promise<{ ok: Transcript } | { rejected: "NoSpeech" }>;
  /**
   * V6.1 (D-406): one window's words through the silence guard, judged against the source's level
   * (D-407), as words relative to the window: not merged, not post-processed.
   */
  cloudWindowWords(p: { words: CloudWord[]; pcm16: Float32Array; refLevel: number }): Promise<{ words: WindowWord[]; lengthMs: number }>;
  /** V6.1 (D-408): the windows merged (`mergeWindows`), placed (`postProcess`) and normalized. */
  buildMasterTranscript(p: {
    windows: { offsetMs: number; lengthMs: number; words: WindowWord[] }[];
    durationMs: number;
    modelVersion: string;
  }): Promise<{ ok: Transcript } | { rejected: "NoSpeech" }>;
}

/** V6.1: a word as the recognizer gave it, times in whole ms from its window's start (`RawWord`). */
export type WindowWord = { text: string; startMs: number; endMs: number; confidence: number };

// The audio worker has no method that detects silence or plans a cut. Only
// `assemble` applies a time map, and in V4 the only map is the identity.
// V6.3 (§12.2, DECLARED CHANGE, additive): `silenceProfile` measures the
// voice for the render worker's `buildTimeMap`, which plans the cuts;
// `assembleCuts` applies a map with cuts; `concatParts` joins a short's parts.
export interface AudioWorkerApi {
  /**
   * `out48` is kept in the worker; `out48.length === pcm48.length`. V6.2
   * (D-487): with `level`, the levelled voice of the same `pcm48` is kept
   * too, for `takeLevel`; the page sets it with `motion` on.
   * V6.7 (D-763, P350): with `keepSource`, `pcm48` itself is kept until
   * `measureProsody`, which reads its bed (`takeBed`); the page sets it with `music` on.
   */
  runChain(p: { pcm48: Float32Array; level?: boolean; keepSource?: boolean }): Promise<{ loudness: Lufs }>;
  /** `out48` is transferred out, unmodified. */
  measureProsody(p: { words: Word[]; sentences: Sentence[] }): Promise<{ out48: Float32Array; prosody: Prosody }>;
  /** `out48` is transferred in and `prog48` out; the worker keeps nothing (D-127). */
  assemble(p: { out48: Float32Array; timeMap: TimeMap; speech: OutSpan[] }): Promise<{ prog48: Float32Array; loudness: Lufs }>;
  /** Fire-and-forget: drops any audio the worker holds (D-128). */
  release(): void;
  /**
   * V6.2 (D-487): `lvl48`, made by `runChain` from the same `pcm48` when the
   * build has `motion` on, transferred out; `null` when none was made. The
   * worker keeps nothing after.
   */
  takeLevel(): Promise<{ lvl48: Float32Array | null }>;
  /**
   * V6.4 (D-585, P254, DECLARED CHANGE, additive): a prepared short's stored
   * voice, held as `runChain`'s output: `measureProsody` then gives `out48`
   * back and `takeLevel` gives `lvl48` (or `null` without one), as after a
   * chain. Both are transferred in; no chain runs.
   */
  adoptVoice(p: { out48: Float32Array; lvl48?: Float32Array }): Promise<void>;
  /** V6.2 (D-487): `assemble` on the voice `voice` names; `voice48` is transferred in and `prog48` out. */
  assembleVoice(p: {
    voice48: Float32Array;
    voice: VoiceMode;
    timeMap: TimeMap;
    speech: OutSpan[];
  }): Promise<{ prog48: Float32Array; loudness: Lufs }>;
  /**
   * V6.3 (D-545): the loudness of `out48` every 10 ms in dBFS
   * (`SilenceProfile.rms_db_10ms`). `out48` is copied in and not kept; the
   * profile is transferred out.
   */
  silenceProfile(p: { out48: Float32Array }): Promise<{ silence: Float32Array }>;
  /**
   * V6.3 (D-546): a short's audio from its parts' decoded regions, the
   * bodies end to end, faded over `xfade` at each join; `pcm48` is
   * transferred out and the worker keeps nothing.
   */
  concatParts(p: { parts: PartPcm[]; xfade: DurMs }): Promise<{ pcm48: Float32Array }>;
  /**
   * V6.3 (founder B3-Q1, D-510): `assembleVoice` on a map with cuts (each
   * join faded over `CUT_XFADE`); on the identity map it answers as
   * `assembleVoice`. `voice48` is transferred in and `prog48` out.
   */
  assembleCuts(p: {
    voice48: Float32Array;
    voice: VoiceMode;
    timeMap: TimeMap;
    speech: OutSpan[];
  }): Promise<{ prog48: Float32Array; loudness: Lufs }>;
}

/**
 * V6.3 (D-546): one part's decoded audio, mono 48 kHz: `head` samples before
 * the part, `body` inside it, `tail` after it; `head + body + tail ===
 * pcm48.length`.
 */
export type PartPcm = { pcm48: Float32Array; head: number; body: number; tail: number };

export interface RenderWorkerApi {
  /**
   * V6.3 (§12.2, DECLARED CHANGE, additive): with `short`, the session reads
   * the short's part files and keeps its `Assembly`, checked once into a
   * `SourceMedia` (files that do not hold every part fail `E_INTERNAL`
   * `PartFiles`); without it, the clip's own file, as before.
   */
  // V6.11 (D-1174): with `baked`, its media in place of the recording's; `owed`: why the own room is drawn instead.
  openSession(p: { clipId: ClipId; clipInfo: ClipInfo; short?: ShortMedia; baked?: Baked; owed?: Owed }): Promise<void>;
  /** With `wordEdits`, the events of the transcript as edited (a replace-all, D-175). */
  detect(p: { transcript: Transcript; prosody: Prosody; wordEdits?: Record<number, string> }): Promise<DetectedEvent[]>;
  redetectSentence(p: { sentence: SentenceIdx; wordEdits: Record<number, string> }): Promise<DetectedEvent[]>;
  /** The plan of the detector's events (D-124). Stateless. */
  rulesPlan(p: { transcript: Transcript; events: DetectedEvent[] }): Promise<EditPlan>;
  /**
   * V6.2 (v6.2implementation D-467, §8.1): what the validation keeps of a
   * model's plan against the transcript as edited, before the page chooses
   * it. Stateless: the session and its scene are not touched.
   */
  validatePlan(p: { transcript: Transcript; plan: EditPlan; wordEdits: Record<number, string> }): Promise<PlanCheck>;
  /** The plan is validated against the transcript as edited before the scene is built (TS §40.4). */
  setScene(p: {
    transcript: Transcript;
    plan: EditPlan;
    edit: EditState;
    timeMap: TimeMap;
    profile: "preview" | { entitlementToken: string };
    /** V6.3 (P223, DC-5): what `buildTimeMap` applied for `timeMap`; absent, none. */
    appliedCuts?: AppliedCut[];
    /**
     * V6.5 (P277, D-633, DC-9): the keys of the clip's stored path, on the
     * recording's clock; the crop of the preview's scene and of the export's
     * follows them. Absent, empty, or keys the core refuses: the clip is
     * framed as before V6.5.
     */
    frame?: FrameKey[];
  }): Promise<SceneReport>;
  /** The canvas is transferred. */
  attachPreview(p: { canvas: OffscreenCanvas }): Promise<void>;
  previewPlay(p: { clock: ClockSync }): Promise<PreviewStats>;
  /** Fire-and-forget. */
  previewClock(p: { clock: ClockSync }): void;
  previewPause(): Promise<void>;
  previewSeek(p: { at: OutMs }): Promise<void>;
  /**
   * What the point `(x, y)`, fractions of the canvas, is on at `at` (D-174).
   * While the preview plays, `{ kind: "video" }` at once: direct manipulation
   * is for a paused preview (D-183).
   */
  hitTest(p: { at: OutMs; x: number; y: number }): Promise<Hit>;
  /** V6.11 (P600c, §6.8): asked after a scene: whether its title stands behind the person, or why not; "not_asked" without a short. `devRefuse`: a development build only. */
  titleState(p: { devRefuse?: boolean }): Promise<TitleState>;
  /** V6.11 (P600b): one still of `atMs`, 360 x 640, with the title behind the person of `behind`, or why it cannot stand there. Paused; the preview is as it was after it. */
  titleStill(p: { atMs: number; behind: DrawnBehind }): Promise<ImageBitmap | Exclude<TitleState, "behind">>;
  /**
   * Three frames of `at` in Clean, Bold and Mono with the current edits, at
   * `width` x `height`; transferred (D-186). While paused only; the preview
   * is as it was when it answers.
   */
  styleThumbnails(p: { at: OutMs; width: number; height: number }): Promise<ImageBitmap[]>;
  /**
   * V6.6b (P308, D-678, additive): `styleThumbnails` for the styles the page
   * names, one frame each in their order. Only a build with `finished_look`
   * calls it, with the four styles of before and the six presets; without
   * the flag the page calls `styleThumbnails`, as before.
   */
  lookThumbnails(p: { at: OutMs; width: number; height: number; styles: readonly StyleId[] }): Promise<ImageBitmap[]>;
  /**
   * V6.4 (D-586, P261, additive): the short's poster, the program frame at
   * `atMs` with its captions and hook title, `width` wide in the preview's
   * shape, as a JPEG at quality 0.8. Drawn on a canvas of its own; the
   * session is not restored (the queue closes it next).
   */
  drawPoster(p: { atMs: number; width: number }): Promise<Blob>;
  /** The caption shown at `at` as drawn; asked by development and test builds only (D-155). */
  captionMirror(p: { at: OutMs }): Promise<CaptionMirror | null>;
  /** V6.2 (P209, DC-16): the main video's `src` at `at` and the clip's crop; asked by development and test builds only. */
  videoMirror(p: { atMs: number }): Promise<VideoMirror | null>;
  /** The profile a token gives now, verified here (INV-9, v5implementation D-220). Keeps nothing. */
  exportProfile(p: { entitlementToken: string }): Promise<ExportProfile>;
  exportClip(p: {
    exportId: ExportId;
    entitlementToken: string;
    /** The program's audio; transferred (TS §40.9 S-8). */
    prog48: Float32Array;
  }): Promise<{ opfsPath: string; summary: ChangeSummary; stageTimings: StageTiming[] }>;
  /**
   * V6.6b (QT21, known issue 3): `exportProfile` for "Faster: 720p": a
   * Creator's profile at 720 x 1280, verified here as there; any other
   * profile as `exportProfile` gives it. Keeps nothing.
   */
  exportProfile720(p: { entitlementToken: string }): Promise<ExportProfile>;
  /** V6.6b (QT21): `exportClip` at the profile `exportProfile720` gives, verified again. */
  exportClip720(p: {
    exportId: ExportId;
    entitlementToken: string;
    /** The program's audio; transferred (TS §40.9 S-8). */
    prog48: Float32Array;
  }): Promise<{ opfsPath: string; summary: ChangeSummary; stageTimings: StageTiming[] }>;
  closeSession(): Promise<void>;
  /**
   * V6.2 (TE-30, D-474): draws `image_basic`'s frame in this worker and reads
   * it back. A development build's check only; a production build refuses it.
   */
  devImageCheck(): Promise<ImageCheckResult>;
  /**
   * V6.3 (P224, §12.2): what V-7 keeps of a plan on a clip of `duration`,
   * with the cuts it kept, before the page chooses it. Stateless.
   */
  validateClip(p: { transcript: Transcript; plan: EditPlan; wordEdits: Record<number, string>; duration: DurMs }): Promise<ClipCheck>;
  /**
   * V6.3 (D-551): the plan validated on the clip, its cuts placed on
   * `silence` (`silenceProfile`'s) without `restores`, and the map. Restoring
   * a cut calls it again (D-516). Stateless; `silence` is copied in.
   */
  buildTimeMap(p: {
    transcript: Transcript;
    plan: EditPlan;
    wordEdits: Record<number, string>;
    duration: DurMs;
    silence: Float32Array;
    restores: CutKey[];
    fillers: boolean;
    /** V6.4 (D-587): a short's removed parts (`EditState.part_removals`) and its assembly; absent, none. */
    removedParts?: RemovedParts;
    /** V6.6b (P315, D-686): the map ends in the end card's hold; absent, not. */
    holdEnd?: boolean;
    /** V6.6b (P316, D-685): the item switches; a shown end card ends the map in its hold. Absent, all shown. */
    eventOverrides?: EditState["event_overrides"];
    /** V6.7 part T (P358, F8a): a short with the look opens within 150 ms of its first word; absent, as built. */
    openAtSpeech?: boolean;
  }): Promise<BuiltTimeMap>;
  /**
   * V6.3 (P236a, the founder's CP 2b answer): `transcript` with its words'
   * edges where the voice has them (`silenceProfile`'s quiet stretches), for
   * the cuts path. Stateless; `silence` is copied in.
   */
  heardTranscript(p: { transcript: Transcript; duration: DurMs; silence: Float32Array }): Promise<Transcript>;
  /** V6.3 (D-518, DC-21): the rules plan with the conservative cuts. Stateless. */
  rulesPlanCuts(p: { transcript: Transcript; events: DetectedEvent[]; duration: DurMs }): Promise<EditPlan>;
  /** V6.3 (F-11, D-535): `model` with the rules' lead, tail and long-pause cuts it left alone. Stateless. */
  backfillRulesCuts(p: { model: EditPlan; rules: EditPlan }): Promise<EditPlan>;
  /** V6.3 (D-536): `parts` of a source of `sourceDuration` checked into an `Assembly`, or why not. Stateless. */
  checkAssembly(p: { parts: Part[]; sourceDuration: DurMs }): Promise<AssemblyCheck>;
  /** V6.3 (§11.3): the source ranges a short's part files copy, widened by `handle`, merged, ascending. Stateless. */
  planPartFiles(p: { assembly: Assembly; handle: DurMs }): Promise<SourceSpan[]>;
  /** V6.3 (D-539): a short's `ClipInfo`: the assembly's duration, the source's picture and sound. Stateless. */
  shortClipInfo(p: { source: SourceInfo; assembly: Assembly }): Promise<ClipInfo>;
  /**
   * V6.3 (D-515, P231): the stage times of the last export this worker
   * finished, or `null`. A development build's only; a production build refuses it.
   */
  devExportStages(): Promise<ExportStageTimes | null>;
  /**
   * V6.6b (P296, §15.1): the display list of the frame at `atMs`, as it is drawn; `null` before a scene.
   * A development build's only; a production build refuses it.
   */
  devFrameList(p: { atMs: number }): Promise<unknown>;
  /**
   * V6.8 (P391): what the file stored as the item `id` is, as an edit names it, from its start.
   * A development build's only; a production build refuses it.
   */
  devDescribeAsset(p: { id: string; picture: boolean }): Promise<AssetRef>;
  /** V6.8 (P394): opening a B-roll's file takes `ms` longer from now on. A development build's only. */
  devSlowAssets(p: { ms: number }): Promise<void>;
  /** V6.8 (P393, §6.3): where a B-roll for those words would stand in the open short, or why not. Also during a play. */
  brollRoom(p: { words: readonly Word[]; at: BrollAt }): Promise<BrollRoom | null>;
  /** V6.8 (P393, §6.3): what of the open short's B-rolls is placed, and what is refused and why. */
  brollReport(): Promise<BrollReport | null>;
  /** V6.8 (P398, D-861): closes the file of a B-roll that is open, so that a clip the person deletes can go. */
  brollLetGo(): Promise<void>;
  /**
   * V6.4 (D-602, P254, DECLARED CHANGE, additive): the body of `POST /shorts`
   * for the master transcript, each sentence's energy and pause from the whole
   * source's `silence` (`sourceSilence`'s). Called only with the AI switch on
   * (D-595). Stateless; `silence` is copied in.
   */
  shortsRequestOf(p: { master: Transcript; silence: Float32Array }): Promise<ShortsRequest>;
  /**
   * V6.4 (TS §45.5, P254): what S-1 to S-10 and S-6b keep of `plan` (ids
   * `0..`), topped up from the rules (S-10), with the drafted shorts dropped;
   * or the whole plan refused. The limits are the product's for a source of
   * `duration`. Stateless; `silence` is copied in.
   */
  validateShorts(p: ShortsInput & { plan: ShortsPlan }): Promise<ShortsCheck>;
  /** V6.4 (P250, P254): the list without AI, a `ShortsPlan` for `validateShorts`. Stateless. */
  shortsFromRules(p: ShortsInput): Promise<ShortsPlan>;
  /** V6.9 (P433, D-925, D-926): the request for a part of the video, and what is kept of an answer to a wish. Stateless. */
  shortsRequestAsked(p: AskedRequestInput): Promise<AskedRequest>;
  validateShortsAsked(p: AskedValidateInput): Promise<AskedCheck>;
  pickShort(p: PickInput): Promise<PickCheck>; // V6.9 (P436, D-931): the short of picked words, or why not. Stateless.
  pickOneVideo(p: import("./protocol-one-video").OneVideoInput): Promise<PickCheck>; // App (D-1015): the whole recording as one part.
  /**
   * V6.4 (P258, the founder's B5 Q2; D-576 as read; DECLARED CHANGE, additive):
   * the detector's events on the master transcript with a neutral prosody
   * (every `energy_z` and `pitch_z` 0: a long source has no per-word prosody),
   * for the rules list and the top-up. Stateless: unlike `detect`, it never
   * writes into an open session, so a clip left open on `/app` keeps its own.
   */
  sourceEvents(p: { transcript: Transcript }): Promise<DetectedEvent[]>;
}

/** V6.4 (P254): what the Director's entries read: the master transcript, its events, the source's length and profile. */
export type ShortsInput = { transcript: Transcript; events: DetectedEvent[]; duration: DurMs; silence: Float32Array };

/** V6.4 (P254): what `validateShorts` answers: the shorts kept and those dropped, or the plan refused (S-1). */
export type ShortsCheck = { shorts: ShortSpec[]; dropped: DroppedShort[] } | { refused: "Format" };

/**
 * V6.3 (D-515, P231): where an export's time went, each stage summed over its
 * frames. Local only: a development build's hook and the checkpoints read it;
 * it is never an event.
 */
export type ExportStageTimes = {
  /** Waiting for each frame of the source, across every join. */
  decodeMs: DurMs;
  /** Drawing each frame. */
  drawMs: DurMs;
  /** Handing each frame to the video encoder, waiting for its queue too. */
  encodeMs: DurMs;
  /** Handing the program's audio to its encoder. */
  audioMs: DurMs;
  /** The encoders giving out what they hold, at the end. */
  flushMs: DurMs;
  /** The output frames. */
  frames: number;
};

/** V6.3 (§12.2): a short's media, for `openSession`: its parts and the files they are read from. */
export type ShortMedia = { assembly: Assembly; partFiles: PartFile[] };

/** V6.4 (D-587): `buildTimeMap`'s removed parts: their indexes in `assembly` (play order). */
export type RemovedParts = { assembly: Assembly; parts: number[] };

/** V6.3 (P223): a cut as `buildTimeMap` applied it: what it removed after snapping, in recording time. */
// V6.4 (D-587, the founder's B6 Q9): a short's removed part is applied as `kind: "part"`, key `part:<index>`.
export type AppliedCut = { key: CutKey; kind: "lead" | "trail" | "gap" | "words" | "part"; removed: Span };

/** V6.3 (D-551): what `buildTimeMap` answers; an unplaced cut removed nothing. */
export type BuiltTimeMap = {
  timeMap: TimeMap;
  applied: AppliedCut[];
  unplaced: { key: CutKey; why: "no_quiet_join" | "too_short" }[];
};

/** V6.3 (P224): what `validateClip` answers: `validatePlan`'s answer and the cuts V-7 kept, or a refusal. */
export type ClipCheck =
  | { kept: number; dropped: Dropped[]; extras: PlanExtras; cuts: { key: CutKey; cut: Cut; removes: Span }[] }
  | { refused: "PlanFormat" | "PlanCatalog" };

/** V6.3 (D-536): what `checkAssembly` answers: the `Assembly`, or the name of why `from_parts` refused it. */
export type AssemblyCheck =
  | { ok: Assembly }
  | { refused: "NoParts" | "EmptyPart" | "OutsideSource" | "Overlap" | "TooManyParts" | "TooLong" | "BadPath" | "BadFiles" };

/** What the image check read back: RGBA rows from the top-left, and the images' decode time. */
export type ImageCheckResult = { width: number; height: number; pixels: Uint8Array; decodeMs: number };

/** `epochMs` is `performance.timeOrigin + performance.now()`. `audioMs` is program time (D-126). */
export type ClockSync = { audioMs: OutMs; epochMs: number };

/**
 * V6.2: what `validatePlan` answers: how many items the plan keeps and what
 * it left out, or why a plan of another build is refused whole (DC-7).
 */
export type PlanCheck = { kept: number; dropped: Dropped[]; extras: PlanExtras } | { refused: "PlanFormat" | "PlanCatalog" };

/** V6.2 (P194, D-454): a plan's text extras that passed its validation, for the text extras panel. */
export type PlanExtras = { hook: string | null; post_caption: string | null; hashtags: string[] };

/** What `setScene` answers: what the plan's validation left out (D-124), and the chunks of the captions (D-182). */
export type SceneReport = {
  dropped: Dropped[];
  chunks: SceneChunk[];
  /** V6.2 (P211a, D-504): the ids of the plan's items the validation kept. Optional: a test's fake may leave it out. */
  kept?: EventId[];
};

/**
 * A chunk of the captions, as the scene made it: the transcript words from
 * `start` (a number's other words, and words hidden after it, run to the
 * next chunk's start), and the program time it is shown from.
 */
export type SceneChunk = { start: WordIdx; end: WordIdx; at: OutMs };

/** What a play drew, when it ended (D-155). */
export type PreviewStats = {
  /** Frames drawn. */
  frames: number;
  /** Times the frame of the moment was not decoded yet, and the one before it was shown. */
  late: number;
  /** The most the time drawn lay from the time asked for. */
  maxDriftMs: DurMs;
  /** The preview was drawn at 360 x 640 (D-149). Always `false` before V4 Prompt 112. */
  downscaled: boolean;
  /** V6.3 (D-515): times a frame just after a join was not decoded yet; local only. Absent when none. */
  joinStalls?: number;
};

/** A box of the canvas, as fractions of its width and height. */
export type CanvasBox = { x: number; y: number; w: number; h: number };

/** What a point of the canvas is on: a word with its glyph box, the caption block with its box, or the video (D-174). */
export type Hit =
  | { kind: "word"; word: WordIdx; rect: CanvasBox }
  | { kind: "captions"; rect: CanvasBox }
  // V6.5 (D-640): the picture or the fill of a frame shown whole or split, which no drag moves.
  | { kind: "picture" }
  | { kind: "video" };

/** The caption shown at a time: its words joined by spaces, and each word's fill as `#rrggbbaa` (D-155). */
export type CaptionMirror = { text: string; colors: string[] };
/** V6.2 (P209): what the main video shows; `src` equals `crop` with motion off. Display pixels. */
export type VideoMirror = { src: { x: number; y: number; w: number; h: number }; crop: { x: number; y: number; w: number; h: number } };

export type StageTiming = { stage: PipelineStage; durationMs: DurMs };

/**
 * V6.4 (D-562, DC-23, P244): the audio a build accepts beyond AAC, which the
 * page gives the media worker's routing calls (`FEATURES.opus_audio`: a
 * worker reads no feature flag). Absent is `{ opus: false }`.
 */
export type AudioAccept = { opus: boolean };

/** V6.8 (P392, plan §6.4): what an export's answer holds besides when B-rolls gave way to the speaker: how many. */
export type ExportedBrolls = { brollsMissing?: number; logoMissing?: true; roomMissing?: true; titleInFront?: true };
/** V6.8 (P393, plan §8): why a B-roll is not shown. */
export type BrollRefusal = "too_short" | "too_early" | "over_visual" | "at_join" | "too_many" | "not_played";
export type BrollRoom = { span: OutSpan } | { refused: BrollRefusal };
export type BrollReport = {
  placed: { id: string; span: OutSpan; fit: BrollFit; by: PlacedBy }[];
  refused: { id: string; why: BrollRefusal }[];
  ai_most: number;
};
