// V6.5 (v6.5implementation D-628, DC-25): the vision worker, the pool's fifth,
// made only on a build with `vision` on and ended when it has been idle. It
// holds the face model, checked against its manifest (INV-20), and one
// detector session on the processor (workers/vision/vision-runtime.ts). It
// makes no request but the same-origin GETs of the model and of the runtime's
// files (D-631), and nothing it is given leaves it but numbers.
//
// Any failure of the model or the runtime is quiet: `warm` answers
// `ready: false`, and the clip is then framed as before V6.5.

import type { FaceBox } from "../gen/domain";
import type { FaceModel, VisionWorkerApi } from "./protocol";
import { DEV_FAULTS, type Handlers, serveWorker, WorkerFailure } from "./rpc-worker";
import { decodeFaces, detectFrame, toTensor } from "./vision/face-detect";
import { faceModelUrl, loadFaceModel } from "./vision/face-model";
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
 * to come over the network (the first-run note, D-647).
 */
async function warm(p: { model: FaceModel }): Promise<{ ready: boolean; fetched: boolean }> {
  if (detectorOpen()) {
    return { ready: true, fetched: false };
  }
  const origin = scope.location.origin;
  const loaded = await loadFaceModel(p.model, origin);
  if (!loaded.ok) {
    return { ready: false, fetched: false };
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

/** Development builds only (the specs' way in): the faces of one picture. */
async function detect(p: { picture: ImageBitmap }): Promise<{ faces: FaceBox[] }> {
  if (!DEV_FAULTS) {
    throw new WorkerFailure("E_INTERNAL", "DevOnly");
  }
  const picture = p.picture;
  try {
    if (!detectorOpen()) {
      return { faces: [] };
    }
    const frame = detectFrame(picture.width, picture.height);
    if (canvas?.width !== frame.inW || canvas.height !== frame.inH) {
      canvas = new OffscreenCanvas(frame.inW, frame.inH);
    }
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx === null) {
      throw new WorkerFailure("E_INTERNAL", "NoCanvas");
    }
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, frame.inW, frame.inH);
    ctx.drawImage(picture, 0, 0, picture.width * frame.scale, picture.height * frame.scale);
    const rgba = ctx.getImageData(0, 0, frame.inW, frame.inH).data;
    const outputs = await runDetector(toTensor(rgba, frame.inW, frame.inH), frame.inW, frame.inH);
    return { faces: decodeFaces(outputs, frame) };
  } finally {
    picture.close();
  }
}

const handlers: Handlers<VisionWorkerApi> = { warm, detect };

serveWorker(handlers, { stage: "preview", oneWay: [], duringPreview: [] });
