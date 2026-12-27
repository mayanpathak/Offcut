// V6.11 (D-1185, §7.3, §7.4; P574): draws the short's picture on the graphics
// chip: a wall, and in front of it the person, cut out of the recording and
// standing at a given place. The wall is prepared once; a frame is two passes
// (P575 adds the edge, the shadow, the light and the grain). It has a graphics
// device of its own: the model's is let go of as soon as the pictures are cut.
//
// The picture for the encoder comes from this canvas, as an export's does.

import type { Place } from "./bake-protocol";
import { type Size, Trouble } from "./cutter";
import { BLUR, CUT, FILL, JOIN } from "./look.wgsl";
import { type BakedSize, MOVE, recordingUnder, touched, WALL, wallUnder } from "./look-numbers";
import { INSIDE, LOOSE } from "./repair";

/** The small plane's "inside" is blurred by this before it is scaled up (§7.2, 4). */
const INSIDE_BLUR = 2;
/** What the cubic filter reads beyond its place. */
const FILTER_PX = 3;

/** One frame's pictures. They stay the caller's to close, after `draw` has returned. */
export type Standing = {
  /** The recording's picture, upright. */
  picture: VideoFrame;
  /** Its cutout, grey, of the same shape; it may be smaller. */
  matte: VideoFrame;
  /** What the clean-up says of it (`repair.ts`); without one the matte is taken as it is. */
  plane?: Size & { data: Uint8Array };
  place: Place;
};

export type Compositor = {
  /** Of the baked size; it holds the last picture drawn until the next one. */
  canvas: OffscreenCanvas;
  /** The wall from now on. The picture stays the caller's. */
  setWall: (picture: ImageBitmap) => void;
  /** Throws a `Trouble` when the chip is lost or refused something. */
  draw: (standing: Standing) => void;
  /** Waits until the chip has done what it was given, and throws as `draw` does. */
  settled: () => Promise<void>;
  /** Gives back every texture, and the device. */
  close: () => void;
};

const HALF = "rgba16float" as const;
const BYTES = "rgba8unorm" as const;
// The browser's own flags, by their numbers in the standard: the page's types do not hold their names.
/** COPY_DST, TEXTURE_BINDING, RENDER_ATTACHMENT. */
const TEXTURE_USE = 0x02 | 0x04 | 0x10;
/** COPY_DST, UNIFORM. */
const BUFFER_USE = 0x08 | 0x40;

