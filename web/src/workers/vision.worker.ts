// V6.5 (v6.5implementation D-628, DC-25): the vision worker, the pool's fifth,
// made only on a build with `vision` on and ended when it has been idle. It
// holds the face model, checked against its manifest (INV-20), and one
// detector session on the processor (workers/vision/vision-runtime.ts). It
// makes no request but the same-origin GETs of the model and of the runtime's
// files (D-631), and nothing it is given leaves it but numbers.
//
// Any failure of the model or the runtime is quiet: `warm` answers
// `ready: false`, and the clip is then framed as before V6.5.

import type { ClipInfo, FaceBox, FaceSample } from "../gen/domain";
import { fileHandle } from "../persistence/opfs";
import { loadCore } from "../wasm/load-core";
import { fileRandomAccess } from "./media/file-random-access";
import type { DumpedClip, FaceModel, FramedClip, FrameRead, VisionWorkerApi } from "./protocol";
import { CANCELLED, DEV_FAULTS, type Handlers, type JobContext, serveWorker, WorkerFailure } from "./rpc-worker";
import { decodeFaces, detectFrame, toTensor } from "./vision/face-detect";
import { faceModelUrl, loadFaceModel } from "./vision/face-model";
import { frameClip as sampleClip, type FrameLike, type FrameSource, type Picture } from "./vision/sample-frames";
import { closeDetector, detectorOpen, openDetector, runDetector, runtimeFiles } from "./vision/vision-runtime";

const scope: { location: { origin: string } } = self;

/** Whether any of `urls` came over the network on this page load, not from the browser's cache. */
function cameOverTheNetwork(urls: readonly string[]): boolean {
  return performance
    .getEntriesByType("resource")
    .some((entry) => urls.includes(entry.name) && entry instanceof PerformanceResourceTiming && entry.transferSize > 0);
}

/**
 * The model fetched and checked, and the session made. `ready: false` when
 * the model is not the manifest's or the session cannot be made: nothing is
 * detected then. `fetched` says whether the model or the runtime's file had
 * to come over the network (the first-run note, D-647). P286: when the model
 * itself came over the network this is a first run, and the runtime's 27 MB
 * are fetched next: one progress says so while that is still in progress.
 */
async function warm(p: { model: FaceModel }, ctx: JobContext): Promise<{ ready: boolean; fetched: boolean }> {
  if (detectorOpen()) {
    return { ready: true, fetched: false };
  }
  const origin = scope.location.origin;
  const loaded = await loadFaceModel(p.model, origin);
  if (!loaded.ok) {
    return { ready: false, fetched: false };
  }
  if (cameOverTheNetwork([faceModelUrl(p.model, origin)])) {
    ctx.progress({ stage: "model", done: 0, total: 1 });
  }
  try {
    await openDetector(loaded.bytes, origin);
  } catch {
    await closeDetector().catch(() => undefined);
    return { ready: false, fetched: false };
  }
  return { ready: true, fetched: cameOverTheNetwork([faceModelUrl(p.model, origin), runtimeFiles(origin).wasm]) };
}

let canvas: OffscreenCanvas | undefined;

/** A picture of `width` x `height` scaled to the detector's size on the one canvas, and read back. */
function scaled(source: CanvasImageSource, width: number, height: number): Picture {
  const frame = detectFrame(width, height);
  if (canvas?.width !== frame.inW || canvas.height !== frame.inH) {
    canvas = new OffscreenCanvas(frame.inW, frame.inH);
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx === null) {
    throw new WorkerFailure("E_INTERNAL", "NoCanvas");
  }
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, frame.inW, frame.inH);
  ctx.drawImage(source, 0, 0, width * frame.scale, height * frame.scale);
  return { rgba: ctx.getImageData(0, 0, frame.inW, frame.inH).data, frame };
}

/** The faces of a scaled picture, in shares of the frame. */
async function facesOf(picture: Picture): Promise<FaceBox[]> {
  const { inW, inH } = picture.frame;
  return decodeFaces(await runDetector(toTensor(picture.rgba, inW, inH), inW, inH), picture.frame);
}

/** Development builds only (the specs' way in): the faces of one picture. */
async function detect(p: { picture: ImageBitmap }): Promise<{ faces: FaceBox[] }> {
  if (!DEV_FAULTS) {
    throw new WorkerFailure("E_INTERNAL", "DevOnly");
  }
  const picture = p.picture;
  try {
    return { faces: detectorOpen() ? await facesOf(scaled(picture, picture.width, picture.height)) : [] };
  } finally {
    picture.close();
  }
}

