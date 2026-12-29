// @ts-nocheck
import type { Tensor, MLBuffer, UpsampleParams } from "../../../backend";
import type { WebGPUBackend } from "../index";
import { type WebGPUTensor, WebGPUOp } from "../base_webgpu_op";
import upsampleSigmoidF32Src from "../shaders/upsample_sigmoid.wgsl?raw";
import upsampleSigmoidF16Src from "../shaders/upsample_sigmoid_f16.wgsl?raw";

export class UpsampleSigmoidWebGPU extends WebGPUOp {
  readonly inputs: Tensor[];
  readonly weights: MLBuffer[] = [];
  readonly output: WebGPUTensor;
  protected dispatch: [number, number, number];
  shader: string;

  constructor(backend: WebGPUBackend, input: Tensor, params: UpsampleParams) {
    super(backend);
    this.shader = backend.dtype === "f16" ? upsampleSigmoidF16Src : upsampleSigmoidF32Src;

    const channelGroups = input.c / 4;

    this.output = backend.tensor(params.outH, params.outW, input.c);
    this.inputs = [input];

    this.createUniform("params", "Params");
    this.setUniform("params", new Uint32Array([
      input.h, input.w, params.outH, params.outW,
      channelGroups, 0, 0, 0,
    ]));

    this.defaultSetup();

    this.dispatch = [Math.ceil(params.outW / 8), Math.ceil(params.outH / 8), channelGroups];
  }
}
