// V6.11 (D-1185, D-1187, §7.3, §7.4; P574, P575): draws the short's picture
// on the graphics chip: a wall, and in front of it the person, cut out of the
// recording and standing at a given place. The wall is prepared once, with its
// light; what is blurred widely is blurred at a quarter or an eighth. It has a
// graphics device of its own: the model's is let go of when the pictures are cut.
//
// The picture for the encoder comes from this canvas, as an export's does.

import type { Light, Place, WallAsk } from "./bake-protocol";
import { type Size, Trouble } from "./cutter";
import { BLUR, CUT, JOIN, LIGHT, RESIZE, ROOM_NEAR } from "./look.wgsl";
import { type BakedSize, EDGE, grain, GRAIN, LOOK, type LookStrength, MOVE, recordingUnder, SHADOW, SHORT, touched, WALL, wallGain, wallLight, wallMove, wallUnder, type Window, WRAP } from "./look-numbers"; // prettier-ignore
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
  /** How far the camera has moved the room since the part began, in pixels of the recording (`CutFiles`). */
  shift?: readonly [number, number];
  /** Which picture of the short it is: the grain goes round by it. */
  n: number;
};

export type Compositor = {
  /** Of the baked size; it holds the last picture drawn until the next one. */
  canvas: OffscreenCanvas;
  /** The wall from now on, lit as the `old` one was; `area`: where its own light is measured. The picture stays the caller's. */
  setWall: (picture: ImageBitmap, area: WallAsk["area"], old: Light) => void;
  /** Throws a `Trouble` when the chip is lost or refused something. */
  draw: (standing: Standing) => void;
  /** Waits until the chip has done what it was given, and throws as `draw` does. */
  settled: () => Promise<void>;
  /** Gives back every texture, and the device. */
  close: () => void;
};

type Eight<T> = [T, T, T, T, T, T, T, T];
const HALF = "rgba16float" as const;
const BYTES = "rgba8unorm" as const;
// The browser's own flags, by their numbers in the standard: the page's types do not hold their names.
/** COPY_DST, TEXTURE_BINDING, RENDER_ATTACHMENT. */
const TEXTURE_USE = 0x02 | 0x04 | 0x10;
/** COPY_DST, UNIFORM. */
const BUFFER_USE = 0x08 | 0x40;

