// @ts-nocheck
// The contract between pipeline/ (I/O, API) and the model implementations. Pipeline never sees WebGPU/WebGL.
import type { ModelInfo } from './registry'

export type Dtype = 'f32' | 'f16'
export type BackendKind = 'webgpu' | 'webgl'

/** Alpha matte at the model's working resolution, row-major, values in [0,1]. */
export interface Alpha { data: Float32Array; w: number; h: number }

/** What render() draws. Resolved by pipeline/ from the public OutputMode (colors parsed, defaults applied). */
export type RenderMode =
  | { kind: 'cutout' }                                       // premultiplied (rgb·a, a)
  | { kind: 'alpha' }                                        // (a, a, a, 1)
  | { kind: 'solid'; rgb: [number, number, number] }         // fg·a + color·(1−a)
  | { kind: 'image'; image: ImageBitmap | OffscreenCanvas }  // fg·a + bg·(1−a), bg stretched to the frame

export interface InferenceOptions {
  dtype?: Dtype
  backend?: BackendKind | 'auto'
  /** video models: run the temporal stabilizer for process() calls (default true) */
  temporal?: boolean
}

/** One loaded network on one GPU backend. Stateful for video models (state lives inside; reset() clears it). */
export interface Inference {
  readonly info: ModelInfo
  readonly backend: BackendKind
  readonly dtype: Dtype
  /**
   * Run on one frame/image and composite at the source resolution, entirely on the GPU. Returns the model's output
   * canvas (premultiplied RGBA), valid until the next call; the caller transfers it to an ImageBitmap/VideoFrame.
   * `video` selects the temporal path (state carried across calls) vs. a stateless single-image run.
   */
  render(src: ImageBitmap | VideoFrame, mode: RenderMode, video: boolean): Promise<OffscreenCanvas>
  /** Raw matte via readback (stateless run). */
  alpha(src: ImageBitmap | VideoFrame): Promise<Alpha>
  reset(): void
  destroy(): void
}

/** Weights as delivered to a model: raw bytes (the .bin) plus, for BiRefNet, its tensor manifest. */
export interface WeightsBlob { bin: ArrayBuffer; manifest?: unknown }
