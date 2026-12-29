// The export of the render worker (TS §21, v2implementation §16.8): the
// profile from the token, the scene and a canvas at its size, the loop, the
// file moved to its place, and the tidying after. Moved from
// `render.worker.ts` (v4implementation D-150). The worker's state reaches it
// through one argument, `WorkerState`; this file never imports the worker.

import type {
  ChangeSummary,
  ClipInfo,
  DetectedEvent,
  DurMs,
  EditPlan,
  EditState,
  ExportId,
  ExportProfile,
  Prosody,
  TimeMap,
  Transcript,
} from "../../gen/domain";
// V6.5 (P277, D-633): the keys of a clip's path.
import type { FrameKey } from "../../gen/domain";
import { move, paths } from "../../persistence/opfs";
import type { RenderApi, RenderSession } from "../../wasm/load-render";
import type { FailureStage, StageTiming } from "../protocol";
// V6.3 (P229b, DC-5): the applied cuts a scene keeps beside its map.
import type { AppliedCut } from "../protocol";
// V6.3 (P231, D-515): the export's stage times, local only.
import type { ExportStageTimes } from "../protocol";
// V6.3 (P230): where the frames are read from.
import type { PartDemuxer } from "../../wasm/load-render";
import type { Join } from "./source-position";
import type { SourceMediaReader } from "./video-source";
// V6.11 (P578).
import type { ExportedBrolls } from "../protocol";
import type { Baked, Owed } from "./baked";
import { CANCELLED, type JobContext, WorkerFailure } from "../rpc-worker";
import { runExport } from "./export-loop";
import { OpfsSink } from "./opfs-sink";
import { previewProfile } from "./preview-job";
import type { VideoSource } from "./video-source";
// V6.8 (P391, D-838): the frames of the B-roll on screen.
import type { AssetFeed } from "./asset-feed";
// V6.8 (P392): what the loop is given while the scene has a B-roll.
import { forExport, missingBrolls } from "./with-assets";
// V6.10 (P542, D-1117, D-1127): the person's logo.
import { giveLogo, missingLogo } from "./brand-logo";
// V6.11 (P600c, D-1202): the opening title behind the person.
import { afterGivenAgain, giveAgain, matteInExport, settleBehind, titleBroke, titleInFront } from "./with-matte";

export type Exported = { opfsPath: string; summary: ChangeSummary; stageTimings: StageTiming[] };

/** V6.3 (D-515, P231): the stage times of the last export this worker encoded; local only (`devExportStages`). */
let lastStages: ExportStageTimes | null = null;

/** V6.3 (D-515): what `devExportStages` answers. */
export function lastExportStages(): ExportStageTimes | null {
  return lastStages;
}

// The clip that is open, from `openSession` to `closeSession` (TS §14.3).
export type Session = {
  api: RenderApi;
  session: RenderSession;
  /** The clip's file. The session reads the video samples through it. */
  handle: FileSystemSyncAccessHandle;
  clipInfo: ClipInfo;
  source: VideoSource;
  /** What `detect` last found the clip's events in, and the events (D-146). */
  detection?: { transcript: Transcript; prosody: Prosody; events: DetectedEvent[] };
  /** The preview draws at 360 x 640 for the rest of this clip (D-149). */
  downscaled?: boolean;
  /** V6.3 (§12.3, P230): where every source of this clip reads its frames (`source-position.ts`). */
  media: SourceMediaReader;
  /** V6.3 (D-514): the scene's joins as the recording sees them, made again at every `setScene`. */
  joins: Join[];
  /** V6.3 (P230): a short's other part files, open, by path; their handles are closed with the session. */
  parts: Map<string, { demuxer: PartDemuxer; handle: FileSystemSyncAccessHandle }>;
  /** V6.11 (P578, D-1174): the new background that is open in place of the recording; or why the own room is, although one is on. */
  baked?: Baked;
  owed?: Owed;
};

/** What the scene was last built from, without its profile: the export switches to it and back. */
export type SceneState = {
  transcript: Transcript;
  plan: EditPlan;
  edit: EditState;
  timeMap: TimeMap;
  /** V6.3 (P223, DC-5): what `buildTimeMap` applied for `timeMap`; absent for a V5 scene. */
  appliedCuts?: AppliedCut[];
  /** V6.5 (P277, D-633): the keys of the clip's path; absent when it has none. The export's scene is built from the same keys as the preview's. */
  frame?: FrameKey[];
  /** V6.7 part T (P361, F3): under the look, the share of the source's height shown (`text-store.ts`); absent for none. */
  textTop?: number;
};

