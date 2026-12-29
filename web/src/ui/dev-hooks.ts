// The page's development hooks (v4implementation D-155, D-191): ways for the
// screen captures and the end-to-end tests to reach states whose flows do not
// exist yet, or that a test cannot cause from outside. `EditorPage` installs
// them only when `DEV_HOOKS` holds, so a production build has none: neither
// this module nor the name `__offcutDev` reaches `web/dist` (checked by
// Prompt 124). `crash`, `failNextSetScene` and `hangWorker` cause the
// failures of G 14.5 on purpose; their worker halves are in
// `workers/rpc-worker.ts`, behind the same condition.

import { type FeatureFlags, FEATURES } from "../config/features";
import type { PlanOutcome } from "../gen/api";
import type { EditPlan, ErrorCode, EventKind, PlanItem } from "../gen/domain";
import { type ClipState, useClipStore } from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { useUiStore } from "../state/ui-store";
import { crashWorker, exportStages, failEncoderAt, failNextSetScene, hangWorker, imageCheck, startAsV5, videoMirror } from "../usecases/dev-faults";
// V6.5 (P275): the vision worker's way in for `vision-framing.spec.ts`.
import { visionDetect, visionFrame, visionWarm } from "../usecases/dev-faults";
// V6.5 (P278): the product's own pass held back, and what it stored.
import { visionDump, visionOff, visionStored } from "../usecases/dev-faults";
import { wordAt } from "../usecases/replace-all";
// V6.3 (D-548, P233): the short's development driver.
import type { Part } from "../gen/domain";
import { makeShort } from "../usecases/prepare-short";
// V6.3 (F-10): the cuts path's hooks.
import { restoreAllCuts, startWithoutCuts } from "../usecases/dev-faults";
// V6.4 (DC-24, P267): the long job ends at transcribed.
import { directorOff } from "../usecases/dev-faults";
// V6.3 (P234): the short's id, made the one way the page makes one.
import type { ClipId } from "../gen/domain";
import { newClipId } from "../usecases/import-clip";
// V6.3 (D-516, P236): one cut restored, for checkpoint 2b.
import type { CutKey } from "../gen/domain";
import { restoreCut } from "../usecases/edit-cuts";
// V6.3 (P238): the clip's map, for the specs that compare an export with it.
import type { TimeMap } from "../gen/domain";
// V6.4 (P245): the long path's sound on any file, for `opus-audio.spec.ts`.
import type { DurMs, SourceSpan } from "../gen/domain";
import { partSound, sourcePcm16 } from "../usecases/dev-faults";
import { newSourceId } from "../usecases/import-source";
// V6.6b (P296, §15.1): the identity proof's two hooks.
import { frameList, setGlass, startAsCatalog2 } from "../usecases/dev-faults";
// V6.10 (P539): the brand, before its form.
import { brand, brandLogo } from "../usecases/dev-faults";
// V6.11 (P569): the cutout tool, before any screen of the background.
import { bakeRoom, cutOnce, cutRoom, holdPart, letPart, roomNow, roomShown, setPlan, sweepRoom, titleRoom, titleState, titleStill } from "../usecases/dev-faults";
// V6.6b (P315, D-686): the end hold, before the end card's kind.
import { holdEnd } from "../usecases/dev-faults";
// V6.7 (P342, D-726): the open clip's sound, until B4's defaults.
import type { Sound } from "../gen/domain";
import { setSound } from "../usecases/dev-faults";
// V6.7 (P345, TE-52): the scene's sound cues, read.
import { soundCuesNow } from "../usecases/dev-faults";
// V6.7 (P350): the open clip's sound, suggestion and bed.
import { soundNow } from "../usecases/dev-faults";
// V6.7 (P352, TE-55): your own file, imported.
import { importOwnMusic } from "../usecases/dev-faults";
// V6.8 (P391): a B-roll put in the open clip by hand.
import { addBroll, slowAssets } from "../usecases/dev-faults";
import { importAsset } from "../usecases/import-asset";
// App (docs/app §6.2, D-1007): a test file taken in as a dropped one.
import { importClip } from "../usecases/import-clip";

