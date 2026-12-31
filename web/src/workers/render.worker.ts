// The render worker: finds the visual events of a transcript, makes them a
// plan, builds the scene from a plan it validates, draws it over the clip's
// frames, and exports the clip as an MP4 (TS §17 to §21, §40). The rules are
// in Rust, in `offcut_render.wasm`; this file is the browser glue around
// them: the session of one clip, and its handlers.
//
// This is the only worker file that reads the entitlement public keys: the
// size and the watermark of an export come from the verified token and from
// nowhere else (INV-9, D-27 c).

import { ENTITLEMENT_PUBLIC_KEYS } from "../config/entitlement-public-key";
import type {
  ClipId,
  ClipInfo,
  DetectedEvent,
  EditPlan,
  EditState,
  ExportProfile,
  Prosody,
  SentenceIdx,
  TimeMap,
  Transcript,
  UnixSecs,
} from "../gen/domain";
import { OpfsError, paths } from "../persistence/opfs";
import { loadRender, type RenderSession } from "../wasm/load-render";
import { openPartFile, openSource } from "./media/import";
import type { FailureStage, PlanCheck, RenderWorkerApi, SceneReport } from "./protocol";
import type { MusicSuggestion, SpeechSignals } from "../gen/domain";
// V6.3 (§12.2, P229b): the cuts' and the short's entries.
import type { Assembly, CutKey, DurMs, Part, SourceInfo, SourceSpan, TimeMs } from "../gen/domain";
import type { AppliedCut, AssemblyCheck, BuiltTimeMap, ClipCheck, ShortMedia } from "./protocol";
// V6.4 (D-602, P254): the Director's entries.
import type { ShortsPlan, ShortsRequest } from "../gen/domain";
import type { ShortsCheck, ShortsInput } from "./protocol";
// V6.9 (P433, plan §6.3): the doors of a wish.
import type { AskedCheck, AskedRequest, AskedRequestInput, AskedValidateInput } from "./protocol-control";
import type { PickCheck, PickInput } from "./protocol-control";
import type { OneVideoInput } from "./protocol-one-video"; // App (P513)
// V6.5 (P277, D-633): the keys of a clip's path.
import type { FrameKey } from "../gen/domain";
// V6.4 (D-587, P264): a short's removed parts.
import type { RemovedParts } from "./protocol";
import { exportClip, lastExportStages, type SceneState, type Session, type WorkerState } from "./render/export-job";
import { imageCheck } from "./render/image-check";
import {
  captionMirror,
  brollReport,
  brollRoom,
  drawLate,
  drawStill,
  hitTest,
  previewClock,
  previewForget,
  previewPause,
  previewPlay,
  previewProfile,
  previewSeek,
  styleThumbnails,
  drawPoster,
  videoMirror,
} from "./render/preview-job";
// V6.6b (P296): a development build's read of a frame's display list.
import { frameList } from "./render/preview-job";
import { liveFrames, VideoSource } from "./render/video-source";
// V6.3 (§12.3, P230): where the frames are read from, and the joins.
import { joinsOf, sourcePosition } from "./render/source-position";
import type { PartDemuxer } from "../wasm/load-render";
// V6.7 (P344, D-759): the stereo exports.
import { exportClipSound, exportClipSound720, type StereoExport } from "./render/export-job-sound";
// V6.7 (P339, D-745): the scene's sound cues.
import { soundCues } from "./render/sound-cues";
// V6.6b (P295, D-691): the catalog this build validates against.
import { atCatalog } from "../wasm/look-catalog";
// V6.7 part T (P361, F3): the clip's cut above its burnt-in subtitles, under the look only.
import { LOOK_ON } from "../wasm/look-catalog";
import { readTop } from "./render/text-top";
// V6.11 (P578, D-1174): a short with a new background.
import { type Baked, bakedKeys, drawnIn, type Owed } from "./render/baked";
// V6.10 (P542, D-1117): the person's logo, handed to the session before its scene.
import { forgetLogo, giveLogo } from "./render/brand-logo";
// V6.11 (P600c, D-1202): the opening title behind the person.
import { fallsInPreview, titleStill } from "./render/preview-job";
import { forgetCutouts, giveCutouts, refuseBehind, settleBehind, titleStateOf, withoutBehind } from "./render/with-matte";
// V6.8 (P391, D-838): the frames of the B-roll on screen, and the count of the calls that run.
import { AssetFeed, countCalls, describeStored, LAYERS_ON, slowFiles } from "./render/asset-feed";
// App (D-1099): the small copy a phone plays.
import { closeCopy, openCopy, startCopy } from "./render/phone-copy";
import { toAppFailure } from "./rpc";
import { DEV_FAULTS, type Handlers, type JobContext, serveWorker, WorkerFailure } from "./rpc-worker";

