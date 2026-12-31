// Loading offcut_render.wasm. This is the only file that fetches, compiles or
// instantiates it.
//
// scripts/build-wasm.sh writes the module and its JavaScript glue to
// ./pkg/render/ (not in git). Vite serves the .wasm file from the app's own
// origin under a content-hashed name, as `application/wasm`.
//
// The main thread calls `preloadRender` only. `loadRender` is for the render
// worker: everything this module does is media work (INV-17).

import type {
  ChangeSummary,
  ClipInfo,
  DetectedEvent,
  Dropped,
  EditPlan,
  EditState,
  EventId,
  ExportProfile,
  OutMs,
  Prosody,
  Px,
  SentenceIdx,
  TimeMap,
  TimeMs,
  Transcript,
  UnixSecs,
  WordIdx,
} from "../gen/domain";
// V6.3 (§12.2, P229b): the cuts' and the short's types.
import type { Assembly, Cut, CutKey, DurMs, Part, PartFile, SourceInfo, SourceSpan, Span } from "../gen/domain";
// V6.4 (D-602, P254): the Director's types.
import type { DroppedShort, ShortSpec, ShortsPlan, ShortsRequest } from "../gen/domain";
// V6.5 (P277, D-633): the keys of a clip's path.
import type { FrameKey } from "../gen/domain";
// V6.7 (P339, D-745): the scene's sound cues.
import type { SoundCue } from "../gen/domain";
// V6.8 (P390, D-845): the B-rolls of a scene.
import type { AssetRef, BrollAt, BrollFit, FpsMilli, OutSpan, PlacedBy, Rotation, Word } from "../gen/domain";
import type { MusicAnswer, MusicSuggestion, SpeechSignals } from "../gen/domain";
import type { PlanWord } from "../gen/api";

/** V6.7 (P346): a word as `speech_signals` reads it: its times and prosody. */
type SignalWordIn = Pick<PlanWord, "start" | "end" | "energy_z" | "pitch_z">;
import initRender, {
  check_source,
  detect,
  draw_image_check,
  export_profile_from_token,
  Mp4MuxerHandle,
  open_session,
  preview_profile,
  redetect_sentence,
  type RenderSession as ModuleSession,
  type ImageCheck,
  rules_plan,
  validate_plan,
} from "./pkg/render/offcut_render";
// V6.6b (QT21, known issue 3): the profile of "Faster: 720p".
import { export_profile_720_from_token } from "./pkg/render/offcut_render";
// V6.3 (§12.2, P229b): additive entries.
import {
  backfill_rules_cuts,
  build_time_map,
  check_assembly,
  plan_part_files,
  rules_plan_cuts,
  short_clip_info,
  validate_clip,
} from "./pkg/render/offcut_render";
// V6.3 (P236a): the transcript as the voice has it.
import { heard_transcript } from "./pkg/render/offcut_render";
// V6.3 (§12.3, P230): a short's part files, demuxed for the video decoder.
import { open_part_demuxer, type PartDemuxer as ModulePartDemuxer } from "./pkg/render/offcut_render";
// V6.8 (P390): what a person's clip is.
import { describe_asset } from "./pkg/render/offcut_render";
import { shorts_from_rules, shorts_request_of, validate_shorts } from "./pkg/render/offcut_render";
// V6.9 (P433, plan §6.3): the doors of a wish.
import { shorts_request_asked, validate_shorts_asked } from "./pkg/render/offcut_render";
// V6.9 (P436, D-931): the door of a pick.
import { pick_short } from "./pkg/render/offcut_render";
// App (docs/app D-1015, P513): the door of one video.
import { pick_one_video } from "./pkg/render/offcut_render";
import type { WordRange } from "../gen/domain";
import type { SentenceRange, ShortsWish } from "../gen/domain";
// V6.7 (P332, D-732): the library's ids, for the page's manifest to match.
import { music_library_ids } from "./pkg/render/offcut_render";
// V6.7 (P346, D-746, D-751): the speech signals and the suggestion.
import { music_of, speech_signals } from "./pkg/render/offcut_render";
import renderWasmUrl from "./pkg/render/offcut_render_bg.wasm?url";
import { forThisDevice } from "./phone-engine";
// V6.6b (P295, D-691): the catalog this build validates against.
import { atCatalog } from "./look-catalog";

