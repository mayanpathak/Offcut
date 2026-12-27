// @ts-nocheck
import type { Tensor, UpsampleParams, MLBuffer } from "../../../backend";
import type { WebGPUBackend } from "../index";
import { type WebGPUTensor, WebGPUOp } from "../base_webgpu_op";
import f32Src from "../shaders/crop.wgsl?raw";
import f16Src from "../shaders/crop_f16.wgsl?raw";

export class CropWebGPU extends WebGPUOp {
  readonly inputs: Tensor[];
  readonly weights: MLBuffer[] = [];
  readonly output: WebGPUTensor;
  protected dispatch: [number, number, number];
  shader: string;

  constructor(backend: WebGPUBackend, input: Tensor, params: UpsampleParams) {
    super(backend);
    this.shader = backend.dtype === "f16" ? f16Src : f32Src;

    const groups = input.c / 4;
    this.output = backend.tensor(params.outH, params.outW, input.c);
    this.inputs = [input];

    this.createUniform("params", "Params");
    this.setUniform("params", new Uint32Array([input.w, params.outH, params.outW, groups]));

    this.defaultSetup();
    this.dispatch = [Math.ceil(params.outW / 8), Math.ceil(params.outH / 8), groups];
  }
}