type WorkerKind = Parameters<typeof crashWorker>[0];

/** Frames an export of a fake clip "renders"; only their ratio is shown. */
const FAKE_EXPORT_FRAMES = 1000;
/** How long the fake export has been running: its start, as a real one keeps it. */
const FAKE_EXPORT_ELAPSED_MS = 12_000;
/** The fake done state's summary: enough for every row to show, in the plural. */
const FAKE_EMPHASIZED = 3;
const FAKE_VISUALS = 2;

export type DevHooks = {
  /** Opens word `i` of the transcript in its field, on the Captions tab. */
  openWordField(i: number): void;
  /** Ends the clip in `failed` with `code`, from any state, as a failure of the preview. */
  failClip(code: ErrorCode): void;
  /** Shows an export rendering, `fraction` (0 to 1) of the way through. Nothing is rendered. */
  fakeExport(fraction: number): void;
  /** Shows the done state with a summary. Nothing was exported (v5implementation D-235). */
  fakeExportDone(): void;
  /** Shows the upgrade prompt as after a watermarked export, or at the limit (v6implementation §13). Nothing was exported. */
  fakeUpgrade(placement: "after_export" | "limit_reached"): void;
  /** Worker `kind` crashes, as a worker killed from DevTools would (D-153). */
  crash(kind: WorkerKind): void;
  /** The next scene the render worker builds fails: the next review change fails (D-190). */
  failNextSetScene(): void;
  /** Worker `kind` stops answering for good: a cancel restarts it after 2 s (D-152). */
  hangWorker(kind: WorkerKind): void;
  /** The video encoder fails at `frame`, the next `times` attempts (v5implementation D-218). */
  failEncoderAt(frame: number, times: number): void;
  /** V6.2 (P194): the build's feature flags, for a capture that needs one on. */
  flags(): FeatureFlags;
  /**
   * V6.2 (P194): the clip shows a model's plan in the visuals list, one item of
   * each of the five kinds on the transcript's words after its own items, and
   * its text extras. Only the list and the panel: the scene is not rebuilt.
   */
  fakePlan(): void;
  /** V6.2 (P194): the run fell back to the rules plan for `why`; its toast shows. */
  fakePlanFallback(why: Exclude<PlanOutcome, "ok" | "off">): void;
  /**
   * V6.2 (P197, TE-30): the render worker draws the `image_basic` golden's
   * frame, images included, and reads it back: RGBA rows from the top-left,
   * and how long the images took to decode.
   */
  imageCheck(): ReturnType<typeof imageCheck>;
  /**
   * V6.2 (P209, DC-16): the next clip is made as V5 made it, `Enhance::v5()`
   * as its start and the AI plan switch off, for `flags-identity.spec.ts`.
   */
  startAsV5(): Promise<void>;
  /**
   * V6.3 (D-548, P233): the clip on screen, ready, becomes the source of a
   * short of `parts` (source spans, in play order), copied into part files
   * and made ready as a new clip. Resolves with the short's id.
   */
  makeShort(parts: Part[]): Promise<ClipId>;
  /** V6.3 (F-10 A, DC-22): the next clip takes the whole cuts path off and keeps Enhance's defaults. */
  startWithoutCuts(): Promise<void>;
  /** V6.3 (F-10): every cut the map applied restored, as one review change (P238's case 3). */
  restoreAllCuts(): Promise<void>;
  /** V6.4 (DC-24, P267): this tab's long jobs end at transcribed, as V6.1's, also across reloads (a session key). */
  directorOff(): Promise<void>;
  /**
   * V6.4 (P268, D-585, A-8): each time a clip was ready (prepared in the
   * background, opened, or edited), its id, plan, map and the SHA-256 of its
   * program sound, in order, so `long-to-shorts.spec.ts` compares an opened
   * short with the short as it was prepared, on the real workers.
   */
  readySnapshots(): ReadySnapshot[];
  /** V6.3 (D-516, P236): the cuts the clip's map applies now; `[]` off the cuts path. */
  appliedCuts(): NonNullable<ClipState["cuts"]>["applied"];
  /** V6.3 (D-516, P236): the cut `key` restored, as "Keep this" does: one review change. */
  restoreCut(key: CutKey): Promise<void>;
  /** V6.3 (D-515, P231): the stage times of the last export, or `null`; local only. */
  exportStages(): ReturnType<typeof exportStages>;
  /** V6.2 (P209): the main video's `src` at `at` ms and the clip's crop; `null` before a scene. */
  videoMirror(at: number): ReturnType<typeof videoMirror>;
  /** V6.5 (P275): the vision worker warmed; `sha256` stands in for the manifest's digest (a model that must be refused). */
  visionWarm(sha256?: string): ReturnType<typeof visionWarm>;
  /** V6.5 (P275): the faces the vision worker finds in one picture. */
  visionDetect(picture: ImageBitmap): ReturnType<typeof visionDetect>;
  /** V6.5 (P276): the vision pass over the clip on screen, inside `budgetMs`; `{ refused }` when the worker is busy. */
  visionFrame(budgetMs: number): ReturnType<typeof visionFrame>;
  /** V6.5 (P278): clips of this tab get no vision pass and read no stored path, across reloads. */
  visionOff(): Promise<void>;
  /** V6.5 (P278): a clip's `frame.json` (`null` for none) and the keys of the scene on screen; `clipId` absent, the clip on screen. */
  visionStored(clipId?: string): ReturnType<typeof visionStored>;
  /** V6.5 (P280a; P281's tables): the vision pass over a stored clip or short with its samples; nothing is stored. */
  visionDump(clipId: string, budgetMs: number): ReturnType<typeof visionDump>;
  /** V6.2 (P209): the clip's program audio at these sample indexes, as the preview plays it; `[]` without a clip. */
  programSamples(at: number[]): number[];
  /** V6.3 (P238): the clip's time map as the preview and the export use it; `null` before one is built. */
  timeMap(): TimeMap | null;
  /** V6.4 (P245): `span` of `file` copied by `remux_range`, then `reads` (source clock) through `partAudio`: 48 kHz mono each. */
  partSound(file: File, span: SourceSpan, handle: DurMs, reads: { fromMs: number; toMs: number }[]): ReturnType<typeof partSound>;
  /** V6.4 (P245): `file`'s sound written as a source's `pcm16.f32` from `fromSeconds`, read back, with the level measured. */
  sourcePcm16(file: File, fromSeconds: number): ReturnType<typeof sourcePcm16>;
  /** V6.6b (P296, §15.1): the next clip asks the API for catalog 2, as a build without `finished_look` does. */
  startAsCatalog2(): Promise<void>;
  /** V6.6b (P296, §15.1): the display list of the frame at `at` ms as it is drawn; `null` before a scene. */
  frameList(at: number): Promise<unknown>;
  /** V6.6b (P304, D-673): the open clip's glass on or off, as one review change; no control sets it before P313. */
  setGlass(on: boolean): Promise<void>;
  /** V6.10 (P539, P545): the brand, as the form sets it; the open clip is drawn again. `null`: none. */
  brand(kit: Parameters<typeof brand>[0]): Promise<void>;
  /** V6.10 (P542): a logo's PNG put on the device; its hash and size, for `brand`. */
  brandLogo: typeof brandLogo;
  /** V6.11 (P569): one picture through the cutout tool, or why not. */
  cutOnce: typeof cutOnce;
  /** V6.11 (P573): the cut of a whole short, alone. */
  cutRoom: typeof cutRoom;
  /** V6.11 (P576, P577): a new background for a clip or a short, its record written. */
  bakeRoom: typeof bakeRoom;
  /** V6.11 (P597): the title's cutouts on the own room. */
  titleRoom: typeof titleRoom;
  /** V6.11 (P600c): where the open short's title stands. */
  titleState: typeof titleState;
  /** V6.11 (P600b): one still with the title behind, from the record's cutouts. */
  titleStill: typeof titleStill;
  /** V6.11 (P585): a file of the short held as another tab would. */
  holdPart: typeof holdPart;
  letPart: typeof letPart;
  /** V6.11 (P577): what its record holds; the sweep of its folder. */
  roomNow: typeof roomNow;
  sweepRoom: typeof sweepRoom;
  /** V6.11 (P578): what the open clip shows. */
  roomShown: typeof roomShown;
  /** V6.11 (P578b): this device's token. */
  setPlan: typeof setPlan;
  /** V6.6b (P315, D-686): every map built from now on ends in the end card's hold, its program in silence. */
  holdEnd(): Promise<void>;
  /** V6.7 (P342, D-726): the open clip's sound (an explicit library track), as one review change; refused without the `music` flag. */
  setSound(sound: Sound): Promise<void>;
  /** V6.7 (P345, TE-52): the open scene's sound cues as the render worker gives them; refused without the `music` flag. */
  soundCues(): ReturnType<typeof soundCuesNow>;
  /** V6.7 (P350): the open clip's sound as stored, its suggestion, the sound as played and its bed; refused without the `music` flag. */
  soundNow(): ReturnType<typeof soundNow>;
  /** V6.7 (P352, TE-55): `file` imported as your own music (its answer, or why it was refused); refused without the `music` flag. */
  importMusic(file: Blob): ReturnType<typeof importOwnMusic>;
  /** V6.8 (P391): `file` (or the id of one a B-roll shows already) over `words` of the open clip, as one review change; refused without `layers`. */
  addBroll(...p: Parameters<typeof addBroll>): ReturnType<typeof addBroll>;
  /** V6.8 (P394): opening a B-roll's file takes `ms` longer from now on. */
  slowAssets: typeof slowAssets;
  /** V6.8 (P396): `file` taken into the box of the person's own clips (its item, or why it was refused); nothing without `layers`. */
  importClip: typeof importAsset;
  /** App (docs/app §6.2): what a test seeded before the page loaded; `decidePhone` reads it. */
  phoneSeed?: PhoneSeed | undefined;
  /** App (D-1007, D-1046): `file`, which a script fetched from the kit's proxy, taken in as the person's own, without the phone's chooser. */
  handFile(file: File): Promise<void>;
};

