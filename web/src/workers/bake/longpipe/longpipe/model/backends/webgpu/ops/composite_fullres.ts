// @ts-nocheck
// [web-bg-removal addition] Full-resolution compositor (see FullResPresenter in backend.ts).
// A render pass over the backend canvas, resized to the source frame: the frame is read from the Input op's staging
// texture (ImageBitmap) or imported again as an external texture (VideoFrame, zero-copy); the canvas-res alpha
// tensor (alpha in .x) is sampled bilinearly at half-pixel centers. Two pipelines (texture_2d / texture_external),
// built lazily; bind groups are per frame.
import type { FullResMode, FullResPresenter, ImageSource, InputOp, Tensor } from '../../../backend'
import type { WebGPUBackend } from '../index'
import type { WebGPUTensor } from '../base_webgpu_op'
import type { InputWebGPU } from './input'

const IS_VIDEO_FRAME = (s: ImageSource): s is VideoFrame => typeof VideoFrame !== 'undefined' && s instanceof VideoFrame

export function fullResShader(dtype: 'f32' | 'f16', external: boolean): string {
  const T = dtype === 'f16' ? 'f16' : 'f32'
  return `${dtype === 'f16' ? 'enable f16;\n' : ''}
struct VertexOut { @builtin(position) pos: vec4<f32> };
@vertex fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
  let verts = array<vec2<f32>, 6>(vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0), vec2(-1.0, 1.0), vec2(1.0, -1.0), vec2(1.0, 1.0));
  var out: VertexOut; out.pos = vec4<f32>(verts[vi], 0.0, 1.0); return out;
}
struct Params { out_w: u32, out_h: u32, a_w: u32, a_h: u32, mode: u32, _p0: u32, _p1: u32, _p2: u32, bg: vec4<f32> };
@group(0) @binding(0) var frame: ${external ? 'texture_external' : 'texture_2d<f32>'};
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<storage, read> alpha: array<vec4<${T}>>;
@group(0) @binding(3) var<uniform> params: Params;
@group(0) @binding(4) var bg_tex: texture_2d<f32>;
fn alpha_at(x: i32, y: i32) -> f32 { return f32(alpha[u32(y) * params.a_w + u32(x)].x); }
@fragment fn fs(in: VertexOut) -> @location(0) vec4<f32> {
  let uv = in.pos.xy / vec2<f32>(f32(params.out_w), f32(params.out_h));
  let fg = ${external ? 'textureSampleBaseClampToEdge(frame, samp, uv)' : 'textureSampleLevel(frame, samp, uv, 0.0)'};
  let sx = uv.x * f32(params.a_w) - 0.5; let sy = uv.y * f32(params.a_h) - 0.5;
  let x0 = i32(floor(sx)); let y0 = i32(floor(sy)); let fx = sx - f32(x0); let fy = sy - f32(y0);
  let mx = i32(params.a_w) - 1; let my = i32(params.a_h) - 1;
  let xa = clamp(x0, 0, mx); let xb = clamp(x0 + 1, 0, mx); let ya = clamp(y0, 0, my); let yb = clamp(y0 + 1, 0, my);
  let a = clamp(mix(mix(alpha_at(xa, ya), alpha_at(xb, ya), fx), mix(alpha_at(xa, yb), alpha_at(xb, yb), fx), fy), 0.0, 1.0);
  if (params.mode == 0u) { return vec4<f32>(fg.rgb * a, a); }
  if (params.mode == 1u) { return vec4<f32>(a, a, a, 1.0); }
  var bg = params.bg.rgb;
  if (params.mode == 3u) { bg = textureSampleLevel(bg_tex, samp, uv, 0.0).rgb; }
  return vec4<f32>(fg.rgb * a + bg * (1.0 - a), 1.0);
}`
}

export const MODE_ID: Record<FullResMode['kind'], number> = { cutout: 0, alpha: 1, solid: 2, image: 3 }