// The clip that is open, from `openSession` to `closeSession` (TS §14.3).
// The export and the preview are in `render/export-job.ts` and
// `render/preview-job.ts`; they reach this state through `worker` below.
let open: Session | undefined;
/** What the scene was last built from, without its profile. */
let scene: SceneState | undefined;
/** V6.7 part T (P361, F3): the clip of the open session, whose cut `setScene` reads. */
let openClip: ClipId | undefined;
/** V6.8 (P391): the open file of the B-roll on screen. None without `layers`: nothing of it then runs. */
const feed = LAYERS_ON ? new AssetFeed() : undefined;
/** The canvas of the page's player, once it is attached. */
let previewCanvas: OffscreenCanvas | undefined;

/**
 * What was thrown, as the failure a handler throws, with the stage it
 * happened in unless it names its own. A failure of the muxer is of the
 * `mux` stage wherever it shows (v2implementation §16.8).
 */
function staged(thrown: unknown, stage: FailureStage): WorkerFailure {
  if (thrown instanceof OpfsError) {
    const detail = thrown.cause instanceof Error ? thrown.cause.name : thrown.name;
    return new WorkerFailure(thrown.kind === "quota" ? "E_STORAGE_QUOTA" : "E_STORAGE_IO", detail, stage);
  }
  const failure = toAppFailure(thrown, stage);
  return new WorkerFailure(failure.code, failure.detail ?? "", failure.code === "E_MUX" ? "mux" : failure.stage);
}

function opened(): Session {
  if (open === undefined) {
    throw new WorkerFailure("E_INTERNAL", "NoSession");
  }
  return open;
}

/** The time a token is judged at: this device's clock, in whole seconds. */
function now(): UnixSecs {
  return Math.floor(Date.now() / 1000) as UnixSecs;
}

/**
 * Closes every decoded frame, by closing the source and making a new one for
 * what comes next. Returns whether no frame was left open after it, and
 * starts the count again: a frame that leaked fails the call that leaked it,
 * and no later one (D-45).
 */
function closeFrames(state: Session): boolean {
  // V6.8 (P391): the B-roll's frames first: they are in the same count.
  feed?.closeFrames();
  state.source.close();
  state.source = new VideoSource(state.session, state.clipInfo, state.media);
  const none = liveFrames.count === 0;
  liveFrames.count = 0;
  return none;
}

/**
 * V6.3 (§12.2, P229b): the part file that holds the short's first part, the
 * file the session's demuxer opens; `source-position.ts` (P230) reads each
 * frame from the file that holds it.
 */
function firstPartFile(short: ShortMedia): string {
  const first = short.assembly.parts[0];
  const file = short.partFiles.find(
    (f) => first !== undefined && f.covers.start <= first.src.start && first.src.start <= f.covers.end,
  );
  if (file === undefined) {
    throw new WorkerFailure("E_INTERNAL", "PartFiles");
  }
  return file.path;
}

