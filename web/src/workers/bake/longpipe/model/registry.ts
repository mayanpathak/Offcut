// @ts-nocheck
// Model registry: the facts an app needs to choose a model, plus how to build it. Model code lives in networks/ (BiRefNet)
// and ../longpipe (vendored tiers). Every model owns its own kernels; this file is the only place that knows both.
export type ModelName = 'birefnet_lite' | 'longpipe-xl' | 'longpipe-large' | 'longpipe-small'

export interface ModelInfo {
  name: ModelName
  license: 'MIT'
  input: 'image' | 'video' | 'both'
  temporal: 'none' | 'flow-stabilized' | 'recurrent'
  subjects: 'any' | 'person'
  /** model-resolution the network runs at; output is always the input's resolution */
  resolution: { w: number; h: number }
  /** weight files (relative to the weights base URL), f16 preferred where the device supports it */
  files: { f16: string; f32: string }
  weightsBytes: { f16: number; f32: number }
  description: string
}

export const MODELS: Record<ModelName, ModelInfo> = {
  birefnet_lite: {
    name: 'birefnet_lite', license: 'MIT', input: 'image', temporal: 'none', subjects: 'any', resolution: { w: 1024, h: 1024 },
    files: { f16: 'birefnet_lite/model.f16.bin', f32: 'birefnet_lite/model.bin' }, weightsBytes: { f16: 90.2e6, f32: 178.8e6 },
    description: 'BiRefNet (Swin-T backbone). Any subject, fine edges/hair. Highest quality, heaviest (~0.3 s on an M4, ~1.3 s on an Intel Gen12 laptop, ~18 s on a Gen9 Chromebook).',
  },
  'longpipe-xl': {
    name: 'longpipe-xl', license: 'MIT', input: 'both', temporal: 'flow-stabilized', subjects: 'person', resolution: { w: 1280, h: 768 },
    files: { f16: 'longpipe/model_xl.f16.bin', f32: 'longpipe/model_xl.bin' }, weightsBytes: { f16: 14.5e6, f32: 29.1e6 },
    description: 'longpipe XL tier: person matting at 1280x768, real-time on Apple Silicon / dGPU.',
  },
  'longpipe-large': {
    name: 'longpipe-large', license: 'MIT', input: 'both', temporal: 'flow-stabilized', subjects: 'person', resolution: { w: 640, h: 400 },
    files: { f16: 'longpipe/model_large.f16.bin', f32: 'longpipe/model_large.bin' }, weightsBytes: { f16: 6.7e6, f32: 13.4e6 },
    description: 'longpipe large tier: person matting at 640x400, real-time on mid-range laptops.',
  },
  'longpipe-small': {
    name: 'longpipe-small', license: 'MIT', input: 'both', temporal: 'flow-stabilized', subjects: 'person', resolution: { w: 384, h: 224 },
    files: { f16: 'longpipe/model_small.f16.bin', f32: 'longpipe/model_small.bin' }, weightsBytes: { f16: 2.0e6, f32: 4.0e6 },
    description: 'longpipe small tier: person matting at 384x224, real-time on Chromebooks / low-end Windows.',
  },
}