/** What `validate_plan` answers (V6.2); `workers/protocol.ts`' `PlanCheck` is the same. */
export type PlanCheckValue =
  | { kept: number; dropped: Dropped[]; extras: { hook: string | null; post_caption: string | null; hashtags: string[] } }
  | { refused: "PlanFormat" | "PlanCatalog" };

/** One compressed video frame, with its place on the clip's timeline in microseconds. */
export type VideoSample = { data: Uint8Array; ptsUs: number; durationUs: number; isKeyframe: boolean };

/**
 * What a scene is built from, beside the clip the session was opened with.
 * The plan is validated against the transcript as edited first (TS §40.4).
 */
export type SceneInput = {
  transcript: Transcript;
  plan: EditPlan;
  edit: EditState;
  profile: ExportProfile;
  timeMap: TimeMap;
  /** V6.3 (P223, DC-5): what `buildTimeMap` applied for `timeMap`; absent, none. */
  appliedCuts?: AppliedCut[];
  /** V6.5 (P277, D-633): the keys of the clip's path; absent, none. */
  frame?: FrameKey[];
  /** V6.5 (P288c): set for a short's poster: its hook title off the face; absent, not. */
  poster?: boolean;
  /** V6.6b (D-691): the catalog the plan is validated against (`look-catalog.ts`); absent, catalog 2. */
  catalog?: number;
  /** V6.10 (P542, D-1119): set for a style card of a short with a logo: the one instant it shows. */
  stillAt?: OutMs;
};

/** V6.3 (P223): a cut as applied (`timemap.rs`' `AppliedCut`); `workers/protocol.ts`' is the same. */
// V6.4 (D-587): and `kind: "part"`, a short's removed part.
export type AppliedCut = { key: CutKey; kind: "lead" | "trail" | "gap" | "words" | "part"; removed: Span };

/** V6.3 (D-551): what `build_time_map` answers; `workers/protocol.ts`' `BuiltTimeMap` is the same. */
export type BuiltTimeMapValue = {
  timeMap: TimeMap;
  applied: AppliedCut[];
  unplaced: { key: CutKey; why: "no_quiet_join" | "too_short" }[];
};

/** V6.3 (P224): what `validate_clip` answers; `workers/protocol.ts`' `ClipCheck` is the same. */
export type ClipCheckValue =
  | {
      kept: number;
      dropped: Dropped[];
      extras: { hook: string | null; post_caption: string | null; hashtags: string[] };
      cuts: { key: CutKey; cut: Cut; removes: Span }[];
    }
  | { refused: "PlanFormat" | "PlanCatalog" };

/** V6.3 (D-536): what `check_assembly` answers; `workers/protocol.ts`' `AssemblyCheck` is the same. */
export type AssemblyCheckValue =
  | { ok: Assembly }
  | { refused: "NoParts" | "EmptyPart" | "OutsideSource" | "Overlap" | "TooManyParts" | "TooLong" | "BadPath" | "BadFiles" };

/** Where the main video's source is at a program time (D-126). */
export type SourcePos = { at: TimeMs } | { held: TimeMs };

/** A box of the canvas, as fractions of its width and height. */
type CanvasBox = { x: number; y: number; w: number; h: number };

/** What a point of the canvas is on (D-174): a word with its glyph box, the caption block with its box, or the video. */
export type SceneHit =
  | { kind: "word"; word: WordIdx; rect: CanvasBox }
  | { kind: "captions"; rect: CanvasBox }
  // V6.5 (D-640): the picture or the fill of a frame shown whole or split, which no drag moves.
  | { kind: "picture" }
  | { kind: "video" };

/**
 * One clip being drawn. This is the module's own object, with the types of
 * what it takes and gives written out; the method names are the module's.
 * `workers/render/video-source.ts` feeds a decoder through four of them
 * (v2implementation D-30). `free()` gives its memory in the module back. It
 * closes no `VideoFrame`.
 */