/** V6.3 (P230): gives back a short's other part files: their demuxers' memory, then their handles. */
function closeParts(parts: Map<string, { demuxer: PartDemuxer; handle: FileSystemSyncAccessHandle }>): void {
  for (const { demuxer, handle } of parts.values()) {
    try {
      demuxer.free();
    } finally {
      handle.close();
    }
  }
  parts.clear();
}

/**
 * V6.11 (P578, B3-2): the recording's files, held and not read, beside the finished files of its new background:
 * without it a second tab could open the same short on them, and the last save would win.
 */
let originals: FileSystemSyncAccessHandle[] = [];

async function holdOriginals(p: { clipId: ClipId; short?: ShortMedia }): Promise<void> {
  if (p.short === undefined) {
    originals.push(await openSource(p.clipId, { create: false }));
    return;
  }
  for (const path of new Set(p.short.partFiles.map((file) => file.path))) {
    originals.push(await openPartFile(path));
  }
}

function freeOriginals(): void {
  const held = originals;
  originals = [];
  for (const handle of held) {
    handle.close();
  }
}

async function openSession(asked: { clipId: ClipId; clipInfo: ClipInfo; short?: ShortMedia; baked?: Baked; owed?: Owed }): Promise<void> {
  // One clip at a time: a session that was left open gives its file back first.
  closeSession();
  const { baked, owed } = asked;
  // V6.11 (D-1174): the finished files in place of the recording's.
  const p = baked === undefined ? asked : { clipId: asked.clipId, clipInfo: baked.clipInfo, short: baked.media };
  try {
    const api = await loadRender();
    if (baked !== undefined) {
      await holdOriginals(asked);
    }
    const short = p.short;
    const first = short === undefined ? paths.clipSource(p.clipId) : firstPartFile(short);
    const handle =
      short === undefined ? await openSource(p.clipId, { create: false }) : await openPartFile(first);
    let session: RenderSession | undefined;
    const parts = new Map<string, { demuxer: PartDemuxer; handle: FileSystemSyncAccessHandle }>();
    try {
      session = await api.openSession(p.clipInfo, handle);
      // V6.3 (§12.2): where the media is, set once; a dropped clip's is its own file, the identity.
      if (short === undefined) {
        session.use_whole(first);
      } else {
        session.use_short(short.assembly, short.partFiles);
        // V6.3 (P230): every other part file, open once, for the decoder of the run that reads it.
        for (const file of short.partFiles) {
          if (file.path !== first && !parts.has(file.path)) {
            const partHandle = await openPartFile(file.path);
            try {
              parts.set(file.path, { demuxer: api.openPartDemuxer(partHandle), handle: partHandle });
            } catch (thrown) {
              partHandle.close();
              throw thrown;
            }
          }
        }
      }
      const opened = session;
      const media = {
        position: (t: TimeMs) => sourcePosition(opened, t),
        demuxerOf: (path: string) => {
          const part = parts.get(path)?.demuxer;
          if (path !== first && part === undefined) {
            throw new WorkerFailure("E_INTERNAL", "PartFiles");
          }
          return part ?? opened;
        },
        joins: () => open?.joins ?? [],
      };
      open = {
        api,
        session,
        handle,
        clipInfo: p.clipInfo,
        source: new VideoSource(session, p.clipInfo, media),
        media,
        joins: [],
        parts,
        ...(baked === undefined ? {} : { baked }),
        ...(owed === undefined ? {} : { owed }),
      };
      openClip = p.clipId;
      // App (D-1099): on a phone, the small copy for playing. A short's is made once it is on the screen.
      openCopy(p.clipInfo, media, worker.running === undefined ? undefined : () => worker.running?.() ?? 0);
      if (short === undefined) {
        startCopy(media, []);
      }
    } catch (thrown) {
      closeParts(parts);
      session?.free();
      handle.close();
      throw thrown;
    }
  } catch (thrown) {
    freeOriginals();
    throw staged(thrown, "detect_scene");
  }
}

/**
 * The events of a whole transcript, with the user's word edits when there
 * are any (a replace-all, D-175). The open clip keeps what they were found
 * in, for `redetectSentence` (D-146): its handler takes no transcript.
 */