/** Opens a compositor for pictures of `size`. Throws a `Trouble`: `no_gpu` where the browser gives no graphics chip. */
export async function openCompositor(size: BakedSize, gpu: GPU | undefined = navigator.gpu): Promise<Compositor> {
  const adapter = await gpu?.requestAdapter().catch(() => null);
  if (adapter === undefined || adapter === null) {
    throw new Trouble("no_gpu");
  }
  // A recording may be wider than what every chip must take.
  const { maxTextureDimension2D } = adapter.limits;
  const device = await adapter.requestDevice({ requiredLimits: { maxTextureDimension2D } }).catch((thrown: unknown) => {
    throw new Trouble("no_gpu", String(thrown));
  });
  let trouble: Trouble | undefined;
  let isClosed = false;
  void device.lost.then(({ message }) => (trouble ??= new Trouble("gpu_lost", message)));
  device.addEventListener("uncapturederror", ({ error }) => (trouble ??= new Trouble("failed", error.message)));
  const check = (): void => {
    if (isClosed) {
      throw new Trouble("cancelled");
    }
    if (trouble !== undefined) {
      throw trouble;
    }
  };

  const pass = (code: string, format: GPUTextureFormat): Promise<GPURenderPipeline> => {
    const module = device.createShaderModule({ code });
    return device.createRenderPipelineAsync({ layout: "auto", vertex: { module }, fragment: { module, targets: [{ format }] } });
  };
  const canvas = new OffscreenCanvas(size.w, size.h);
  const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
  const opened = await Promise.all([pass(FILL, BYTES), pass(BLUR, BYTES), pass(BLUR, HALF), pass(CUT, HALF), pass(JOIN, BYTES)]).catch((thrown: unknown) => {
    device.destroy();
    throw new Trouble("no_gpu", String(thrown));
  });
  if (context === null) {
    device.destroy();
    throw new Trouble("no_gpu", "no canvas");
  }
  const [fill, blur, blurHalf, cut, join] = opened;
  context.configure({ device, format: BYTES, alphaMode: "opaque" });
  const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });

  /** Textures by their use, each made again only when its size changes. */
  const kept = new Map<string, GPUTexture>();
  const texture = (use: string, { w, h }: Size, format: GPUTextureFormat): GPUTexture => {
    const old = kept.get(use);
    if (old?.width === w && old.height === h) {
      return old;
    }
    old?.destroy();
    const made = device.createTexture({ size: [w, h], format, usage: TEXTURE_USE });
    kept.set(use, made);
    return made;
  };
  const drop = (use: string): void => {
    kept.get(use)?.destroy();
    kept.delete(use);
  };
  const buffers = new Map<string, GPUBuffer>();
  /** A pass's numbers: whole ones are given as an `Int32Array`. */
  const numbers = (use: string, ...parts: (Float32Array<ArrayBuffer> | Int32Array<ArrayBuffer>)[]): GPUBindingResource => {
    const length = parts.reduce((sum, { byteLength }) => sum + byteLength, 0);
    let buffer = buffers.get(use);
    if (buffer === undefined) {
      buffer = device.createBuffer({ size: length, usage: BUFFER_USE });
      buffers.set(use, buffer);
    }
    let at = 0;
    for (const part of parts) {
      device.queue.writeBuffer(buffer, at, part);
      at += part.byteLength;
    }
    return { buffer };
  };
  const floats = (...values: number[]): Float32Array<ArrayBuffer> => new Float32Array(values);

  const run = (encoder: GPUCommandEncoder, pipeline: GPURenderPipeline, into: GPUTexture, ...resources: GPUBindingResource[]): void => {
    const drawing = encoder.beginRenderPass({ colorAttachments: [{ view: into.createView(), loadOp: "clear", storeOp: "store" }] });
    drawing.setPipeline(pipeline);
    drawing.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: resources.map((resource, binding) => ({ binding, resource })) }));
    drawing.draw(3);
    drawing.end();
  };
  /** One way of a blur. `use` names its numbers. */
  const blurred = (encoder: GPUCommandEncoder, use: string, from: GPUTexture, into: GPUTexture, way: "x" | "y", sigma: number, only: readonly number[], toLinear = false): void => {
    const along = way === "x" ? [1, 0] : [0, 1];
    run(encoder, into.format === HALF ? blurHalf : blur, into, from.createView(), numbers(use, new Int32Array(along), floats(sigma, toLinear ? 1 : 0, ...only)));
  };

  // As far as the wall may move with the camera, and one more for the filter.
  const margin = Math.ceil(MOVE.most * size.scale) + 1;
  const wide: Size = { w: size.w + 2 * margin, h: size.h + 2 * margin };
  const ALL = [1, 1, 1, 0] as const;

  const planesOf = (encoder: GPUCommandEncoder, plane: Standing["plane"]): GPUTexture => {
    // Without a plane: all of the matte, and nothing more.
    const { w, h, data } = plane ?? { w: 1, h: 1, data: new Uint8Array(1) };
    const both = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      both[i * 4] = data[i] === LOOSE ? 0 : 255;
      both[i * 4 + 1] = data[i] === INSIDE ? 255 : 0;
    }
    const raw = texture("planes", { w, h }, BYTES);
    device.queue.writeTexture({ texture: raw }, both, { bytesPerRow: w * 4 }, [w, h]);
    if (plane === undefined) {
      return raw;
    }
    const half = texture("planes x", { w, h }, BYTES);
    const done = texture("planes y", { w, h }, BYTES);
    blurred(encoder, "planes x", raw, half, "x", INSIDE_BLUR, [0, 1, 0, 0]);
    blurred(encoder, "planes y", half, done, "y", INSIDE_BLUR, [0, 1, 0, 0]);
    return done;
  };

  return {
    canvas,
    setWall: (picture) => {
      check();
      const file = texture("wall file", { w: picture.width, h: picture.height }, BYTES);
      device.queue.copyExternalImageToTexture({ source: picture }, { texture: file }, [picture.width, picture.height]);
      const { x, y, step } = wallUnder({ w: picture.width, h: picture.height }, size);
      const encoder = device.createCommandEncoder();
      const filled = texture("wall filled", wide, BYTES);
      const half = texture("wall x", wide, BYTES);
      run(encoder, fill, filled, file.createView(), numbers("fill", floats(x - margin * step, y - margin * step, step, 0)));
      blurred(encoder, "wall x", filled, half, "x", WALL.blur * size.scale, ALL);
      blurred(encoder, "wall y", half, texture("wall", wide, HALF), "y", WALL.blur * size.scale, ALL, true);
      device.queue.submit([encoder.finish()]);
      // Only the finished one is needed from now on.
      ["wall file", "wall filled", "wall x"].forEach(drop);
    },
    draw: ({ picture, matte, plane, place }) => {
      check();
      const wall = kept.get("wall");
      if (wall === undefined) {
        throw new Trouble("failed", "no wall");
      }
      const recording: Size = { w: picture.displayWidth, h: picture.displayHeight };
      const under = recordingUnder(place, size);
      // What lies under the foot is not even read by the filter: it may be the recording's own captions.
      const part = touched(under, size, { w: recording.w, h: Math.max(Math.min(Math.ceil(place.foot), recording.h), 1) }, FILTER_PX);
      const encoder = device.createCommandEncoder();
      const planes = planesOf(encoder, plane);
      const person = texture("person", part, HALF);
      run(
        encoder,
        cut,
        person,
        device.importExternalTexture({ source: picture }),
        device.importExternalTexture({ source: matte }),
        planes.createView(),
        sampler,
        numbers("cut", new Int32Array([part.x, part.y]), floats(recording.w, recording.h)),
      );
      run(
        encoder,
        join,
        context.getCurrentTexture(),
        person.createView(),
        wall.createView(),
        sampler,
        numbers("join", floats(under.x - part.x, under.y - part.y, under.step, margin, -part.x, -part.y, recording.w - part.x, recording.h - part.y)),
      );
      device.queue.submit([encoder.finish()]);
    },
    settled: async () => {
      await device.queue.onSubmittedWorkDone();
      check();
    },
    close: () => {
      isClosed = true;
      kept.forEach((one) => one.destroy());
      kept.clear();
      buffers.forEach((one) => one.destroy());
      buffers.clear();
      context.unconfigure();
      device.destroy();
    },
  };
}