export type RenderSession = Omit<
  ModuleSession,
  | "set_scene"
  | "summary"
  | "read_video_sample"
  | "source_at"
  | "render_frame"
  | "resize"
  | "hit"
  | "caption_mirror"
  | "video_mirror"
  | "frame_list"
  | "use_short"
  | "assembly"
  | "part_files"
  | "source_position"
  | "sound_cues"
  | "broll_at"
  | "next_broll"
  | "broll_room"
  | "broll_report"
  | "render_broll"
  | "title_behind"
  | "is_behind_at"
  | "render_behind"
> & {
  /**
   * V6.3 (§12.3, INV-27, P230): the file the frame of recording time `tMs`
   * is read from and the time inside it: `to_source`, then `file_at`.
   * `null` before `use_whole` or `use_short`.
   */
  source_position(tMs: TimeMs): { path: string; at: TimeMs } | null;
  /**
   * V6.3 (§12.2, P229b): a short's media, its `Assembly` and part files,
   * checked once; throws `E_INTERNAL` `PartFiles` when the files do not hold
   * every part. `use_whole(path)` is a dropped clip's.
   */
  use_short(assembly: Assembly, partFiles: readonly PartFile[]): void;
  /** V6.3 (P229b): the session's `Assembly`. */
  assembly(): Assembly;
  /** V6.3 (P229b): the session's part files in source order; `null` before `use_whole` or `use_short`. */
  part_files(): PartFile[] | null;
  /** Builds the scene and keeps it in place of the one before; what the plan's validation left out, and its chunks. */
  set_scene(input: SceneInput): { dropped: Dropped[]; chunks: { start: WordIdx; end: WordIdx; at: OutMs }[]; kept: EventId[] };
  /** `null` before a scene is set. */
  summary(): ChangeSummary | null;
  read_video_sample(index: number): VideoSample;
  /** Where the source is at the program time `tOut`; `null` before a scene is set. */
  source_at(tOut: OutMs): SourcePos | null;
  /** Draws what the scene shows at the program time `tOut`, with `frame` as its main video. */
  render_frame(frame: VideoFrame, tOut: OutMs): void;
  /** Draws at this size from now on, on the same canvas; the scene is set again at it (v4implementation D-149). */
  resize(width: Px, height: Px): void;
  /** What the point `(x, y)`, fractions of the canvas, is on at `tOut`; `null` outside it or before a scene is set. */
  hit(tOut: OutMs, x: number, y: number): SceneHit | null;
  /** The caption shown at `tOut` as drawn, for development builds' tests (D-155); `null` when none is shown. */
  caption_mirror(tOut: OutMs): { text: string; colors: string[] } | null;
  /** V6.2 (P209, DC-16): the main video's `src` at `tOut` and the clip's crop, for development builds' tests. */
  video_mirror(tOut: OutMs): VideoMirror | null;
  /** V6.6b (P296): the frame's display list at `tOut` as it is drawn, for development builds' tests; `null` before a scene is set. */
  frame_list(tOut: OutMs): unknown;
  /** V6.7 (P339, D-745): the scene's kept sound cues, in time order; `[]` before a scene is set. */
  sound_cues(): SoundCue[];
  /** V6.8 (P390): the B-roll on screen at `tOut`; `null` where the speaker is shown. */
  broll_at(tOut: OutMs): ShownBroll | null;
  /** V6.8 (P390): the next B-roll after `tOut`, at its first instant, to open its file ahead. */
  next_broll(tOut: OutMs): ShownBroll | null;
  /** V6.8 (P390): where a person's B-roll on these words would stand, or why not; `null` before a scene is set. */
  broll_room(words: readonly Word[], at: BrollAt): BrollRoom | null;
  /** V6.8 (P390): what is placed, what is refused and why, and how many of the AI's the short may hold. */
  broll_report(): BrollReport;
  /** V6.8 (P390): draws the frame at `tOut` with `frame`, one of its B-roll's file, in the speaker's place. */
  render_broll(frame: VideoFrame, rotation: Rotation, tOut: OutMs): void;
  /** V6.10 (P541): the file of the person's logo, before the scene whose kit names it by `sha16`. */
  set_logo(sha16: string, png: Uint8Array): void;
  /** V6.10 (P541, D-1127): whether the scene asks for a logo that is not here or cannot be read. */
  logo_missing(): boolean;
  /** V6.11 (P600, D-1200): where the opening title of the scene stands, or why it is not behind the person. */
  title_behind(): TitlePlace;
  /** V6.11 (P600): whether `tOut` shows the title behind the person. */
  is_behind_at(tOut: OutMs): boolean;
  /** V6.11 (P600): `render_frame` with the title hidden where `cutout`, `w` by `h`, one byte a pixel, upright, says "person". */
  render_behind(frame: VideoFrame, cutout: Uint8Array, w: number, h: number, tOut: OutMs): void;
};

