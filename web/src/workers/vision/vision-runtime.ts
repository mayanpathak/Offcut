// V6.5 (v6.5implementation D-627, DC-27): the face detector's runtime. Beside
// workers/asr/whisper-runtime.ts this is the only file that imports
// `onnxruntime-web` (TDR-3, widened to this second file): the eslint rule
// refuses the import anywhere else.
//
// One session, on the processor only (the `wasm` provider: never WebGPU, so
// it never shares the render device, D-625), on one thread (TE-37 passed with
// one, and the product's other workers keep the cores). The runtime's own
// files are the copies `vite.config.ts` already makes at `/ort/<version>/` on
// the app's origin (D-37): no second build is shipped. No helper worker is
// made from a `blob:` address, which the CSP refuses.

import * as ort from "onnxruntime-web";

import { boundMemories, onPhone, PHONE_ORT_BUILD } from "../../wasm/phone-engine";

/** The WebAssembly build `vite.config.ts` copies; the speech runtime uses the same one. */
const ORT_BUILD = "ort-wasm-simd-threaded.asyncify";
const THREADS = 1;

let session: ort.InferenceSession | undefined;

/** The addresses of the runtime's two files on this origin. */
export function runtimeFiles(origin: string): { mjs: string; wasm: string } {
  const base = `${origin}/ort/${ort.env.versions.web}/${onPhone() ? PHONE_ORT_BUILD : ORT_BUILD}`;
  return { mjs: `${base}.mjs`, wasm: `${base}.wasm` };
}

/** Makes the session from the checked model's bytes. A second call replaces the first session. */
export async function openDetector(model: Uint8Array<ArrayBuffer>, origin: string): Promise<void> {
  await closeDetector();
  ort.env.wasm.wasmPaths = runtimeFiles(origin);
  ort.env.wasm.proxy = false;
  ort.env.wasm.numThreads = THREADS;
  boundMemories();
  session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
}

export function detectorOpen(): boolean {
  return session !== undefined;
}

/**
 * One run of the detector on a picture given as three planes of `inW` x `inH`
 * (face-detect.ts `toTensor`). Returns a reader of its outputs by name.
 */
export async function runDetector(planes: Float32Array, inW: number, inH: number): Promise<(name: string) => ArrayLike<number> | undefined> {
  if (session === undefined) {
    throw new Error("the face detector is not open");
  }
  const input = session.inputNames[0];
  if (input === undefined) {
    throw new Error("the face model has no input");
  }
  const outputs = await session.run({ [input]: new ort.Tensor("float32", planes, [1, 3, inH, inW]) });
  return (name) => {
    const data: unknown = outputs[name]?.data;
    return data instanceof Float32Array ? data : undefined;
  };
}

export async function closeDetector(): Promise<void> {
  const open = session;
  session = undefined;
  await open?.release();
}