async function detect(p: {
  transcript: Transcript;
  prosody: Prosody;
  wordEdits?: Record<number, string>;
}): Promise<DetectedEvent[]> {
  try {
    const events = (await loadRender()).detect(p.transcript, p.prosody, p.wordEdits ?? {});
    if (open !== undefined) {
      open.detection = { transcript: p.transcript, prosody: p.prosody, events };
    }
    return events;
  } catch (thrown) {
    throw staged(thrown, "detect_scene");
  }
}

/**
 * The events after an edit in sentence `sentence` (D-146): those of the last
 * detection outside its scope are kept, the scope is detected again in the
 * transcript and the prosody `detect` kept. The result is kept in turn, for
 * the next edit.
 */
function redetectSentence(p: { sentence: SentenceIdx; wordEdits: Record<number, string> }): DetectedEvent[] {
  try {
    const state = opened();
    const kept = state.detection;
    if (kept === undefined) {
      throw new WorkerFailure("E_INTERNAL", "NoDetection");
    }
    const events = state.api.redetectSentence(kept.transcript, kept.prosody, p.wordEdits, p.sentence, kept.events);
    state.detection = { ...kept, events };
    return events;
  } catch (thrown) {
    throw staged(thrown, "detect_scene");
  }
}

/** The plan of the detector's events (D-124). It keeps nothing. */
async function rulesPlan(p: { transcript: Transcript; events: DetectedEvent[] }): Promise<EditPlan> {
  try {
    return (await loadRender()).rulesPlan(p.transcript, p.events);
  } catch (thrown) {
    throw staged(thrown, "detect_scene");
  }
}

/** V6.2 (§8.1): what the validation keeps of a plan, without a scene. It keeps nothing. */
async function validatePlan(p: {
  transcript: Transcript;
  plan: EditPlan;
  wordEdits: Record<number, string>;
}): Promise<PlanCheck> {
  try {
    return (await loadRender()).validatePlan(p.transcript, p.plan, p.wordEdits);
  } catch (thrown) {
    throw staged(thrown, "detect_scene");
  }
}

/**
 * Validates the plan and builds the scene (TS §40.8); keeps what it was
 * built from, for the export's switch and back. A plan this build cannot
 * read, or a time map that is not the identity, is refused as `E_INTERNAL`.
 * While the preview is paused, the frame at its position is drawn again
 * with the new scene before this answers (D-173): a change shows at once.
 */