/** V6.11 (P600): `not_asked`: the edit has no cutouts, or the scene has no title. */
export type TitlePlace = "behind" | "too_close" | "no_reach" | "other_shot" | "other_seconds" | "in_the_way" | "not_asked";

/** V6.8 (P390): a B-roll at one instant; `at` is its file's own time, 0 for a picture. */
export type ShownBroll = { id: string; asset: AssetRef; at: DurMs; span: OutSpan };

/** V6.8 (P390, plan §8): why a B-roll is not shown. */
export type BrollRefusal = "too_short" | "too_early" | "over_visual" | "at_join" | "too_many" | "not_played";

export type BrollRoom = { span: OutSpan } | { refused: BrollRefusal };

export type BrollReport = {
  placed: { id: string; span: OutSpan; fit: BrollFit; by: PlacedBy }[];
  refused: { id: string; why: BrollRefusal }[];
  ai_most: number;
};

/** V6.8 (P390): what a video file is; the size as shown, after its rotation. */
export type AssetDetail = {
  video_codec_string: string;
  width: Px;
  height: Px;
  rotation: Rotation;
  duration: DurMs;
  avg_fps: FpsMilli;
  is_hdr: boolean;
};

/**
 * V6.3 (§12.3, P230): a short's part file other than the session's, open for
 * its video samples; the same four calls as the session's (D-30). `free()`
 * gives its memory back; its file handle is the caller's to close.
 */
export type PartDemuxer = Omit<ModulePartDemuxer, "read_video_sample"> & {
  read_video_sample(index: number): VideoSample;
};

/** V6.2 (P209): what the main video shows; `src` equals `crop` with motion off. Display pixels. */
export type VideoMirror = {
  src: { x: number; y: number; w: number; h: number };
  crop: { x: number; y: number; w: number; h: number };
};

/** The module's MP4 writer. `finalize()` returns the size of the file in bytes and frees the writer. */
export type { Mp4MuxerHandle };

/**
 * What the module offers. A failure is thrown as the plain object
 * `{ code, detail }` the module made (TS §11.1).
 */
