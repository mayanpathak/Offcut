// The faults a development build can cause on purpose (v4implementation
// D-155, G 14.5, Prompt 124): a worker that crashes, one that hangs, and a
// scene that fails to build once. Only `ui/dev-hooks.ts` calls these, and a
// production build has neither it nor the workers' halves (rpc-worker.ts).

import { setAiPlanSwitch, setEnhanceDefault } from "../persistence/prefs-repo";
import { setPlanSwitch } from "../state/plan-store";
// V6.3 (F-10): the cuts path off; every cut restored.
import { useClipStore } from "../state/clip-store";
import { setCutsOff } from "../state/plan-store";
// V6.4 (DC-24, P267): the long job ends at transcribed on the flags build.
import { setDirectorOff } from "../state/plan-store";
// V6.6b (P296): the next clip asks for catalog 2.
import { setCatalog2 } from "../state/plan-store";
// V6.6b (P315, D-686): the end hold.
import { setHoldEnd } from "../state/plan-store";
import { update } from "./review-update";
import { withGlass } from "./look-defaults";
// V6.10 (P539): the brand set without a screen.
import { type BrandKit, useBrandStore } from "../state/brand-store";
import { pool, whenFree } from "../workers/pool";
import type { ExportStageTimes, ImageCheckResult, VideoMirror, WorkerKind } from "../workers/protocol";
// V6.4 (P245): the long path's sound on any file, for `opus-audio.spec.ts`.
import type { ClipId, DurMs, SourceInfo, SourceSpan } from "../gen/domain";
import * as opfs from "../persistence/opfs";
import type { SourceId } from "../workers/protocol";
// V6.5 (P275): the vision worker, for `vision-framing.spec.ts`.
import faceModel from "../config/models/face.json";
import type { FaceBox } from "../gen/domain";
// V6.5 (P276): the pass over the clip on screen.
import { WorkerCallError } from "../workers/pool";
import type { FramedClip } from "../workers/protocol";
// V6.5 (P278): the product's own pass, held back.
import { readsOf, setVisionOff } from "./frame-clip";
import * as clipsRepo from "../persistence/clips-repo";
import type { DumpedClip } from "../workers/protocol";
import type { FrameKey } from "../gen/domain";
import * as frameStore from "../persistence/frame-store";
// V6.7 (P342, D-726): the open clip's sound, set by hand until the defaults and the suggestion (B4).
import { DEV_HOOKS } from "../config/env";
import { FEATURES } from "../config/features";
import type { Sound } from "../gen/domain";
// V6.7 (P345): the cues the development hook reads.
import type { SoundCue } from "../gen/domain";
// V6.7 (P343, D-758): the change of the sound swaps the preview's mix.
import { stereoSettled } from "./control-preview-sound";
// V6.7 (P350): the open clip's sound, suggestion and bed (`soundNow`).
import type { MusicSuggestion, SoundBed } from "../gen/domain";
import { soundAsPlayed, soundBedOf, suggestionOf } from "./sound-defaults";
// V6.7 (P352, TE-55): your own file, imported as the Music row's list imports it (P353).
import { importMusic, type OwnImport } from "./import-music";
// V6.8 (P391): a B-roll put in the open clip by hand.
import type { AssetRef, Broll, BrollFit, WordIdx } from "../gen/domain";

/** Worker `kind` throws where nothing catches it: the page sees its crash (D-153). */
export function crashWorker(kind: WorkerKind): void {
  pool[kind].notify("devCrash", {});
}

/** Worker `kind` stops answering: a cancel then restarts it after 2 s (D-152). */
export function hangWorker(kind: WorkerKind): void {
  pool[kind].notify("devHang", {});
}

/** An export's video encoder fails at `frame`, on the next `times` attempts (v5implementation D-218). */
export function failEncoderAt(frame: number, times: number): void {
  pool.render.notify("devFailEncoder", { at: frame, times });
}

/** The render worker's next `setScene` fails: a review change then fails as one can (D-190). */
export function failNextSetScene(): void {
  pool.render.notify("devFailNext", { method: "setScene" });
}

/**
 * V6.2 (TE-30, v6.2implementation D-474): the render worker draws the frame of
 * the `image_basic` golden and reads it back, for `image-parity.spec.ts`.
 */