async function setScene(p: {
  transcript: Transcript;
  plan: EditPlan;
  edit: EditState;
  timeMap: TimeMap;
  profile: "preview" | { entitlementToken: string };
  appliedCuts?: AppliedCut[];
  frame?: FrameKey[];
}): Promise<SceneReport> {
  let report: SceneReport;
  try {
    const state = opened();
    const profile =
      p.profile === "preview"
        ? previewProfile(state)
        : state.api.exportProfileFromToken(p.profile.entitlementToken, ENTITLEMENT_PUBLIC_KEYS, now());
    // V6.3 (DC-5): the applied cuts go with the map they were applied for; a V5 call has none.
    const applied = p.appliedCuts === undefined ? {} : { appliedCuts: p.appliedCuts };
    // V6.5 (P277, D-633): the path's keys stay with the scene, so the export's scene and every
    // scene set again from it (the low preview, the thumbnails, the poster) is framed as this one.
    // No keys, no member: the input is then the one of before V6.5.
    // V6.11 (P578, D-1174): of a new background, the keys as its picture's, no cut above subtitles, no moved crop.
    const { baked } = state;
    const keys = baked === undefined ? p.frame : bakedKeys(p.frame ?? [], baked);
    const framed = keys === undefined || keys.length === 0 ? {} : { frame: keys };
    // V6.6b (P295, D-691): the scene names this build's catalog, and so does every scene set again
    // from it. Without `finished_look` it is the object of before: no new member.
    // V6.7 part T (P361, F3): under the look, the clip's cut above the subtitles burnt into its source,
    // read at every scene (a pass may have come since the last); no file, no member. The scene kept
    // carries it, so the export's scene and every scene set again from it are cut as this one.
    const textTop = LOOK_ON && openClip !== undefined && !baked ? await readTop(openClip) : undefined;
    const text = textTop === undefined ? {} : { textTop };
    const kept = atCatalog({ transcript: p.transcript, plan: p.plan, edit: await giveCutouts(drawnIn(state, p.edit)), timeMap: p.timeMap, ...applied, ...framed, ...text });
    await giveLogo(state.session, p.edit);
    report = state.session.set_scene({ ...kept, profile });
    scene = kept;
    // V6.5 (P288, TE-38): the blurred fill's passes are made when a scene first has a shot shown
    // whole or split, not with every renderer (that cost every clip its first 1.3 s on D1). Here
    // for a path that came after the canvas; `attach_canvas` does it for a canvas that comes after.
    if (state.session.needs_fill()) {
      await state.source.whileSessionHeld(() => state.session.ready_fill());
    }
    settleBehind(state.session, () => worker.dropBehind?.(profile));
    // V6.3 (D-514): the joins of the scene just set, for the decoder that starts before each.
    state.joins = joinsOf(state.session);
  } catch (thrown) {
    throw staged(thrown, "detect_scene");
  }
  try {
    await drawStill(worker);
  } catch (thrown) {
    throw staged(thrown, "preview");
  }
  return report;
}

/** Hands the canvas to the session and draws the frame at the position: the preview shows before its first play. */
async function attachPreview(p: { canvas: OffscreenCanvas }): Promise<void> {
  const state = opened();
  const size = previewProfile(state);
  await state.source.whileSessionHeld(() => state.session.attach_canvas(p.canvas, size.width, size.height));
  settleBehind(state.session, fallsInPreview(worker));
  previewCanvas = p.canvas;
  startCopy(state.media, [...state.parts.keys()]);
  await drawStill(worker);
}

/** Idempotent. */
function closeSession(): void {
  // V6.8 (P391): first of all: a B-roll's frame left open would fail the next clip's play or export.
  feed?.close();
  const state = open;
  open = undefined;
  scene = undefined;
  openClip = undefined;
  previewCanvas = undefined;
  previewForget();
  forgetLogo();
  forgetCutouts();
  freeOriginals();
  if (state === undefined) {
    return;
  }
  closeCopy(state.media);
  try {
    state.source.close();
    closeParts(state.parts);
    state.session.free();
  } finally {
    state.handle.close();
  }
}

/**
 * V6.3 (§12.2, P229b): the render worker's stateless entries for cuts and
 * shorts. Each keeps nothing; a failure is of the `detect_scene` stage, as
 * `rulesPlan`'s and `validatePlan`'s.
 */
async function stateless<T>(run: (api: Awaited<ReturnType<typeof loadRender>>) => T): Promise<T> {
  try {
    return run(await loadRender());
  } catch (thrown) {
    throw staged(thrown, "detect_scene");
  }
}

const validateClip = (p: {
  transcript: Transcript;
  plan: EditPlan;
  wordEdits: Record<number, string>;
  duration: DurMs;
}): Promise<ClipCheck> => stateless((api) => api.validateClip(p));

const buildTimeMap = (p: {
  transcript: Transcript;
  plan: EditPlan;
  wordEdits: Record<number, string>;
  duration: DurMs;
  silence: Float32Array;
  restores: CutKey[];
  fillers: boolean;
  removedParts?: RemovedParts;
  /** V6.6b (P315, D-686): the map ends in the end card's hold; absent, not. */
  holdEnd?: boolean;
  /** V6.6b (P316, D-685): the item switches; a shown end card ends the map in its hold. Absent, all shown. */
  eventOverrides?: EditState["event_overrides"];
  /** V6.7 part T (P358, F8a): a short with the look opens within 150 ms of its first word; absent, as built. */
  openAtSpeech?: boolean;
}): Promise<BuiltTimeMap> => {
  const { silence, ...input } = p;
  return stateless((api) => api.buildTimeMap(input, silence));
};