export type RenderApi = {
  /** The plan of the detector's events (D-124). */
  rulesPlan(transcript: Transcript, events: readonly DetectedEvent[]): EditPlan;
  /**
   * V6.2 (v6.2implementation §8.1): what the validation keeps of `plan`, with
   * the user's word edits, without a scene: `{ kept, dropped }`, or the
   * reason a plan of another build is refused whole.
   */
  validatePlan(transcript: Transcript, plan: EditPlan, edits: Record<number, string>): PlanCheckValue;
  /** The visual events of a transcript. `edits` is the user's word edits, by word number. */
  detect(transcript: Transcript, prosody: Prosody, edits: Record<number, string>): DetectedEvent[];
  /**
   * The events after an edit in sentence `sentence`: those of `prev` outside
   * its scope are kept, the scope is detected again. A sentence past the last
   * returns `prev`. The render worker calls it for a word edit (v4implementation D-146).
   */
  redetectSentence(
    transcript: Transcript,
    prosody: Prosody,
    edits: Record<number, string>,
    sentence: SentenceIdx,
    prev: readonly DetectedEvent[],
  ): DetectedEvent[];
  /** The profile of a token that one of `keys` verifies, at the time `now`. Throws `E_ENTITLEMENT_INVALID` for any other token. */
  exportProfileFromToken(token: string, keys: readonly Uint8Array[], now: UnixSecs): ExportProfile;
  /** V6.6b (QT21): the same token verified the same way; a Creator's profile at 720 x 1280, any other as above. */
  exportProfile720FromToken(token: string, keys: readonly Uint8Array[], now: UnixSecs): ExportProfile;
  previewProfile(): ExportProfile;
  openSession(clip: ClipInfo, source: FileSystemSyncAccessHandle): Promise<RenderSession>;
  newMuxer(
    sink: { writeAt(offset: number, data: Uint8Array): void },
    v: { width: Px; height: Px; avcc: Uint8Array; frameCountHint: number },
    asc: Uint8Array,
  ): Mp4MuxerHandle;
  /**
   * V6.2 (TE-30, v6.2implementation D-474), for a development build's check
   * only: the golden frames' synthetic source (RGBA, 1080 x 1920), and
   * `image_basic`'s frame drawn over a frame of it on `canvas` (540 x 960).
   * The check holds its renderer until `free()`, so the canvas can be read.
   */
  checkSource(): Uint8Array;
  drawImageCheck(canvas: OffscreenCanvas, frame: VideoFrame): Promise<ImageCheck>;
  /** V6.3 (P224): what V-7 keeps of `plan` on a clip of `duration`, with the cuts it kept. */
  validateClip(input: {
    transcript: Transcript;
    plan: EditPlan;
    wordEdits: Record<number, string>;
    duration: DurMs;
  }): ClipCheckValue;
  /** V6.3 (D-551): the plan's cuts placed on `silence` (one value per 10 ms) without `restores`, and the map. */
  buildTimeMap(
    input: {
      transcript: Transcript;
      plan: EditPlan;
      wordEdits: Record<number, string>;
      duration: DurMs;
      restores: readonly CutKey[];
      fillers: boolean;
      /** V6.4 (D-587): a short's removed parts and its assembly; absent, none. */
      removedParts?: { assembly: Assembly; parts: readonly number[] };
      /** V6.6b (P315, D-686): the map ends in the end card's hold; absent, not. */
      holdEnd?: boolean;
      /** V6.6b (P316, D-685): the item switches; absent, every item shown. */
      eventOverrides?: EditState["event_overrides"];
      /** V6.7 part T (P358, F8a): a short with the look opens within 150 ms of its first word; absent, as built. */
      openAtSpeech?: boolean;
    },
    silence: Float32Array,
  ): BuiltTimeMapValue;
  /** V6.3 (P236a): `transcript` with its words' edges at the quiet stretches of `silence`. */
  heardTranscript(input: { transcript: Transcript; duration: DurMs }, silence: Float32Array): Transcript;
  /** V6.3 (D-518): the rules plan with the conservative cuts. */
  rulesPlanCuts(input: { transcript: Transcript; events: readonly DetectedEvent[]; duration: DurMs }): EditPlan;
  /** V6.3 (F-11, D-535): `model` with the rules' cuts it left alone merged in. */
  backfillRulesCuts(model: EditPlan, rules: EditPlan): EditPlan;
  /** V6.3 (D-536): `parts` checked into an `Assembly` by `from_parts`, or why not. */
  checkAssembly(parts: readonly Part[], sourceDuration: DurMs): AssemblyCheckValue;
  /** V6.3 (§11.3): the source ranges a short's part files copy. */
  planPartFiles(assembly: Assembly, handle: DurMs): SourceSpan[];
  /** V6.3 (D-539): a short's `ClipInfo`. */
  shortClipInfo(source: SourceInfo, assembly: Assembly): ClipInfo;
  /** V6.3 (P230): a part file's demuxer; a file that does not open is `E_DECODE_VIDEO` (`E_STORAGE_IO` unread). */
  openPartDemuxer(source: FileSystemSyncAccessHandle): PartDemuxer;
  /** V6.8 (P390): describes a person's clip, with or without a sound track; needs no session. */
  describeAsset(source: FileSystemSyncAccessHandle): AssetDetail;
  /** V6.4 (D-602): the body of `POST /shorts` for `master`, from the whole source's `silence` (16 kHz, 10 ms). */
  shortsRequestOf(master: Transcript, silence: Float32Array): ShortsRequest;
  /** V6.4 (S-1 to S-10, S-6b): what `validate_shorts` keeps of `input.plan`, topped up from the rules. */
  validateShorts(input: ShortsInput & { plan: ShortsPlan }, silence: Float32Array): ShortsCheckValue;
  /** V6.4 (P250): the list without AI, for `validateShorts` like any plan. */
  shortsFromRules(input: ShortsInput, silence: Float32Array): ShortsPlan;
  /** V6.9 (D-925): the request for `asked.part` of `master`, and the master's index of each of its sentences. */
  shortsRequestAsked(input: { master: Transcript; asked: AskedValue }, silence: Float32Array): AskedRequestValue;
  /** V6.9 (D-926, plan §6.2): what is kept of `input.plan`, the answer to a wish; never topped up. */
  validateShortsAsked(input: AskedValidateValue, silence: Float32Array): AskedCheckValue;
  /** V6.9 (D-931, plan §6.2): the short of the picked words, or why there is none. No request leaves the device. */
  pickShort(input: PickValue, silence: Float32Array): PickCheckValue;
  /** App (D-1015): the whole recording as one part, or why not. `PickCheckValue` is also this answer's shape. */
  pickOneVideo(input: { transcript: Transcript; duration: DurMs; id: number }): PickCheckValue;
  /** V6.7 (P332, D-732): the ids of the library this code ships, in its order. */
  musicLibraryIds(): string[];
  /** V6.7 (P346, D-746): `offcut_plan::speech_signals` of the words over `durationMs`. */
  speechSignals(words: readonly SignalWordIn[], durationMs: number, loudnessRangeLu: number | null): SpeechSignals;
  /** V6.7 (P346, D-751): `offcut_plan::music_of`. */
  musicOf(answer: MusicAnswer | null, signals: SpeechSignals, clip: string): MusicSuggestion;
};