/** A clip's file opened in place with `getFile()`: never an access handle (D-628). */
async function openInPlace(path: string): Promise<FrameSource> {
  const core = await loadCore();
  const file = await (await fileHandle(path, { create: false })).getFile();
  const demuxer = core.openDemuxerReader(fileRandomAccess(file));
  if ("rejected" in demuxer) {
    throw new WorkerFailure("E_INTERNAL", "FrameSource");
  }
  const table = demuxer.videoSampleTable();
  const samples: FrameSource["samples"][number][] = [];
  for (let i = 0; i * 3 + 2 < table.length; i += 1) {
    samples.push({ index: i, ptsUs: table[i * 3] ?? 0, durationUs: table[i * 3 + 1] ?? 0, key: table[i * 3 + 2] === 1 });
  }
  return {
    samples,
    description: demuxer.videoDescription(),
    read: (index) => demuxer.readVideoSample(index),
    close: () => {
      demuxer.free();
    },
  };
}

/**
 * The pass over one clip (workers/vision/sample-frames.ts). Without a warm detector there is no
 * path: the clip is framed as before V6.5.
 */
async function frameClip(
  p: { files: FrameRead[]; clipInfo: ClipInfo; joins: number[]; budgetMs: number },
  ctx: JobContext,
  /** Development builds only (`dumpClip`): given the samples the path is built from. */
  seen?: (samples: readonly FaceSample[]) => void,
  /**
   * V6.6b (QT2), `frameClipLook` only: the path with the clip's one speaker's window. QT6: and the look's own
   * reading: every stretch between two keyframes (`every`), and the look's cut rule for the sampler.
   */
  look?: true,
): Promise<FramedClip | typeof CANCELLED> {
  if (!detectorOpen()) {
    return { keys: [], outcome: "none", ms: 0, samples: 0, found: [] };
  }
  const core = await loadCore();
  // V6.5 (P278, D-644): where a face was found, read off the samples the path is built from.
  let found: number[] = [];
  const framed = await sampleClip(look === true ? { ...p, every: true } : p, {
    open: openInPlace,
    decoder: (output, failed) => {
      const decoder = new VideoDecoder({ output, error: failed });
      return {
        configure: (config) => {
          decoder.configure(config);
        },
        decode: (chunk) => {
          decoder.decode(new EncodedVideoChunk(chunk));
        },
        flush: () => decoder.flush(),
        close: () => {
          decoder.close();
        },
      };
    },
    picture: (frame: FrameLike) => {
      if (!(frame instanceof VideoFrame)) {
        throw new WorkerFailure("E_INTERNAL", "NotAFrame");
      }
      return scaled(frame, frame.displayWidth, frame.displayHeight);
    },
    detect: facesOf,
    buildPath: (samples, joins, clip, maps) => {
      seen?.(samples);
      found = samples
        .filter((sample) => sample.faces.length > 0)
        .map((sample) => sample.at)
        .sort((a, b) => a - b);
      if (look === true) {
        // V6.6b (QT2): under the finished look, the clip's one speaker's window.
        return core.buildFramePathLook(samples, joins, clip, maps);
      }
      return core.buildFramePath(samples, joins, clip, maps);
    },
    sameShot: (a, b) => core.sameShot(a, b),
    cutBetween: (before, at, after) => (look === true ? core.cutBetweenLook(before, at, after) : core.cutBetween(before, at, after)),
    now: () => performance.now(),
    cancelled: () => ctx.isCancelled(),
  });
  return framed === "cancelled" ? CANCELLED : { ...framed, found };
}

/** Development builds only (P280a; P281's tables, TE-39): the pass, with the samples its path was built from. */
async function dumpClip(
  p: { files: FrameRead[]; clipInfo: ClipInfo; joins: number[]; budgetMs: number },
  ctx: JobContext,
): Promise<DumpedClip | typeof CANCELLED> {
  if (!DEV_FAULTS) {
    throw new WorkerFailure("E_INTERNAL", "DevOnly");
  }
  let dump: FaceSample[] = [];
  const framed = await frameClip(p, ctx, (samples) => {
    dump = [...samples];
  });
  return framed === CANCELLED ? CANCELLED : { ...framed, dump };
}

const handlers: Handlers<VisionWorkerApi> = {
  warm,
  detect,
  frameClip: (p, ctx) => frameClip(p, ctx),
  frameClipLook: (p, ctx) => frameClip(p, ctx, undefined, true),
  dumpClip,
};

serveWorker(handlers, { stage: "preview", oneWay: [], duringPreview: [] });