export class CompositeFullResWebGPU implements FullResPresenter {
  private readonly device: GPUDevice
  private readonly sampler: GPUSampler
  private readonly uniform: GPUBuffer
  private readonly dummyBg: GPUTexture
  private pipe2d: GPURenderPipeline | null = null
  private pipeExt: GPURenderPipeline | null = null
  private staging: GPUTexture | null = null           // for VideoFrames whose import fails, and sources the Input op did not stage
  private bgTex: GPUTexture | null = null
  private bgFor: unknown = null

  constructor(
    private readonly backend: WebGPUBackend,
    private readonly alpha: Tensor,
    private readonly input: InputOp,
    private readonly target: 'main' | 'preview' = 'main',
  ) {
    this.device = backend.device
    this.sampler = this.device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' })
    this.uniform = this.device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    this.dummyBg = this.device.createTexture({ size: [1, 1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST })
  }

  private pipeline(external: boolean): GPURenderPipeline {
    const cached = external ? this.pipeExt : this.pipe2d
    if (cached) return cached
    const module = this.device.createShaderModule({ code: fullResShader(this.backend.dtype, external) })
    const p = this.device.createRenderPipeline({
      layout: 'auto', vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: this.backend.canvasFormat }] }, primitive: { topology: 'triangle-list' },
    })
    if (external) this.pipeExt = p; else this.pipe2d = p
    return p
  }

  private upload(src: ImageBitmap | OffscreenCanvas, tex: GPUTexture | null): GPUTexture {
    const w = src.width, h = src.height
    if (!tex || tex.width !== w || tex.height !== h) {
      tex?.destroy()
      tex = this.device.createTexture({ size: [w, h, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT })
    }
    this.device.queue.copyExternalImageToTexture({ source: src, flipY: false }, { texture: tex }, [w, h])
    return tex
  }

  // OFFCUT: `size`: the picture is written at a size we give (the cutout as grey, mode 'alpha'); without it, the frame's.
  run(src: ImageSource, mode: FullResMode, size?: { w: number; h: number }): void {
    const w = size?.w ?? (IS_VIDEO_FRAME(src) ? src.displayWidth : src.width), h = size?.h ?? (IS_VIDEO_FRAME(src) ? src.displayHeight : src.height)
    const canvas = this.backend.canvas
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h

    // frame binding: external texture for VideoFrames, else the Input op's staging texture (or our own upload)
    let frame: GPUBindingResource, external = false
    if (IS_VIDEO_FRAME(src)) { frame = this.device.importExternalTexture({ source: src }); external = true }
    else {
      const staged = (this.input as InputWebGPU).sourceTexture
      const tex = staged && staged.width === w && staged.height === h ? staged : (this.staging = this.upload(src, this.staging))
      frame = tex.createView()
    }
    let bg = this.dummyBg
    if (mode.kind === 'image') { if (this.bgFor !== mode.image) { this.bgTex = this.upload(mode.image, this.bgTex); this.bgFor = mode.image } bg = this.bgTex! }

    const ab = new ArrayBuffer(48)
    new Uint32Array(ab, 0, 5).set([w, h, this.alpha.w, this.alpha.h, MODE_ID[mode.kind]])
    const rgb = mode.kind === 'solid' ? mode.rgb : [0, 0, 0]
    new Float32Array(ab, 32, 4).set([rgb[0], rgb[1], rgb[2], 0])
    this.device.queue.writeBuffer(this.uniform, 0, ab)

    const pipeline = this.pipeline(external)
    const bindGroup = this.device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: frame }, { binding: 1, resource: this.sampler },
        { binding: 2, resource: { buffer: (this.alpha as WebGPUTensor).buffer } },
        { binding: 3, resource: { buffer: this.uniform } }, { binding: 4, resource: bg.createView() },
      ],
    })
    const enc = this.device.createCommandEncoder()
    const pass = enc.beginRenderPass({ colorAttachments: [{ view: this.backend.getCurrentDisplayTexture(this.target).createView(), clearValue: [0, 0, 0, 0], loadOp: 'clear', storeOp: 'store' }] })
    pass.setPipeline(pipeline); pass.setBindGroup(0, bindGroup); pass.draw(6); pass.end()
    this.device.queue.submit([enc.finish()])
  }
}
