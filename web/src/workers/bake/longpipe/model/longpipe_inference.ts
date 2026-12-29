// @ts-nocheck
// longpipe tiers behind the Inference contract, on longpipe's own (vendored) backends. Frames go in through longpipe's
// Input op (GPU upload / external texture) and come out through the CompositeFullRes presenter at the source
// resolution; nothing is read back. Video calls run longpipe's optical-flow stabilizer (the every-frame variant of
// longpipe's renderer): flow between the previous and current frame rides the matting encoder's cached taps, the
// previous stabilized alpha is warped forward and gated against the fresh matte where the flow says nothing moved.
/* eslint-disable */
import type { Inference, Alpha, WeightsBlob, InferenceOptions, RenderMode } from './inference'
import { MODELS, type ModelName } from './registry'
import { TierModel } from '../longpipe/model/tier_model'
import { TIER_CONFIG } from '../longpipe/model/tier_config'
import { OpticalFlowNet } from '../longpipe/model/networks/optical_flow_net'
import { loadWeightsFromBinary } from '../longpipe/utils/loadWeights'
import { WebGPUBackend as LPWebGPU } from '../longpipe/model/backends/webgpu/index'

// OFFCUT: the two sizes Offcut offers; the small one is not taken.
const TIER: Record<string, string> = { 'longpipe-xl': 'xl', 'longpipe-large': 'large' }
// longpipe's shipping constants (sdk/src/pipeline/worker/renderer.ts): flow-head width and the stabilizer gate.
const FLOW_DEC_W = 16
const FLOW_STAB = { tLo: 0.15, tHi: 2.5, leak: 0.15, release: 0.9, tDiv: 1.0, divScale: 2.0 }

interface FlowChain {
  warm: boolean
  curBaseDown: any; frameAHeld: any; net: any; up: any
  predBuf: any; stabPrev: any; refWarp: any; stab: any
  zerosBase: any; zerosCanvas: any
}

export class LongpipeInference implements Inference {
  private constructor(
    readonly info: any, private be: any, private input: any, private model: any, private flow: FlowChain | null,
    private presentStatic: any, private presentVideo: any, readonly backend: 'webgpu' | 'webgl', readonly dtype: 'f32' | 'f16',
  ) {}

  static async create(name: ModelName, weights: WeightsBlob, opts: Required<InferenceOptions> & { tall: boolean }): Promise<LongpipeInference> {   // OFFCUT: `tall`, see `turned` below
    const info = MODELS[name], cfg = TIER_CONFIG[TIER[name]]
    const w: any = loadWeightsFromBinary(weights.bin)
    const dtype = (w.__dtype__ as 'f16' | undefined) || opts.dtype
    let be: any, kind: 'webgpu' | 'webgl'
    // OFFCUT: no fallback to WebGL (D-1180): what WebGPU throws goes to the caller, who says why there is no picture.
    be = await LPWebGPU.create({ canvas: new OffscreenCanvas(1, 1), dtype }); kind = 'webgpu'
    // OFFCUT: for a frame that is taller than wide the network's two sides are swapped, so that the person fills it.
    const turned = (r: { w: number; h: number }) => opts.tall ? { w: r.h, h: r.w } : r
    const c = turned(cfg.canvasRes), b = turned(cfg.baseRes)
    const input = be.ops.Input(c.h, c.w)
    const tier = new TierModel(be, input.output, w.base, w.wrapper, cfg.wrapper, cfg.base)

    let flow: FlowChain | null = null
    if (w.flow && opts.temporal) {
      const zeros = (h: number, wd: number) => be.tensor(h, wd, 4, new Float32Array(h * wd * 4))
      const curBaseDown = be.ops.BilinearUpsample(input.output, { outH: b.h, outW: b.w })   // canvas -> base, as in training
      const frameAHeld = zeros(b.h, b.w)
      const net = new OpticalFlowNet(be, frameAHeld, curBaseDown.output, tier.encoderTaps, w.flow, FLOW_DEC_W, cfg.flowFuseStem ? { fuseStem: true, halfTap: tier.halfTap } : {})
      const up = be.ops.BilinearUpsample(net.output, { outH: c.h, outW: c.w })
      const flowScale = c.w / b.w                                                        // backward flow: gather at p + flow
      const predBuf = zeros(c.h, c.w), stabPrev = zeros(c.h, c.w)
      const refWarp = be.ops.Warp(stabPrev, up.output, { flowScale })
      const stepX = Math.max(1, Math.round(c.w / net.output.w)), stepY = Math.max(1, Math.round(c.h / net.output.h))
      const stab = be.ops.Stabilize(up.output, predBuf, refWarp.output, stabPrev, { ...FLOW_STAB, stepX, stepY })
      flow = { warm: false, curBaseDown, frameAHeld, net, up, predBuf, stabPrev, refWarp, stab, zerosBase: zeros(b.h, b.w), zerosCanvas: zeros(c.h, c.w) }
    }
    const presentStatic = be.presenters.CompositeFullRes(tier.output, input)
    const presentVideo = flow ? be.presenters.CompositeFullRes(flow.stabPrev, input) : presentStatic
    return new LongpipeInference(info, be, input, tier, flow, presentStatic, presentVideo, kind!, dtype)
  }