/** V6.2 (P209, DC-16): the main video at `at`, for `enhance-panel.spec.ts`; `null` before a scene. */
export async function videoMirror(at: number): Promise<VideoMirror | null> {
  const result = await whenFree(() => pool.render.videoMirror({ atMs: at }));
  if (result !== null && "cancelled" in result) {
    throw new Error("the video mirror was cancelled");
  }
  return result;
}

/**
 * V6.2 (P209, DC-16): the next clip is made as V5 made it: `Enhance::v5()`
 * as its start and the AI plan switch off, for `flags-identity.spec.ts`.
 * V6.3 (F-10 A, DC-22): and the whole cuts path off.
 */
export async function startAsV5(): Promise<void> {
  setCutsOff(true);
  setPlanSwitch(false);
  await setAiPlanSwitch(false);
  await setEnhanceDefault({ voice: "clean", motion: false });
}

/**
 * V6.6b (P296, v6.6bimplementation §15.1): the next clip asks the API for
 * catalog 2, as a build without `finished_look` does, and so gets the fake's
 * catalog-2 plan: `look-identity.spec.ts`. Nothing else of the build changes.
 * V6.6b (P313): and it starts with `Look::none()`, as such a build's clip does
 * (`startLook`): the identity proof's clip uses nothing of the release
 * (§15.1 (3)).
 */
export function startAsCatalog2(): Promise<void> {
  setCatalog2(true);
  return Promise.resolve();
}

/**
 * V6.6b (P315, D-686): every map built from now on this page ends in the end
 * card's hold (`END_CARD_DUR`), its program in silence: the hold is proven in
 * the preview and the export before any plan can ask for one (P316).
 */
export function holdEnd(): Promise<void> {
  setHoldEnd(true);
  return Promise.resolve();
}

/**
 * V6.7 (P342, D-726): the open clip's `Sound`, as one review change: an
 * explicit `TrackRef::Library` until B4 brings the defaults and the
 * suggestion. It exists in development and e2e builds only, and refuses on a
 * build without the `music` flag, which writes nothing of the sound (D-726).
 */
export function setSound(sound: Sound): Promise<void> {
  if (!DEV_HOOKS || !FEATURES.music) {
    return Promise.reject(new Error("setSound: this build has no development hooks or no music flag (D-726)"));
  }
  return update((edit) => ({ ...edit, sound }), "scene", null).then(stereoSettled);
}

/** V6.7 (P345, TE-52): the open scene's sound cues as the render worker gives them; refused without development hooks or `music`. */
export async function soundCuesNow(): Promise<SoundCue[]> {
  if (!DEV_HOOKS || !FEATURES.music) {
    throw new Error("soundCues: this build has no development hooks or no music flag (D-726)");
  }
  const cues = await whenFree(() => pool.render.soundCues());
  if (!Array.isArray(cues)) {
    throw new Error("the read of the sound cues was cancelled");
  }
  return cues;
}

/**
 * V6.7 (P350, D-751, D-753, D-763): the open clip's sound as stored, its
 * suggestion, the sound as played (the suggestion's first track for no
 * track) and its source's bed, for `sound-plan.spec.ts`. Refused without
 * development hooks or `music`.
 */
export async function soundNow(): Promise<{ stored: Sound | undefined; suggestion: MusicSuggestion | undefined; played: Sound | undefined; bed: SoundBed }> {
  const { clipId, edit } = useClipStore.getState();
  if (!DEV_HOOKS || !FEATURES.music || clipId === undefined) {
    throw new Error("soundNow: this build has no development hooks or no music flag, or no clip is open (D-726)");
  }
  const record = await clipsRepo.get(clipId).catch(() => undefined);
  return {
    stored: edit.sound,
    suggestion: await suggestionOf(clipId),
    played: edit.sound === undefined ? undefined : await soundAsPlayed(clipId, edit.sound),
    bed: soundBedOf(record),
  };
}

/**
 * V6.7 (P352, TE-55, D-761): `file` imported as your own music, as the Music
 * row's list imports it (P353): for TE-55 and `sound-panel.spec.ts`. Refused
 * without development hooks or `music`.
 */
export function importOwnMusic(file: Blob): Promise<OwnImport | undefined> {
  if (!DEV_HOOKS || !FEATURES.music) {
    return Promise.reject(new Error("importMusic: this build has no development hooks or no music flag (D-726)"));
  }
  return importMusic(file);
}

