// @ts-nocheck
import type { BaseNetworkCtor } from './tier_model'
import type { UNetWrapperParams } from './blocks/unet_wrapper'
import { EfficientNetLiteMattingLarge } from './networks/efficientnetlite_matting_large'
import { EfficientNetLiteMattingXL }    from './networks/efficientnetlite_matting_xl'

// Production tier table — "the model is code". Per-tier wrapper variant lives
// here (NOT in the .bin); the .bin carries only weights. Mirrors the variants of
// the trained checkpoints. All five tiers are STATIC — temporal stability comes
// from the optical-flow path (a separate OpticalFlowNet riding these tiers'
// cached encoder taps), not an output ConvGRU.
// Production widths are fixed: cHigh = cLow = 4, cUp = 2 (the fused narrow ops
// require them; the carrier lives in a 4-ch tensor's .xy).
export interface Res { w: number; h: number }

export interface TierConfig {
  base:    BaseNetworkCtor
  wrapper: UNetWrapperParams   // variant, cHigh, cLow, cUp
  // x_hr (network input) AND alpha-output resolution. The wrapper down-path
  // strides this down to baseRes (canvasRes / canvas_mul, mul set by variant:
  // A=2, B=3, D=2.5, E=4). Production constants mirroring train_run.py PRESETS
  // 'landscape' shapes (no longer exactly 16:9 — e.g. large is 256×160 = 8:5) —
  // must match what the checkpoints were exported at (export_sdk_weights.py).
  canvasRes: Res
  // Base-network input resolution (the wrapper's adapted base input). Also the
  // resolution the optical-flow net predicts at (base/4) before warp-res upsample.
  baseRes:   Res
  // Optical-flow head fuses the /2 tap at the stem (predicts base/2). XS only.
  // The flow net is wired iff the loaded .bin carries a `flow` blob.
  flowFuseStem?: boolean
}

const LARGE = EfficientNetLiteMattingLarge as unknown as BaseNetworkCtor
const XL    = EfficientNetLiteMattingXL    as unknown as BaseNetworkCtor

// OFFCUT: the two sizes Offcut offers; xs, small and medium are not taken.
export const TIER_CONFIG: Record<string, TierConfig> = {
  large:  { base: LARGE, wrapper: { variant: 'D', cHigh: 4, cLow: 4, cUp: 2 }, canvasRes: { w: 640,  h: 400 }, baseRes: { w: 256, h: 160 } },
  xl:     { base: XL,    wrapper: { variant: 'E', cHigh: 4, cLow: 4, cUp: 2 }, canvasRes: { w: 1280, h: 768 }, baseRes: { w: 320, h: 192 } },
}