/** V6.4: what the Director's entries read beside the profile: the master transcript, its events, the source's length. */
export type ShortsInput = { transcript: Transcript; events: readonly DetectedEvent[]; duration: DurMs };

/** V6.9 (P433): `offcut_plan::Asked`, as `protocol-control.ts` gives it to the page. */
export type AskedValue = { part?: SentenceRange; want: number; wish?: ShortsWish; have: readonly Span[]; first_id: number };

/** V6.9: `shortsRequestAsked`'s answer. */
export type AskedRequestValue = { request: ShortsRequest; map: number[] };

/** V6.9: what `validateShortsAsked` reads beside the profile. */
export type AskedValidateValue = { plan: ShortsPlan; map: readonly number[]; transcript: Transcript; asked: AskedValue };

/** V6.9: `validateShortsAsked`'s answer: the shorts kept, the drops, one entry for each short left out; or refused (S-1). */
export type AskedCheckValue =
  | { shorts: ShortSpec[]; dropped: DroppedShort[]; left_out: ("length" | "have")[] }
  | { refused: "Format" };

/** V6.9 (P436): what `pickShort` reads beside the profile; the words are half-open, of the master. */
export type PickValue = { transcript: Transcript; pick: { words: WordRange; title?: string; id: number }; duration: DurMs };

/** V6.9: `pickShort`'s answer (`offcut_plan::PickRefused` by name). */
export type PickCheckValue = { short: ShortSpec } | { refused: "too_short" | "too_long" | "too_few_words" | "outside" };

/** V6.4: `validateShorts`' answer: the shorts kept and the drafted ones dropped, or the whole plan refused (S-1). */
export type ShortsCheckValue = { shorts: ShortSpec[]; dropped: DroppedShort[] } | { refused: "Format" };

let compiled: Promise<WebAssembly.Module> | undefined;
let loaded: Promise<RenderApi> | undefined;