/** 16 lower-case hex digits, as every id of a B-roll and of an item is (D-853). */
function hexId(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** `file` stored as an item of its own, as it is, and what it is. */
async function storedAsset(file: Blob): Promise<AssetRef> {
  const id = hexId();
  await opfs.writePoster(opfs.paths.assetSource(id), file);
  const asset = await whenFree(() => pool.render.devDescribeAsset({ id, picture: file.type.startsWith("image/") }));
  if ("cancelled" in asset) {
    throw new Error("addBroll: the read of the file was cancelled");
  }
  return asset;
}

/**
 * V6.8 (P391): `file` shown over `words` of the open clip, as a B-roll of the
 * person's, through the ordinary edit path: it is saved, and undo takes it
 * back. `from`: where in the file it begins. A string is the id of a file that
 * a B-roll of this clip shows already. Refused without development hooks or
 * `layers`.
 */
export async function addBroll(file: Blob | string, words: { start: WordIdx; end: WordIdx }, fit: BrollFit = "cover", from?: AssetRef["start"]): Promise<Broll> {
  if (!DEV_HOOKS || !FEATURES.layers) {
    throw new Error("addBroll: this build has no development hooks or no layers flag (D-840)");
  }
  const asset = typeof file === "string" ? useClipStore.getState().edit.broll?.find((b) => b.asset.id === file)?.asset : await storedAsset(file);
  if (asset === undefined) {
    throw new Error("addBroll: no B-roll of this clip shows that file");
  }
  const row: Broll = { id: hexId(), at: { kind: "words", ...words }, asset: { ...asset, ...(from !== undefined && { start: from }) }, fit, by: "person" };
  await update((edit) => ({ ...edit, broll: [...(edit.broll ?? []), row] }), "scene", null);
  return row;
}

/** V6.8 (P394): opening a B-roll's file takes `ms` longer from now on, as on a slow disk; 0 ends it. */
export async function slowAssets(ms: number): Promise<void> {
  await whenFree(() => pool.render.devSlowAssets({ ms }));
}

/** V6.6b (P296, §15.1): the display list of the frame at `at` ms as it is drawn; `null` before a scene. */
export async function frameList(at: number): Promise<unknown> {
  const result = await whenFree(() => pool.render.devFrameList({ atMs: at }));
  if (result !== null && typeof result === "object" && "cancelled" in result) {
    throw new Error("the read of the frame's display list was cancelled");
  }
  return result;
}

/**
 * V6.6b (P304, D-673): the open clip's glass on or off, as one review change
 * of the scene. No control sets a clip's look before the progress bar's
 * switch (P313), and a new clip does not take the look's defaults yet: this
 * is how `look-cards.spec.ts` and the review pages' exports draw a card on
 * glass. A build without `finished_look` draws none of it whatever is set
 * (`look-defaults.ts`).
 */
export function setGlass(on: boolean): Promise<void> {
  return update((edit) => withGlass(edit, on), "scene", null);
}

/**
 * V6.10 (P539, P545): the brand of this tab, as the form sets it (`null` for none), without the record of the
 * device. Resolves when the open clip shows it; a short of the background takes it at its own moment.
 */
export async function brand(kit: BrandKit | null): Promise<void> {
  const { applyBrand, brandSettled } = await import("./apply-brand");
  useBrandStore.setState({ kit, notDrawn: false });
  applyBrand("left");
  await brandSettled();
}

/** V6.10 (P542): `file`, a PNG as a kit's logo is stored, put on the device as it is; its name there and its size, for `brand`. */
export async function brandLogo(file: Blob): Promise<{ sha16: string; w: number; h: number }> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  const sha16 = Array.from(hash.subarray(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("");
  await opfs.writePoster(opfs.brandLogoPath(sha16), file);
  const picture = await createImageBitmap(file);
  const size = { w: picture.width, h: picture.height };
  picture.close();
  return { sha16, ...size };
}

/** V6.3 (D-515, P231): the stage times of the last export, or `null`; local only, for the checkpoints. */
export async function exportStages(): Promise<ExportStageTimes | null> {
  const result = await pool.render.devExportStages();
  if (result !== null && "cancelled" in result) {
    throw new Error("the read of the export's stage times was cancelled");
  }
  return result;
}

/**
 * V6.3 (F-10 A, DC-22): the next clip takes the whole cuts path off, as V6.2
 * made it, and keeps Enhance's defaults: `flags-identity.spec.ts` case 2.
 */
export function startWithoutCuts(): Promise<void> {
  setCutsOff(true);
  return Promise.resolve();
}

/**
 * V6.5 (P278): clips of this tab are prepared, opened and read without their
 * vision pass and without their stored path, even with `vision` on and across
 * reloads (the key is the session's): a run to compare a framed run with, in
 * the same build (`vision-framing.spec.ts`).
 */
export function visionOff(): Promise<void> {
  setVisionOff();
  return Promise.resolve();
}

/**
 * V6.5 (P278): what the device holds of a clip's path (`frame.json`; `null`
 * when it has none) and the keys the scene on screen was built with (`[]`
 * for none). `clipId`: another clip's file, a short's; absent, the clip on
 * screen.
 */
export async function visionStored(clipId?: ClipId): Promise<{ stored: frameStore.StoredFrame | null; scene: FrameKey[] }> {
  const open = useClipStore.getState();
  const id = clipId ?? open.clipId;
  const stored = id === undefined ? undefined : await frameStore.read(id);
  return { stored: stored ?? null, scene: id === open.clipId ? [...(open.frame ?? [])] : [] };
}

/**
 * V6.5 (P280a; P281's tables, TE-39): the vision pass over a stored clip or
 * prepared short, inside `budgetMs`, with the samples its path was built from
 * (numbers only). Nothing is stored and no scene is touched. `{ refused }`
 * when the worker is busy or the clip has no record.
 */
export async function visionDump(clipId: ClipId, budgetMs: number): Promise<DumpedClip | { refused: string }> {
  const record = await clipsRepo.get(clipId).catch(() => undefined);
  if (record === undefined) {
    return { refused: "NoRecord" };
  }
  const short = record.short;
  const media = { clipInfo: record.clipInfo, ...(short !== undefined && { short: { assembly: short.assembly, partFiles: short.partFiles } }) };
  const { files, joins } = readsOf(clipId, media);
  try {
    const result = await pool.vision.dumpClip({ files, clipInfo: record.clipInfo, joins, budgetMs });
    if ("cancelled" in result) {
      return { refused: "Cancelled" };
    }
    return result;
  } catch (error) {
    if (error instanceof WorkerCallError && error.failure.detail === "Busy") {
      return { refused: "Busy" };
    }
    throw error;
  }
}

/**
 * V6.4 (DC-24, P267): long jobs of this tab end at `transcribed`, as V6.1's
 * did, even with `director` on and across reloads (the key is the session's):
 * `route-long.spec.ts` and `long-resume.spec.ts` on the flags build.
 */
export function directorOff(): Promise<void> {
  setDirectorOff();
  return Promise.resolve();
}

/**
 * V6.3 (F-10, P238's case 3): every cut the map applied is restored, as one
 * review change: the edit's `cut_restores` holds every key, sorted (D-541).
 * The map is built again from that edit by the review's rebuild (D-516,
 * P236), which gives the identity.
 */
export async function restoreAllCuts(): Promise<void> {
  const keys = [...(useClipStore.getState().cuts?.applied ?? [])].map((cut) => cut.key).sort();
  if (keys.length === 0) {
    return;
  }
  await update((edit) => ({ ...edit, cut_restores: [...new Set([...(edit.cut_restores ?? []), ...keys])].sort() }), "scene", null);
}

export async function imageCheck(): Promise<ImageCheckResult> {
  const result = await pool.render.devImageCheck();
  if ("cancelled" in result) {
    throw new Error("the image check was cancelled");
  }
  return result;
}

// --- V6.4 (P245, D-565, D-566): the long path's sound on any file, for `opus-audio.spec.ts` ---

/** The `SourceInfo` of `file`, read in place by the media worker. */
async function describedSource(file: File): Promise<SourceInfo> {
  const described = await pool.media.sourceInfo({ file });
  if ("cancelled" in described || !("info" in described) || described.info === null) {
    throw new Error("sourceSound: the file is not a source");
  }
  return described.info;
}

/**
 * `span` of `file`, widened by `handle`, copied by `remux_range` into part 0
 * of `clipId` (as a short's part is, `prepare-short.ts`), then each of `reads` (ranges on the source's
 * clock) read back through `partAudio`: mono 48 kHz, `(toMs − fromMs) × 48`
 * samples each, sample 0 at `fromMs`.
 */
export async function partSound(
  file: File,
  span: SourceSpan,
  handle: DurMs,
  reads: readonly { fromMs: number; toMs: number }[],
  clipId: ClipId,
): Promise<{ startsAt: number; pcm48: Float32Array[] }> {
  const info = await describedSource(file);
  const copied = await pool.media.remuxRange({ file, span, handle, clipId, part: 0 });
  if ("cancelled" in copied) {
    throw new Error("partSound: the copy was cancelled");
  }
  if ("failed" in copied) {
    throw new Error(`partSound: ${copied.failed} ${copied.detail}`);
  }
  const read = await pool.media.partAudio({
    info,
    reads: reads.map((r) => ({ path: copied.file.path, startsAt: copied.file.starts_at, fromMs: r.fromMs, toMs: r.toMs })),
  });
  if ("cancelled" in read) {
    throw new Error("partSound: the read was cancelled");
  }
  if (!("pcm48" in read)) {
    throw new Error(`partSound: ${read.failed} ${read.detail}`);
  }
  return { startsAt: copied.file.starts_at, pcm48: read.pcm48 };
}

/**
 * `file`'s sound written as a source's `pcm16.f32` (`writeWholePcm16`) from
 * `fromSeconds` on, as a resumed long import writes it, and read back: the
 * whole file (zeros before `fromSeconds`), the level the worker measured,
 * and the source's duration.
 */
export async function sourcePcm16(
  file: File,
  fromSeconds: number,
  sourceId: SourceId,
): Promise<{ pcm16: Float32Array; levelP95: number; durationMs: number }> {
  const info = await describedSource(file);
  const written = await pool.media.extractSourcePcm16({ sourceId, file, info, fromSeconds });
  if ("cancelled" in written) {
    throw new Error("sourcePcm16: cancelled");
  }
  if ("failed" in written) {
    throw new Error(`sourcePcm16: ${written.failed} ${written.detail}`);
  }
  const stored = await (await opfs.fileHandle(opfs.paths.sourcePcm16(sourceId), { create: false })).getFile();
  return { pcm16: new Float32Array(await stored.arrayBuffer()), levelP95: written.levelP95, durationMs: info.duration };
}

/**
 * V6.5 (P275): the vision worker warmed with the build's face model. `sha256`, when given, stands
 * in for the manifest's digest: a model whose bytes are not the manifest's, which must be refused.
 */
export async function visionWarm(sha256?: string): Promise<{ ready: boolean; fetched: boolean }> {
  const { modelId, path, bytes } = faceModel;
  const result = await pool.vision.warm({ model: { modelId, path, bytes, sha256: sha256 ?? faceModel.sha256 } });
  if ("cancelled" in result) {
    throw new Error("the vision warm-up was cancelled");
  }
  return result;
}

/** V6.5 (P275): the faces the vision worker finds in one picture (the worker closes its copy). */
export async function visionDetect(picture: ImageBitmap): Promise<FaceBox[]> {
  const result = await pool.vision.detect({ picture });
  if ("cancelled" in result) {
    throw new Error("the detection was cancelled");
  }
  return result.faces;
}

/**
 * V6.5 (P276): the vision pass over the clip on screen, its one source file whole, as the pipeline
 * will ask for it (P278). A second pass asked for while one runs is refused by the worker, which
 * takes one job at a time: that refusal is given back as a value.
 */
export async function visionFrame(budgetMs: number): Promise<FramedClip | { refused: string }> {
  const { clipId, clipInfo } = useClipStore.getState();
  if (clipId === undefined || clipInfo === undefined) {
    throw new Error("visionFrame: no clip");
  }
  const files = [{ path: opfs.paths.clipSource(clipId), startsAt: 0, fromMs: 0, toMs: clipInfo.duration, at: 0 }];
  try {
    const result = await pool.vision.frameClip({ files, clipInfo, joins: [], budgetMs });
    if ("cancelled" in result) {
      throw new Error("visionFrame: cancelled");
    }
    return result;
  } catch (error) {
    if (error instanceof WorkerCallError && error.failure.detail === "Busy") {
      return { refused: "Busy" };
    }
    throw error;
  }
}

// V6.11 (P569): the cutout tool on one picture, before any job of the bake is built.
import cutout from "../config/models/cutout.json";
import { type Opened, reloadPreview } from "./control-preview";
import { heldWhile } from "./one-heavy-thing";
// V6.11 (P577): the record of a new background, and the finished files' facts.
import * as roomFiles from "../persistence/room-files";
import * as entitlementRepo from "../persistence/entitlement-repo";
import { setToken } from "../state/entitlement-store";
import * as shortsRepo from "../persistence/shorts-repo";
import { setBake, useBackgroundStore } from "../state/background-store";
import { useShortsStore } from "../state/shorts-store";
import type { WallRef } from "../persistence/room-files";
import { bakedClipInfo, bakedParts, wholePart } from "../workers/render/baked";
import { type BakeAnswer, type BakeFailure, type BakePart, type BakeProgress, type BakeResult, type CutFiles, type Cutter, type Light, makeBakeWorker, type Place, runBake, type TitleAsk, type TitleMade, type Tool, type WallAsk } from "../workers/bake/bake-protocol";
import { MARGIN_MS, TITLE_MS, titleSeconds } from "./title-seconds";
import type { DevCut, DevCutAnswer } from "../workers/bake/bake.worker";

/** The cutout tool of `cutter`, as `cutout.json` names it; `fake`: its stand-in. */
export function toolOf(cutter: Cutter, fake = false): Tool {
  const { path, bytes, sha256 } = cutout[cutter];
  return { url: `/${path}`, bytes, sha256, ...(fake ? { fake: true } : {}) };
}

/**
 * `times` cuts of one picture in a bake worker of its own: the last cutout, each cut's time and the bytes that came
 * in; or why there is none. `sha256` stands in for the manifest's; `loseAt`: the graphics device is destroyed before that cut.
 */
export async function cutOnce(
  picture: Blob,
  cutter: Cutter,
  o: { times?: number; fake?: boolean; sha256?: string; loseAt?: number } = {},
): Promise<{ png: Blob; ms: number[]; downloaded: number } | { failed: BakeFailure }> {
  const bitmap = await createImageBitmap(picture);
  const tool = { ...toolOf(cutter, o.fake), ...(o.sha256 === undefined ? {} : { sha256: o.sha256 }) };
  const worker = makeBakeWorker();
  let downloaded = 0;
  return new Promise((resolve) => {
    const end = (result: { png: Blob; ms: number[]; downloaded: number } | { failed: BakeFailure }): void => {
      worker.terminate();
      resolve(result);
    };
    worker.onerror = () => end({ failed: "failed" });
    worker.onmessage = ({ data }: MessageEvent<BakeAnswer | DevCutAnswer>) => {
      if (data.type === "progress") {
        downloaded = data.done;
      } else if (data.type === "devCut") {
        end({ png: data.png, ms: data.ms, downloaded });
      } else if (data.type === "failed") {
        end({ failed: data.why });
      }
    };
    const ask: DevCut = { type: "devCut", tool, cutter, picture: bitmap, times: o.times ?? 1, ...(o.loseAt === undefined ? {} : { loseAt: o.loseAt }) };
    worker.postMessage(ask, [bitmap]);
  });
}

/** The files a clip or a short is made of, as the bake reads them. */
async function bakeParts(clipId: ClipId): Promise<BakePart[]> {
  const record = await clipsRepo.get(clipId);
  if (record === undefined) {
    throw new Error("no such clip");
  }
  const { video_codec_string: codec, display_width: width, display_height: height, rotation } = record.clipInfo;
  const files = record.short?.partFiles.map(({ path }) => path) ?? [opfs.paths.clipSource(clipId)];
  return files.map((path) => ({ path, codec, width, height, rotation }));
}

type RoomRun = { result: BakeResult | { failed: BakeFailure }; ms: number; last: BakeProgress | undefined };

/** One job on a clip's own files, the preview closed for it, or `isClosed` already; its caller opens it again. `cancelAt`: a cancel once so many pictures of `stage` are done. */
async function roomJob(ask: Parameters<typeof runBake>[0], o: { stage: BakeProgress["stage"]; cancelAt?: number; signal?: AbortSignal; isClosed?: true; onCut?: (cut: CutFiles) => Promise<boolean> }): Promise<RoomRun> {
  // A preview that was just opened still draws, and would refuse the close: the original would stay locked.
  const close = () => whenFree(() => pool.render.closeSession());
  // V6.11 (P578): on a busy computer its first drawings take longer than `whenFree` waits.
  if (o.isClosed !== true) {
    await close().catch(close).catch(close);
  }
  const stop = new AbortController();
  o.signal?.addEventListener("abort", () => stop.abort());
  const began = performance.now();
  let last: BakeProgress | undefined;
  const result = await runBake(ask, {
    signal: stop.signal,
    ...(o.onCut === undefined ? {} : { onCut: o.onCut }),
    onProgress: (progress) => {
      last = progress;
      const { bake } = useBackgroundStore.getState();
      if (bake !== null && progress.stage !== "download") {
        setBake({ ...bake, stage: progress.stage, done: progress.done, total: progress.total });
      }
      if (progress.stage === o.stage && progress.done >= (o.cancelAt ?? Infinity)) {
        stop.abort();
      }
    },
  });
  return { result, ms: performance.now() - began, last };
}

/** V6.11 (P573): the cut of a clip or a short, alone: its files under `room/`, which no record names, so the next sweep may take them. */
export async function cutRoom(o: { clipId: ClipId; cutter: Cutter; fake?: boolean; cancelAt?: number }): Promise<RoomRun> {
  const { clipId, cutter } = o;
  const parts = await bakeParts(clipId);
  return roomJob({ job: "cut", tool: toolOf(cutter, o.fake), parts, cuts: parts.map(() => []), cutter, intoCut: opfs.paths.roomCut(clipId, cutter) }, { stage: "cut", ...o }).finally(reloadPreview);
}

type BakeRoom = { clipId: ClipId; wall: Blob; area: WallAsk["area"]; place: Place; cutter: Cutter; ref?: WallRef; light?: Light; fake?: boolean; cancelAt?: number; titled?: boolean };

/**
 * V6.11 (P576, P577): a new background for a clip or a short, whole: the cut that the record holds or a new one, the
 * drawing, and the record at the end; inside `heldWhile` (P585), which opens the short again. The only way to one until
 * the panel's "Apply" (P586). `cancelAt`: a cancel once so many pictures are drawn.
 */
export async function bakeRoom(o: BakeRoom): Promise<(RoomRun & { opened?: Opened }) | "busy" | "cancelled"> {
  const run = await heldWhile(o.clipId, (signal) => bakeHeld(o, signal));
  if (typeof run === "string") {
    return run;
  }
  if (run.opened !== "held") {
    await roomFiles.sweepRoom(o.clipId);
  }
  return { ...run.done, opened: run.opened };
}

let part: FileSystemWritableFileStream | undefined;
/** V6.11 (P585): holds the first file of a short as another tab would, as soon as nothing else does. Nothing is written to it. */
export async function holdPart(clipId: ClipId): Promise<void> {
  const [first] = await bakeParts(clipId);
  const file = await opfs.fileHandle(first?.path ?? "", { create: false });
  while (part === undefined) {
    part = await file.createWritable({ keepExistingData: true }).catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
export async function letPart(): Promise<void> {
  await part?.abort();
  part = undefined;
}

async function bakeHeld({ clipId, cutter, place, light, ...o }: BakeRoom, signal: AbortSignal): Promise<RoomRun> {
  const record = await clipsRepo.get(clipId);
  if (record === undefined) {
    throw new Error("no such clip");
  }
  const cut = (await roomFiles.readRoom(clipId))?.cuts?.[cutter];
  const id = roomFiles.newRoomId();
  const [parts, ask] = [await bakeParts(clipId), await titleAsk(clipId, "background")];
  const run = await roomJob(
    {
      job: "apply",
      tool: toolOf(cutter, o.fake),
      parts,
      cuts: parts.map(() => []),
      cutter,
      wall: { picture: o.wall, area: o.area },
      place,
      intoCut: opfs.paths.roomCut(clipId, cutter),
      into: opfs.paths.roomBake(clipId, id),
      ...(cut === undefined ? {} : { cut }),
      ...(light === undefined ? {} : { light }),
      ...(o.titled === true && ask !== null ? { title: ask } : {}),
    },
    { stage: "compose", signal, isClosed: true, onCut: (made) => roomFiles.changeRoom(clipId, (room) => roomFiles.withCut(room, made)), ...o },
  );
  const made = run.result;
  if ("job" in made && made.job === "apply") {
    const media = record.short ?? wholePart(record.clipInfo, opfs.paths.clipSource(clipId));
    const { sizes, bytes, codec } = made;
    const background = { id, on: true, wall: o.ref ?? { kind: "ready" as const, name: "shelf" as const }, place, cutter, sizes, bytes, light: made.light };
    // The record last (D-1178): what it does not name is swept behind this.
    const isKept = await roomFiles.changeRoom(clipId, (room) =>
      roomFiles.withBackground(room, { ...background, clipInfo: bakedClipInfo(record.clipInfo, codec), partFiles: bakedParts(media, made.paths).partFiles }),
    );
    await keepTitle(clipId, "background", isKept ? made.title : undefined);
    if (!isKept) {
      await opfs.remove(opfs.paths.roomBake(clipId, id));
    }
    const row = useShortsStore.getState().rows.find((short) => short.clipId === clipId);
    if (row !== undefined) {
      await shortsRepo.markPosterStale(row.sourceId, row.shortId);
    }
  }
  return run;
}

/** The open short's title, in the seconds of its files. */
async function titleAsk(clipId: ClipId, over: "own" | "background"): Promise<TitleAsk | null> {
  const [record, { timeMap }] = [await clipsRepo.get(clipId), useClipStore.getState()];
  return record === undefined || timeMap === undefined
    ? null
    : titleSeconds({ timeMap, shownMs: TITLE_MS, marginMs: MARGIN_MS[over], media: record.short ?? wholePart(record.clipInfo, opfs.paths.clipSource(clipId)) });
}

/** V6.11 (P600c): where the open short's title stands. `devRefuse`: from the next scene on the device refuses the pass. And the still for Free (P600b). */
export const titleState = (devRefuse = false): Promise<unknown> => pool.render.titleState({ devRefuse });
export const titleStill = async (clipId: ClipId, at: number): Promise<unknown> => pool.render.titleStill({ at: at as Parameters<typeof pool.render.titleStill>[0]["at"], behind: (await roomFiles.readRoom(clipId))?.titles?.own ?? { path: "", spans: [], grid: { w: 0, h: 0, at: [] } } });
/** V6.11 (P597): the title's cutouts on the own room, beside the paused preview, and their record. */
export async function titleRoom({ clipId, cutter, fake }: { clipId: ClipId; cutter: Cutter; fake?: boolean }): Promise<RoomRun> {
  const [parts, ask] = [await bakeParts(clipId), await titleAsk(clipId, "own")];
  const run = await roomJob({ job: "title", tool: toolOf(cutter, fake), from: { room: "own", parts, cuts: parts.map(() => []), cutter }, ask: ask ?? { spans: [], moments: [] }, into: opfs.paths.roomTitle(clipId, roomFiles.newRoomId()) }, { stage: "title", isClosed: true });
  await keepTitle(clipId, "own", "job" in run.result && run.result.job === "title" ? run.result.title : undefined);
  return reloadPreview().then(() => run);
}
async function keepTitle(clipId: ClipId, over: "own" | "background", made?: TitleMade): Promise<void> {
  if (made !== undefined && !("none" in made)) {
    await roomFiles.changeRoom(clipId, (room) => roomFiles.withTitle(room, over, { on: true, ...made }));
  }
}

/** V6.11 (P578b): this device's plan from the next opening on, by a token made for the test: Creator, Free, run out, or of a month that is over. */
export async function setPlan(token: string): Promise<void> {
  await entitlementRepo.put(token);
  setToken(token);
}

/** V6.11 (P578): what the open clip shows, the backgrounds that could not be opened, and (P578b) how many videos of batches went out without theirs. */
export const roomShown = () => ({ shown: useBackgroundStore.getState().shown, broken: [...useBackgroundStore.getState().broken], lost: useBackgroundStore.getState().roomsLost, paces: useBackgroundStore.getState().paces });

/** V6.11 (P577): what the record says of a clip's new background, and the sweep as an opening runs it. */
export const roomNow = (clipId: ClipId): ReturnType<typeof roomFiles.readRoom> => roomFiles.readRoom(clipId);
export const sweepRoom = (clipId: ClipId): ReturnType<typeof roomFiles.sweepRoom> => roomFiles.sweepRoom(clipId);