// V6.3 (P236a): the transcript as the voice has it, for the cuts path.
const heardTranscript = (p: { transcript: Transcript; duration: DurMs; silence: Float32Array }): Promise<Transcript> => {
  const { silence, ...input } = p;
  return stateless((api) => api.heardTranscript(input, silence));
};

const rulesPlanCuts = (p: { transcript: Transcript; events: DetectedEvent[]; duration: DurMs }): Promise<EditPlan> =>
  stateless((api) => api.rulesPlanCuts(p));

const backfillRulesCuts = (p: { model: EditPlan; rules: EditPlan }): Promise<EditPlan> =>
  stateless((api) => api.backfillRulesCuts(p.model, p.rules));

const checkAssembly = (p: { parts: Part[]; sourceDuration: DurMs }): Promise<AssemblyCheck> =>
  stateless((api) => api.checkAssembly(p.parts, p.sourceDuration));

const planPartFiles = (p: { assembly: Assembly; handle: DurMs }): Promise<SourceSpan[]> =>
  stateless((api) => api.planPartFiles(p.assembly, p.handle));

const shortClipInfo = (p: { source: SourceInfo; assembly: Assembly }): Promise<ClipInfo> =>
  stateless((api) => api.shortClipInfo(p.source, p.assembly));

// V6.4 (D-602, P254): the Director's request, its validation and the list without AI.
const shortsRequestOf = (p: { master: Transcript; silence: Float32Array }): Promise<ShortsRequest> =>
  stateless((api) => api.shortsRequestOf(p.master, p.silence));

const validateShorts = (p: ShortsInput & { plan: ShortsPlan }): Promise<ShortsCheck> => {
  const { silence, ...input } = p;
  return stateless((api) => api.validateShorts(input, silence));
};

const shortsFromRules = (p: ShortsInput): Promise<ShortsPlan> => {
  const { silence, ...input } = p;
  return stateless((api) => api.shortsFromRules(input, silence));
};

// V6.9 (P433, D-925, D-926): the request for a part of the video, and what is kept of an answer to a wish.
const shortsRequestAsked = (p: AskedRequestInput): Promise<AskedRequest> => {
  const { silence, ...input } = p;
  return stateless((api) => api.shortsRequestAsked(input, silence));
};

const validateShortsAsked = (p: AskedValidateInput): Promise<AskedCheck> => {
  const { silence, ...input } = p;
  return stateless((api) => api.validateShortsAsked(input, silence));
};

// V6.9 (P436, D-931): the short of the picked words, or why there is none.
const pickShort = (p: PickInput): Promise<PickCheck> => {
  const { silence, ...input } = p;
  return stateless((api) => api.pickShort(input, silence));
};

// App (docs/app D-1015, P513): the whole recording as one spec, or why there is none.
const pickOneVideo = (p: OneVideoInput): Promise<PickCheck> => stateless((api) => api.pickOneVideo(p));

// V6.7 (P332, D-732): the library's ids as the render module holds them (`protocol-sound.ts`).
const musicLibraryIds = (): Promise<string[]> => stateless((api) => api.musicLibraryIds());
// V6.7 (P346, D-746, D-751): the speech signals and the suggestion, stateless (`protocol-sound.ts`).
const speechSignals = (p: Parameters<RenderWorkerApi["speechSignals"]>[0]): Promise<SpeechSignals> =>
  stateless((api) => api.speechSignals(p.words, p.durationMs, p.loudnessRangeLu));
const musicOf = (p: Parameters<RenderWorkerApi["musicOf"]>[0]): Promise<MusicSuggestion> =>
  stateless((api) => api.musicOf(p.answer, p.signals, p.clip));