/** App (docs/app §6.2): `inApp` forces "inside the Android package". */
export type PhoneSeed = { inApp?: boolean };

/** The five kinds of V6.2, each on the word at that share of the transcript. */
const FAKE_PLAN_KINDS: readonly [EventKind, number][] = [
  ["hook_title", 0],
  ["emphasis", 0.2],
  ["punch_in", 0.4],
  ["emoji", 0.6],
  ["icon_pop", 0.8],
];
const FAKE_EXTRAS = {
  hook: "The one thing nobody tells you",
  post_caption: "Three habits that changed how I edit, in under a minute. Which one would you try first?",
  hashtags: ["#editing", "#creator", "#shorts"],
};

function fakePlan(): void {
  const { plan, transcript } = useClipStore.getState();
  const words = transcript?.words.length ?? 0;
  if (plan === undefined || words === 0) {
    return;
  }
  const items = FAKE_PLAN_KINDS.map(([kind, at], i) => {
    const word = Math.min(words - 1, Math.floor(at * words));
    // The list reads the kind, the id and the words; the params are a stand-in.
    return {
      id: String(9_000 + i),
      kind,
      anchors: { start: word, end: word + 1 },
      params: { kind, params: { word } },
      confidence: null,
    } as unknown as PlanItem;
  });
  const model: EditPlan = {
    ...plan,
    source: { kind: "model", provider: "deepseek", model: "deepseek-flash" },
    items: [...plan.items, ...items],
  };
  useClipStore.setState({ plan: model, planExtras: FAKE_EXTRAS });
}