/** Opens a compositor for pictures of `size`. `look` is given only to compare a step alone. Throws a `Trouble`: `no_gpu` where the browser gives no graphics chip. */
export async function openCompositor(size: BakedSize, look: LookStrength = LOOK, gpu: GPU | undefined = navigator.gpu): Promise<Compositor> {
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
  const opened = await Promise.all([
    ...[pass(RESIZE, BYTES), pass(RESIZE, HALF), pass(BLUR, BYTES), pass(BLUR, HALF)],
    ...[pass(LIGHT, HALF), pass(ROOM_NEAR, HALF), pass(CUT, HALF), pass(JOIN, BYTES)],
  ]).catch((thrown: unknown) => {
    device.destroy();
    throw new Trouble("no_gpu", String(thrown));
  });
  if (context === null) {
    device.destroy();
    throw new Trouble("no_gpu", "no canvas");
  }
  const [resize, resizeHalf, blur, blurHalf, light, roomNear, cut, join] = opened as Eight<GPURenderPipeline>;
  context.configure({ device, format: BYTES, alphaMode: "opaque" });
  const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
  const again = device.createSampler({ magFilter: "linear", minFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" });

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
  /** Both ways of a blur, at its own size, by way of a second texture. `use` names its numbers. Answers the blurred one. */
  const blurred = (encoder: GPUCommandEncoder, use: string, from: GPUTexture, { sigma = 0, box = 0 }: { sigma?: number; box?: number }, only: readonly number[]): GPUTexture => {
    const pipeline = from.format === HALF ? blurHalf : blur;
    const between = texture(`${use} x`, { w: from.width, h: from.height }, from.format);
    const done = texture(`${use} y`, { w: from.width, h: from.height }, from.format);
    run(encoder, pipeline, between, from.createView(), numbers(`${use} x`, new Int32Array([1, 0]), floats(sigma, box, ...only)));
    run(encoder, pipeline, done, between.createView(), numbers(`${use} y`, new Int32Array([0, 1]), floats(sigma, box, ...only)));
    return done;
  };
  /** `from` at another size. `within`: the part of it that counts. */
  const resized = (encoder: GPUCommandEncoder, use: string, from: GPUTexture, into: Size, format: GPUTextureFormat, { x, y, step }: Window, within?: readonly number[]): GPUTexture => {
    const made = texture(use, into, format);
    run(encoder, format === HALF ? resizeHalf : resize, made, from.createView(), numbers(use, floats(x, y, step, 0, ...(within ?? [-1e9, -1e9, 1e9, 1e9]))));
    return made;
  };
  const part = ({ w, h }: Size, by: number): Size => ({ w: Math.ceil(w / by), h: Math.ceil(h / by) });

  // As far as the wall may move with the camera, and one more for the filter.
  const margin = Math.ceil(MOVE.most * size.scale) + 1;
  const wide: Size = { w: size.w + 2 * margin, h: size.h + 2 * margin };
  const COLOURS = [1, 1, 1, 0] as const;
  const CUTOUT = [0, 0, 0, 1] as const;

  const { tile, at: starts } = grain();
  const dots = texture("dots", { w: GRAIN.tile, h: GRAIN.tile }, BYTES);
  device.queue.writeTexture({ texture: dots }, Uint8Array.from({ length: tile.length * 4 }, (_, i) => tile[i >> 2] ?? 0), { bytesPerRow: GRAIN.tile * 4 }, [GRAIN.tile, GRAIN.tile]); // prettier-ignore

  /** The wall's own light, from a small drawing of it as it fills the picture. */
  const ownLight = (picture: ImageBitmap, area: WallAsk["area"]): Light => {
    const { w, h } = part(SHORT, 4);
    const { x, y, step } = wallUnder({ w: picture.width, h: picture.height }, size);
    const draw = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    if (draw === null) {
      throw new Trouble("failed", "no canvas");
    }
    draw.imageSmoothingQuality = "high";
    draw.drawImage(picture, x, y, size.w * step, size.h * step, 0, 0, w, h);
    return wallLight(draw.getImageData(0, 0, w, h).data, w, h, area);
  };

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
    return blurred(encoder, "planes", raw, { sigma: INSIDE_BLUR }, [0, 1, 0, 0]);
  };

  return {
    canvas,
    setWall: (picture, area, old) => {
      check();
      const { tinted, plain, own } = wallGain(old, ownLight(picture, area));
      const file = texture("wall file", { w: picture.width, h: picture.height }, BYTES);
      device.queue.copyExternalImageToTexture({ source: picture }, { texture: file }, [picture.width, picture.height]);
      const { x, y, step } = wallUnder({ w: picture.width, h: picture.height }, size);
      const encoder = device.createCommandEncoder();
      const filled = resized(encoder, "wall filled", file, wide, BYTES, { x: x - margin * step, y: y - margin * step, step });
      const soft = blurred(encoder, "wall soft", filled, { sigma: WALL.blur * size.scale }, COLOURS);
      const wall = texture("wall", wide, HALF);
      run(encoder, light, wall, soft.createView(), numbers("light", floats(...tinted, plain, own, 0, 0, 0)));
      const small = resized(encoder, "wall small", wall, part(wide, 4), HALF, { x: 0, y: 0, step: 4 });
      blurred(encoder, "wall wide", small, { sigma: (WRAP.wall * size.scale) / 4 }, COLOURS);
      device.queue.submit([encoder.finish()]);
      // Only the finished ones are needed from now on.
      ["wall file", "wall filled", "wall soft x", "wall soft y", "wall small", "wall wide x"].forEach(drop);
    },
    draw: ({ picture, matte, plane, place, shift = [0, 0], n }) => {
      check();
      const wall = kept.get("wall");
      const wallWide = kept.get("wall wide y");
      if (wall === undefined || wallWide === undefined) {
        throw new Trouble("failed", "no wall");
      }
      const recording: Size = { w: picture.displayWidth, h: picture.displayHeight };
      const under = recordingUnder(place, size);
      // What lies under the foot is not even read by the filter: it may be the recording's own captions.
      const shown = touched(under, size, { w: recording.w, h: Math.max(Math.min(Math.ceil(place.foot), recording.h), 1) }, FILTER_PX);
      const corner = { x: under.x - shown.x, y: under.y - shown.y };
      const within = [-shown.x, -shown.y, recording.w - shown.x, recording.h - shown.y];
      const encoder = device.createCommandEncoder();
      const planes = planesOf(encoder, plane);

      // Sizes on the recording's side are for one of 1080, and grow with it.
      const k = Math.min(recording.w, recording.h) / SHORT.w;
      const by = 4 * Math.max(Math.round(k), 1);
      const seen = [device.importExternalTexture({ source: picture }), device.importExternalTexture({ source: matte }), planes.createView(), sampler];
      const about = numbers("cut", new Int32Array([shown.x, shown.y]), floats(recording.w, recording.h), new Int32Array([shown.w, shown.h]), floats(by, look.edge));
      const near = texture("room", part(shown, by), HALF);
      run(encoder, roomNear, near, ...seen, about);
      const room = blurred(encoder, "room near", near, { box: (EDGE.room * k) / by }, [1, 1, 1, 1]);
      const person = texture("person", shown, HALF);
      run(encoder, cut, person, ...seen, about, room.createView());

      // The cutout as it stands in the short, small: a little blurred for the light around it, much for its shadow.
      const quarter = resized(encoder, "quarter", person, part(size, 4), BYTES, { ...corner, step: 4 * under.step }, within);
      const eighth = resized(encoder, "eighth", quarter, part(size, 8), BYTES, { x: 0, y: 0, step: 2 });
      const around = blurred(encoder, "around", quarter, { sigma: (WRAP.edge * size.scale) / 4 }, CUTOUT);
      const shade = blurred(encoder, "shade", eighth, { sigma: (SHADOW.blur * size.scale) / 8 }, CUTOUT);

      const move = wallMove(shift, place, size);
      const start = starts[n % starts.length] ?? { x: 0, y: 0 };
      const strengths = [look.lift, look.shadow, look.wrap, look.grain / GRAIN.steps, 0, start.x, start.y, 0, 0];
      run(
        encoder,
        join,
        context.getCurrentTexture(),
        ...[person, wall, wallWide, around, shade, dots].map((one) => one.createView()),
        sampler,
        again,
        numbers("join", floats(corner.x, corner.y, under.step, margin, ...within, move.x, move.y, size.scale, ...strengths)),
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