/** The render worker's state as its job files see it. `render.worker.ts` owns it. */
export type WorkerState = {
  /** The open session; a failure when there is none. */
  opened(): Session;
  /** The open session, if there is one. */
  open(): Session | undefined;
  scene(): SceneState | undefined;
  /** The canvas of the page's player, once it is attached. */
  previewCanvas(): OffscreenCanvas | undefined;
  /** Closes every decoded frame; whether none was left open (D-45). */
  closeFrames(state: Session): boolean;
  /** What was thrown, as the failure a handler throws. */
  staged(thrown: unknown, stage: FailureStage): WorkerFailure;
  /** The profile of a verified token: only the worker file reads the keys (INV-9, D-27 c). */
  exportProfile(entitlementToken: string): ExportProfile;
  /** V6.8 (P391, D-838): the B-roll's frames; absent on a build without `layers`. */
  feed?: AssetFeed;
  /** V6.8 (P391, plan §6.4): how many of the worker's calls have not ended; with `feed`. */
  running?(): number;
  /** V6.11 (P600c, D-1202): the opening title in front from here on, in the scene that is kept and in the session at once, at `profile`. */
  dropBehind?(profile: ExportProfile): void;
};

/** What one export has got to: read when it fails, and when it is tidied up after. */
type ExportRun = {
  stage: FailureStage;
  /** The scene and the canvas are the export's, not the preview's. */
  switched: boolean;
  sink: OpfsSink | undefined;
};

/**
 * V6.11 (P578b, D-1177, INV-34): the last guard of a new background, by the token that was just verified. A finished
 * file is never drawn for anyone but a Creator; a Creator whose own room was opened because the plan had ended is not
 * given that room without a word. Both are refused, and the page opens the short again.
 */
function roomOf({ baked, owed }: Session, kind: ExportProfile["kind"]): Pick<ExportedBrolls, "roomMissing"> {
  if (baked !== undefined && kind !== "creator") {
    throw new WorkerFailure("E_INTERNAL", "BackgroundOnFree");
  }
  if (owed === "plan" && kind === "creator") {
    throw new WorkerFailure("E_INTERNAL", "BackgroundOwed");
  }
  return owed === "gone" ? { roomMissing: true } : {};
}

/**
 * Steps 1 to 6 and 8 of v2implementation §16.8: the profile from the token,
 * the scene and a canvas at the profile's size, the loop, and the file moved
 * to its place. What must be undone when it does not get there is in `run`.
 */
