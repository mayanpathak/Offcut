// @ts-nocheck
import type { Tensor, WarpParams, MLBuffer } from "../../../backend";
import type { WebGPUBackend } from "../index";
import { type WebGPUTensor, WebGPUOp } from "../base_webgpu_op";
import f32Src from "../shaders/warp.wgsl?raw";
import f16Src from "../shaders/warp_f16.wgsl?raw";

// Bilinear gather-warp. Binding order (inputs → uniforms → output):
// 0 source, 1 flow, 2 params, 3 output.
export class WarpWebGPU extends WebGPUOp {
  readonly inputs: Tensor[];
  readonly weights: MLBuffer[] = [];
  readonly output: WebGPUTensor;
  protected dispatch: [number, number, number];
  shader: string;

  constructor(backend: WebGPUBackend, source: Tensor, flow: Tensor, params: WarpParams) {
    super(backend);
    this.shader = backend.dtype === "f16" ? f16Src : f32Src;

    this.output = backend.tensor(source.h, source.w, source.c);
    this.inputs = [source, flow];

    this.createUniform("params", "Params");
    const u = new Uint32Array(4);              // { h, w: u32, flow_scale: f32, groups: u32 }
    u[0] = source.h;
    u[1] = source.w;
    new Float32Array(u.buffer)[2] = params.flowScale;
    u[3] = source.c / 4;
    this.setUniform("params", u);

    this.defaultSetup();
    this.dispatch = [Math.ceil(source.w / 8), Math.ceil(source.h / 8), source.c / 4];
  }
}
