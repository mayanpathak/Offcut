// @ts-nocheck
import type { Tensor, MLBuffer, UpsampleParams } from "../../../backend";
import type { WebGPUBackend } from "../index";
import { type WebGPUTensor, WebGPUOp } from "../base_webgpu_op";
import bilinearF32Src from "../shaders/bilinear_upsample.wgsl?raw";
import bilinearF16Src from "../shaders/bilinear_upsample_f16.wgsl?raw";

export class BilinearUpsampleWebGPU extends WebGPUOp {
  readonly inputs: Tensor[];
  readonly weights: MLBuffer[] = [];
  readonly output: WebGPUTensor;
  protected dispatch: [number, number, number];
  shader: string;

  constructor(backend: WebGPUBackend, input: Tensor, params: UpsampleParams) {
    super(backend);
    this.shader = backend.dtype === "f16" ? bilinearF16Src : bilinearF32Src;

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