// V6.4 (P258, B5 Q2): the master's events with a neutral prosody; no session is read or written.
const sourceEvents = (p: { transcript: Transcript }): Promise<DetectedEvent[]> => {
  const prosody: Prosody = { per_word: p.transcript.words.map(() => ({ energy_z: 0, pitch_z: 0 })) };
  return stateless((api) => api.detect(p.transcript, prosody, {}));
};

/**
 * This worker's state, as the two job files reach it (v4implementation
 * D-150). Exported for `render.worker.test.ts` (V6.3), which reads the open
 * session's media; nothing in the app imports a worker file.
 */
export const worker: WorkerState = {
  opened,
  open: () => open,
  ...(feed !== undefined && { feed, running: () => counted?.running() ?? 0 }),
  scene: () => scene,
  previewCanvas: () => previewCanvas,
  closeFrames,
  staged,
  exportProfile: (entitlementToken) =>
    opened().api.exportProfileFromToken(entitlementToken, ENTITLEMENT_PUBLIC_KEYS, now()),
  dropBehind: (profile) => {
    if (scene !== undefined) {
      scene = { ...scene, edit: withoutBehind(scene.edit) };
      opened().session.set_scene({ ...scene, profile });
    }
  },
};

/**
 * V6.6b (QT21, known issue 3): this worker's state for "Faster: 720p": the
 * same in all but the profile, which the token gives through
 * `exportProfile720FromToken`, verified here as `worker`'s is.
 */
const worker720: WorkerState = {
  ...worker,
  exportProfile: (entitlementToken) =>
    opened().api.exportProfile720FromToken(entitlementToken, ENTITLEMENT_PUBLIC_KEYS, now()),
};

/** V6.6b (QT21): `exportProfile` for "Faster: 720p", for the render cache's key. */
function exportProfile720(p: { entitlementToken: string }): Promise<ExportProfile> {
  try {
    return Promise.resolve(worker720.exportProfile(p.entitlementToken));
  } catch (thrown) {
    throw staged(thrown, "render_encode");
  }
}

/**
 * The profile a token gives now, for the render cache's key (v5implementation
 * D-220). `exportClip` still verifies the token itself: the worker trusts
 * nothing the page says about a profile.
 */
function exportProfile(p: { entitlementToken: string }): Promise<ExportProfile> {
  try {
    return Promise.resolve(worker.exportProfile(p.entitlementToken));
  } catch (thrown) {
    // The stage of a refused token, as an export reports it.
    throw staged(thrown, "render_encode");
  }
}