  // VideoFrames go in zero-copy via importExternalTexture; where the browser can't import a given frame (e.g.
  // canvas-originated frames in headless Chromium), fall back to an ImageBitmap copy. Returns what was fed.
  private async feed(src: ImageBitmap | VideoFrame): Promise<{ fed: ImageBitmap | VideoFrame; tmp: ImageBitmap | null }> {
    try { this.input.setSource(src); this.input.run(); return { fed: src, tmp: null } }
    catch (e) { if (!(src instanceof VideoFrame)) throw e; const tmp = await createImageBitmap(src); this.input.setSource(tmp); this.input.run(); return { fed: tmp, tmp } }
  }

  /** Runs the network (and, for video, the flow chain). Returns the tensor holding the alpha for this frame. */
  private step(video: boolean): any {
    const f = this.flow
    if (!video || !f) { this.model.run(); return this.model.output }
    f.curBaseDown.run()
    f.net.run(); f.up.run()                                  // flow prev -> current, before matting (taps are still prev's)
    this.model.run()
    this.be.copyTensor(f.curBaseDown.output, f.frameAHeld)   // current = next frame-a
    this.be.copyTensor(this.model.output, f.predBuf)
    if (!f.warm) { this.be.copyTensor(this.model.output, f.stabPrev); f.warm = true; return f.stabPrev }
    f.refWarp.run()                                          // ref = warp_prev(stabPrev)
    f.stab.run()                                             // alpha = g·pred + (1−g)·ref
    this.be.copyTensor(f.stab.output, f.stabPrev)            // threads alpha (.x) + envelope (.y)
    return f.stabPrev
  }

  // OFFCUT: `size`: the picture that comes out, where it is not the frame's own.
  async render(src: ImageBitmap | VideoFrame, mode: RenderMode, video: boolean, size?: { w: number; h: number }): Promise<OffscreenCanvas> {
    const { fed, tmp } = await this.feed(src)
    const useVideo = video && !!this.flow
    this.step(useVideo)
    ;(useVideo ? this.presentVideo : this.presentStatic).run(fed, mode, size)
    tmp?.close()
    return this.be.canvas
  }

  async alpha(src: ImageBitmap | VideoFrame): Promise<Alpha> {
    const { tmp } = await this.feed(src)
    const t = this.step(false); tmp?.close()
    const out: Float32Array = await this.be.readback(t)      // 4-ch, alpha in channel 0
    const { w, h } = t, data = new Float32Array(w * h)   // OFFCUT: the tensor's own sides, which may be swapped
    for (let i = 0; i < w * h; i++) data[i] = out[i * 4]
    return { data, w, h }
  }

  reset() {
    const f = this.flow; if (!f) return
    f.warm = false
    this.be.copyTensor(f.zerosBase, f.frameAHeld); this.be.copyTensor(f.zerosCanvas, f.predBuf); this.be.copyTensor(f.zerosCanvas, f.stabPrev)
  }
  destroy() { this.be.destroy?.() }
}
