// @ts-nocheck
import type { Tensor, MLBuffer } from "../../../backend";
import type { Conv2DWeights } from "../../../weights";
import type { WebGPUBackend } from "../index";
import { type WebGPUTensor, WebGPUOp } from "../base_webgpu_op";
import convExpandF32Src from "../shaders/conv_expand.wgsl?raw";
import convExpandF16Src from "../shaders/conv_expand_f16.wgsl?raw";
import { toUploadView, padToVec4 } from "../../../../utils/weights";

// Bespoke N→2 conv 3×3 (pad 1) + relu (wrapper expand_feat). Output is a
// 4-channel carrier tensor with the 2 native channels in .xy (.zw = 0).
// weights.weights = 9 * in_groups mat4x2 (8 floats each); weights.bias = 2.
export class ConvExpandWebGPU extends WebGPUOp {
  readonly inputs: Tensor[];
  readonly weights: MLBuffer[];
  readonly output: WebGPUTensor;
  protected dispatch: [number, number, number];
  shader: string;

  constructor(backend: WebGPUBackend, input: Tensor, w: Conv2DWeights) {
    super(backend);
    this.shader = backend.dtype === "f16" ? convExpandF16Src : convExpandF32Src;

    const inGroups = input.c / 4;

    this.output  = backend.tensor(input.h, input.w, 4);
    this.inputs  = [input];
    this.weights = [
      backend.upload(toUploadView(w.weights)),
      backend.upload(padToVec4(w.bias)),
    ];

    this.createUniform("params", "Params");
    this.setUniform("params", new Uint32Array([input.h, input.w, inGroups, 0]));

    this.defaultSetup();

    this.dispatch = [Math.ceil(input.w / 8), Math.ceil(input.h / 8), 1];
  }
}