async function writeExport(
  p: { exportId: ExportId; entitlementToken: string; prog48: Float32Array; right?: Float32Array },
  ctx: JobContext,
  run: ExportRun,
  w: WorkerState,
): Promise<Exported | typeof CANCELLED> {
  const state = w.opened();
  const { session } = state;
  const scene = w.scene();
  if (scene === undefined) {
    throw new WorkerFailure("E_INTERNAL", "NoScene");
  }
  // The token is verified before anything is drawn or written (INV-9).
  const profile = w.exportProfile(p.entitlementToken);
  const room = roomOf(state, profile.kind);

  // V6.10 (P542): the kit's logo, tried again when the preview could not read it.
  await giveLogo(session, scene.edit);
  // V6.11 (P600c): and the title's cutouts.
  const edit = await giveAgain(scene.edit);
  run.switched = true;
  session.set_scene({ ...scene, profile });
  if (edit !== scene.edit) {
    session.set_scene({ ...scene, edit, profile });
  }
  const canvas = new OffscreenCanvas(profile.width, profile.height);
  await state.source.whileSessionHeld(() => session.attach_canvas(canvas, profile.width, profile.height));
  const drop = (): void => w.dropBehind?.(profile);
  settleBehind(session, drop);

  const temporary = paths.exportTmp(p.exportId);
  const final = paths.exportFinal(p.exportId);
  const sink = await OpfsSink.open(temporary);
  run.sink = sink;

  const started = performance.now();
  let encoded = started;
  // V6.8 (P392, D-838): the session and the source themselves, unless the scene has a B-roll that can be shown.
  const given = await forExport(session, state.source, w.feed, () => ctx.isCancelled());
  // V6.11 (P600c, D-1202): the same two again, unless the title stands behind the person.
  const shown = matteInExport(session, given, drop);
  const result = await runExport({
    session: shown.session,
    source: shown.source,
    profile,
    prog48: p.prog48,
    ...(p.right !== undefined && { right: p.right }),
    sink,
    canvas,
    onProgress: (done, total) => {
      ctx.progress({ stage: "render_encode", done, total });
    },
    onEncoded: () => {
      encoded = performance.now();
      run.stage = "mux";
      // The page moves the export to `muxing` on this message.
      ctx.progress({ stage: "mux", done: 0, total: 1 });
    },
    isCancelled: () => ctx.isCancelled(),
    onStages: (stages) => {
      lastStages = stages;
    },
  });
  if ("cancelled" in result) {
    return CANCELLED;
  }
  // V6.8 (P392): read before the frames are closed, which forgets it.
  const missing = missingBrolls(w.feed);
  // Every frame the export obtained must be closed by now (INV-11, D-45).
  if (!w.closeFrames(state)) {
    throw new WorkerFailure("E_INTERNAL", "FrameLeak", "render_encode");
  }
  // V6.11 (P603, D-1202): the title fell to the front between two pictures: all of them again, with it in front.
  if (titleBroke()) {
    await sink.abort();
    run.sink = undefined;
    run.stage = "render_encode";
    return writeExport(p, ctx, run, w);
  }

  await sink.close();
  await move(temporary, final);
  run.sink = undefined;
  const muxed = performance.now();

  const summary = session.summary();
  if (summary === null) {
    throw new WorkerFailure("E_INTERNAL", "NoScene");
  }
  return {
    opfsPath: final,
    summary,
    // V6.8 (P392, `ExportedBrolls`): how many B-rolls gave way to the speaker; absent for none.
    ...missing,
    // V6.10 (P542, D-1127): the kit's logo could not be drawn; absent otherwise.
    ...missingLogo(session),
    // V6.11 (P578b, D-1177): the own room is in the file, because the new background could not be opened; absent otherwise.
    ...room,
    // V6.11 (P600c, D-1202): the title was to stand behind the person and could not; absent otherwise, and on Free.
    ...(profile.kind === "free" ? {} : titleInFront()),
    stageTimings: [
      { stage: "render_encode", durationMs: Math.round(encoded - started) as DurMs },
      { stage: "mux", durationMs: Math.round(muxed - encoded) as DurMs },
    ],
  };
}

/**
 * Steps 5, 7 and 9: after an export, however it ended. Nothing of one that
 * did not finish stays, no frame and no file, and the scene and the canvas
 * are the preview's again, when a preview canvas was attached.
 */
async function afterExport(run: ExportRun, w: WorkerState): Promise<void> {
  afterGivenAgain();
  const state = w.open();
  if (state !== undefined) {
    w.closeFrames(state);
  }
  await run.sink?.abort();
  const scene = w.scene();
  const previewCanvas = w.previewCanvas();
  if (run.switched && state !== undefined && scene !== undefined && previewCanvas !== undefined) {
    // The preview's size for this clip: 360 x 640 if it was downscaled (D-149).
    const profile = previewProfile(state);
    state.session.set_scene({ ...scene, profile });
    await state.source.whileSessionHeld(() => state.session.attach_canvas(previewCanvas, profile.width, profile.height));
  }
}

export async function exportClip(
  p: { exportId: ExportId; entitlementToken: string; prog48: Float32Array; right?: Float32Array },
  ctx: JobContext,
  w: WorkerState,
): Promise<Exported | typeof CANCELLED> {
  const run: ExportRun = { stage: "render_encode", switched: false, sink: undefined };
  let result: Exported | typeof CANCELLED | undefined;
  let failure: WorkerFailure | undefined;
  try {
    result = await writeExport(p, ctx, run, w);
  } catch (thrown) {
    failure = w.staged(thrown, run.stage);
  }
  try {
    await afterExport(run, w);
  } catch (thrown) {
    // The first failure is the one that is reported.
    failure ??= w.staged(thrown, run.stage);
  }
  if (failure !== undefined || result === undefined) {
    throw failure ?? new WorkerFailure("E_INTERNAL", "NoResult", run.stage);
  }
  return result;
}
