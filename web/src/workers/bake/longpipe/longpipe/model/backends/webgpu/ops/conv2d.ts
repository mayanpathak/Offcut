// @ts-nocheck
import type { Tensor, Conv2dParams } from "../../../backend";
import type { Conv2DWeights } from "../../../weights";
import type { WebGPUBackend } from "../index";
import { type WebGPUTensor, WebGPUOp } from "../base_webgpu_op";
// Output-channel-blocked (K=2) conv2d: each thread computes 2 output channel-
// groups for one pixel, reusing each input load across them. Output-identical to
// the plain conv2d shader (verified ≤1 ULP). K=2 (vs K=4) halves the per-thread
// accumulator register pressure.
import conv2dF32Src from "../shaders/conv2d_cblock2.wgsl?raw";
import conv2dF16Src from "../shaders/conv2d_cblock2_f16.wgsl?raw";
import { convOutSize, resolvePad } from "./conv_utils";
import { toUploadView } from "../../../../utils/weights";

export class Conv2DWebGPU extends WebGPUOp {
  readonly inputs: Tensor[];
  readonly weights: import("~/longpipe/model/backend").MLBuffer[];
  readonly output: WebGPUTensor;
  protected dispatch: [number, number, number];
  shader: string;

  constructor(backend: WebGPUBackend, input: Tensor, w: Conv2DWeights, params: Conv2dParams) {
    super(backend);
    this.shader = backend.dtype === "f16" ? conv2dF16Src : conv2dF32Src;

    const outH = convOutSize(input.h, params.kernel, params.stride, params.padding);
    const outW = convOutSize(input.w, params.kernel, params.stride, params.padding);
    const inGroups  = input.c / 4;
    const outGroups = params.outChannels / 4;
    const padTop  = resolvePad(params.padding, input.h, outH, params.kernel, params.stride);
    const padLeft = resolvePad(params.padding, input.w, outW, params.kernel, params.stride);

    this.output  = backend.tensor(outH, outW, params.outChannels);
    this.inputs  = [input];
    this.weights = [backend.upload(toUploadView(w.weights)), backend.upload(toUploadView(w.bias))];

    this.createUniform("params", "Params");
    this.setUniform("params", new Uint32Array([
      input.h, input.w, outH, outW,
      inGroups, outGroups,
      params.kernel, params.kernel,
      params.stride, padTop, padLeft,
      params.activation === "relu6" ? 1 : params.activation === "relu" ? 2 : params.activation === "leaky" ? 3 : 0,
    ]));

    this.defaultSetup();

    // K=2 channel-blocking: one thread per 2 output channel-groups → ceil(outGroups/2) in z.
    this.dispatch = [Math.ceil(outW / 8), Math.ceil(outH / 8), Math.ceil(outGroups / 2)];
  }
}