declare global {
  interface Window {
    __offcutDev?: DevHooks;
  }
}

/** One moment a clip was ready, for `readySnapshots` (P268). */
export type ReadySnapshot = { clipId: string; plan: EditPlan | null; timeMap: TimeMap; prog48: string };

const readyLog: ReadySnapshot[] = [];

/** The hex SHA-256 of a program sound, copied first (the store's array may be handed to a worker after). */
async function programHash(prog48: Float32Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Float32Array(prog48));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Records the clip each time it becomes ready, or its map, plan or program changes while ready. */
function recordReady(): void {
  useClipStore.subscribe((state, before) => {
    const { status, clipId, plan, timeMap, prog48 } = state;
    if (status !== "ready" || clipId === undefined || timeMap === undefined || prog48 === null) {
      return;
    }
    const same = before.status === "ready" && before.clipId === clipId && before.timeMap === timeMap && before.prog48 === prog48 && before.plan === plan;
    if (same) {
      return;
    }
    void programHash(prog48).then((hash) => {
      readyLog.push({ clipId, plan: plan ?? null, timeMap, prog48: hash });
    });
  });
}

export function installDevHooks(): void {
  const phoneSeed = window.__offcutDev?.phoneSeed;
  recordReady();
  window.__offcutDev = {
    openWordField: (i) => {
      if (i < 0 || i >= (useClipStore.getState().transcript?.words.length ?? 0)) {
        return;
      }
      const ui = useUiStore.getState();
      ui.selectTab("captions");
      ui.editWord(wordAt(i));
    },
    failClip: (code) => {
      // Past the clip machine on purpose: `ready` has no `fail` edge (TS §12.1).
      useClipStore.setState({ status: "failed", failure: { code, stage: "preview", retryable: true } });
    },
    fakeExport: (fraction) => {
      const done = Math.round(Math.min(Math.max(fraction, 0), 1) * FAKE_EXPORT_FRAMES);
      useExportStore.setState({
        status: "rendering",
        done,
        total: FAKE_EXPORT_FRAMES,
        startedAt: Date.now() - FAKE_EXPORT_ELAPSED_MS,
      });
    },
    fakeExportDone: () => {
      useExportStore.setState({
        status: "done",
        summary: { voice_cleaned: true, captions_emphasized: FAKE_EMPHASIZED, visual_moments: FAKE_VISUALS },
        answered: false,
      });
    },
    fakeUpgrade: (placement) => {
      useExportStore.setState(placement === "after_export" ? { upgradeOffer: true, gate: null } : { gate: "upgrade" });
    },
    crash: crashWorker,
    failNextSetScene,
    hangWorker,
    failEncoderAt,
    flags: () => FEATURES,
    fakePlan,
    fakePlanFallback: (why) => {
      useClipStore.setState({ planFallback: why });
    },
    imageCheck,
    exportStages,
    makeShort: (parts) => makeShort(parts, newClipId()),
    startWithoutCuts,
    restoreAllCuts,
    directorOff,
    readySnapshots: () => readyLog,
    appliedCuts: () => useClipStore.getState().cuts?.applied ?? [],
    restoreCut,
    startAsV5,
    videoMirror,
    visionWarm,
    visionDetect,
    visionFrame,
    visionOff,
    visionStored: (clipId) => visionStored(clipId as Parameters<typeof visionStored>[0]),
    visionDump: (clipId, budgetMs) => visionDump(clipId as Parameters<typeof visionDump>[0], budgetMs),
    programSamples: (at) => {
      const { prog48 } = useClipStore.getState();
      return prog48 === null ? [] : at.map((i) => prog48[i] ?? Number.NaN);
    },
    timeMap: () => useClipStore.getState().timeMap ?? null,
    partSound: (file, span, handle, reads) => partSound(file, span, handle, reads, newClipId()),
    sourcePcm16: (file, fromSeconds) => sourcePcm16(file, fromSeconds, newSourceId()),
    startAsCatalog2,
    frameList,
    setGlass,
    brand,
    brandLogo,
    cutOnce,
    cutRoom,
    bakeRoom,
    titleRoom,
    titleState,
    titleStill,
    holdPart,
    letPart,
    roomNow,
    sweepRoom,
    roomShown,
    setPlan,
    holdEnd,
    setSound,
    soundCues: soundCuesNow,
    soundNow,
    importMusic: importOwnMusic,
    addBroll,
    slowAssets,
    importClip: importAsset,
    phoneSeed,
    handFile: async (file) => {
      await importClip(file, "user");
    },
  };
}