const handlers: Handlers<RenderWorkerApi> = {
  openSession,
  detect,
  redetectSentence: (p: Parameters<typeof redetectSentence>[0]) => Promise.resolve(redetectSentence(p)),
  rulesPlan,
  validatePlan,
  setScene,
  attachPreview,
  previewPlay: (p: Parameters<typeof previewPlay>[0]) => previewPlay(p, worker),
  previewClock,
  previewPause,
  previewSeek: (p: Parameters<typeof previewSeek>[0]) => previewSeek(p, worker),
  hitTest: (p: Parameters<typeof hitTest>[0]) => hitTest(p, worker),
  captionMirror: (p: Parameters<typeof captionMirror>[0]) => captionMirror(p, worker),
  videoMirror: (p: Parameters<typeof videoMirror>[0]) => videoMirror(p, worker),
  styleThumbnails: (p: Parameters<typeof styleThumbnails>[0]) => styleThumbnails(p, worker),
  // V6.6b (P308): the same drawing, for the styles the page names.
  lookThumbnails: (p: Parameters<typeof styleThumbnails>[0]) => styleThumbnails(p, worker),
  drawPoster: (p: Parameters<typeof drawPoster>[0]) => drawPoster(p, worker),
  exportProfile,
  exportClip: (p: Parameters<typeof exportClip>[0], ctx: JobContext) => exportClip(p, ctx, worker),
  // V6.6b (QT21): the same export at the profile of "Faster: 720p".
  exportProfile720,
  exportClip720: (p: Parameters<typeof exportClip>[0], ctx: JobContext) => exportClip(p, ctx, worker720),
  // V6.7 (P344, D-759): the same two exports with a stereo program.
  exportClipSound: (p: StereoExport, ctx: JobContext) => exportClipSound(p, ctx, worker),
  exportClipSound720: (p: StereoExport, ctx: JobContext) => exportClipSound720(p, ctx, worker720),
  closeSession,
  // V6.2 (TE-30): a development build's check; a production build folds
  // `DEV_FAULTS` to false and keeps neither the check nor its file.
  devImageCheck: () => (DEV_FAULTS ? imageCheck() : Promise.reject(new WorkerFailure("E_INTERNAL", "NoHandler"))),
  validateClip,
  buildTimeMap,
  heardTranscript,
  rulesPlanCuts,
  backfillRulesCuts,
  checkAssembly,
  planPartFiles,
  shortClipInfo,
  // V6.3 (D-515, P231): a development build's read of the last export's stage times.
  devExportStages: () => (DEV_FAULTS ? Promise.resolve(lastExportStages()) : Promise.reject(new WorkerFailure("E_INTERNAL", "NoHandler"))),
  // V6.6b (P296, §15.1): a development build's read of a frame's display list.
  devFrameList: (p: Parameters<typeof frameList>[0]) => (DEV_FAULTS ? frameList(p, worker) : Promise.reject(new WorkerFailure("E_INTERNAL", "NoHandler"))),
  // V6.8 (P391): a development build's `AssetRef` of a stored file.
  devDescribeAsset: (p: Parameters<typeof describeStored>[0]) => (DEV_FAULTS ? describeStored(p) : Promise.reject(new WorkerFailure("E_INTERNAL", "NoHandler"))),
  // V6.8 (P394): a development build's slow disk, for the B-rolls' files only.
  devSlowAssets: (p: Parameters<typeof slowFiles>[0]) => (DEV_FAULTS ? slowFiles(p) : Promise.reject(new WorkerFailure("E_INTERNAL", "NoHandler"))),
  shortsRequestOf,
  validateShorts,
  shortsFromRules,
  shortsRequestAsked,
  validateShortsAsked,
  pickShort,
  pickOneVideo,
  sourceEvents,
  musicLibraryIds,
  speechSignals,
  musicOf,
  soundCues: () => soundCues(worker),
  titleState: ({ devRefuse }: { devRefuse?: boolean }) => {
    if (DEV_FAULTS && devRefuse === true) {
      refuseBehind();
    }
    return Promise.resolve(open === undefined ? "not_asked" : titleStateOf(open.session));
  },
  titleStill: (p: Parameters<typeof titleStill>[0]) => titleStill(p, worker),
  // V6.8 (P393, plan §6.3): the B-rolls of the open short, for the page.
  brollRoom: (p: Parameters<typeof brollRoom>[0]) => brollRoom(p, worker),
  brollReport: () => brollReport(worker),
  brollLetGo: () => {
    feed?.close();
    return Promise.resolve();
  },
};

// V6.8 (P391, plan §6.4): a late B-roll is drawn on a paused preview only while no call runs. These three may run beside it.
const counted = LAYERS_ON
  ? countCalls(handlers, ["previewClock", "hitTest", "brollRoom"], () => {
      drawLate(worker);
    })
  : undefined;
// App (D-1251, P501b): on a phone, small copies of the B-rolls for the preview's play; nothing on a computer.
feed?.copyFor(() => counted?.running() ?? 1);

serveWorker(counted?.table ?? handlers, {
  stage: "preview",
  oneWay: ["previewClock"],
  // A hit test beside a play answers the video at once (D-183).
  duringPreview: ["previewClock", "previewPause", "previewSeek", "hitTest", "brollRoom"],
});