/** Fetches and compiles the module, once. A failed attempt is forgotten, so a later call tries again. */
function compile(): Promise<WebAssembly.Module> {
  compiled ??= WebAssembly.compileStreaming(forThisDevice(fetch(renderWasmUrl))).catch((error: unknown) => {
    compiled = undefined;
    throw error;
  });
  return compiled;
}

/**
 * Fetches and compiles the module without running it, so the render worker
 * does not wait for the download when the first clip arrives. Safe to call
 * any number of times.
 */
export async function preloadRender(): Promise<void> {
  await compile();
}

const api: RenderApi = {
  rulesPlan: (transcript, events) => rules_plan(transcript, [...events]) as EditPlan,
  // V6.6b (P295, D-691): the three entries that validate a plan name this build's catalog (`atCatalog`).
  validatePlan: (transcript, plan, wordEdits) => validate_plan(atCatalog({ transcript, plan, wordEdits })) as PlanCheckValue,
  detect: (transcript, prosody, edits) => detect(transcript, prosody, edits) as DetectedEvent[],
  redetectSentence: (transcript, prosody, edits, sentence, prev) =>
    redetect_sentence(transcript, prosody, edits, sentence, [...prev]) as DetectedEvent[],
  exportProfileFromToken: (token, keys, now) => export_profile_from_token(token, [...keys], now) as ExportProfile,
  exportProfile720FromToken: (token, keys, now) => export_profile_720_from_token(token, [...keys], now) as ExportProfile,
  previewProfile: () => preview_profile() as ExportProfile,
  openSession: (clip, source) => open_session(clip, source),
  newMuxer: (sink, v, asc) => new Mp4MuxerHandle(sink, v.width, v.height, v.avcc, v.frameCountHint, asc),
  checkSource: () => check_source(),
  drawImageCheck: (canvas, frame) => draw_image_check(canvas, frame),
  validateClip: (input) => validate_clip(atCatalog(input)) as ClipCheckValue,
  buildTimeMap: (input, silence) =>
    build_time_map(atCatalog({ ...input, restores: [...input.restores] }), silence) as BuiltTimeMapValue,
  heardTranscript: (input, silence) => heard_transcript(input, silence) as Transcript,
  rulesPlanCuts: (input) => rules_plan_cuts({ ...input, events: [...input.events] }) as EditPlan,
  backfillRulesCuts: (model, rules) => backfill_rules_cuts(model, rules) as EditPlan,
  checkAssembly: (parts, sourceDuration) => check_assembly([...parts], sourceDuration) as AssemblyCheckValue,
  planPartFiles: (assembly, handle) => plan_part_files(assembly, handle) as SourceSpan[],
  shortClipInfo: (source, assembly) => short_clip_info(source, assembly) as ClipInfo,
  openPartDemuxer: (source) => open_part_demuxer(source),
  describeAsset: (source) => describe_asset(source) as AssetDetail,
  shortsRequestOf: (master, silence) => shorts_request_of(master, silence) as ShortsRequest,
  validateShorts: (input, silence) =>
    validate_shorts({ ...input, events: [...input.events] }, silence) as ShortsCheckValue,
  shortsFromRules: (input, silence) => shorts_from_rules({ ...input, events: [...input.events] }, silence) as ShortsPlan,
  shortsRequestAsked: (input, silence) => shorts_request_asked(input, silence) as AskedRequestValue,
  validateShortsAsked: (input, silence) => validate_shorts_asked(input, silence) as AskedCheckValue,
  pickShort: (input, silence) => pick_short(input, silence) as PickCheckValue,
  pickOneVideo: (input) => pick_one_video(input) as PickCheckValue,
  musicLibraryIds: () => music_library_ids() as string[],
  speechSignals: (words, durationMs, loudnessRangeLu) =>
    speech_signals([...words], durationMs, loudnessRangeLu ?? undefined) as SpeechSignals,
  musicOf: (answer, signals, clip) => music_of(answer, signals, clip) as MusicSuggestion,
};

/** Instantiates the compiled module, compiling it first if needed. For the render worker. */
export function loadRender(): Promise<RenderApi> {
  loaded ??= compile()
    .then((module) => initRender({ module_or_path: module }))
    .then((): RenderApi => api)
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}
