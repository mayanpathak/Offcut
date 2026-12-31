// App (D-1086, AP-23): an HDR recording on an Android phone, shown in normal colour. Chrome gives an HDR picture (HLG or
// PQ) to the graphics card unconverted: the file's own values, in Rec. 709 primaries, pushed once through the sRGB curve.
// Drawn as they are they look grey and washed out (measured, TE-74). So here that is undone and the picture is made
// normal: the file's curve to light, normal white at 203 nits, Rec. 709 colours, a soft roll-off above white. Some phones'
// video hardware also reads the file with an older colour matrix; one small known picture, decoded once, tells which.
// On a computer, and for a frame in normal colour, nothing here does anything: the frame goes through as the same object.

import { onPhone } from "../../wasm/phone-engine";

export type HdrCurve = "hlg" | "pq";
export type Rgb = readonly [number, number, number];
export type Matrix = readonly [Rgb, Rgb, Rgb];

// --- The arithmetic, in light relative to normal white ----------------------

/** Normal white, in nits, inside an HDR picture (ITU-R BT.2408). */
const WHITE_NITS = 203;
/** What an HLG picture's full signal means on its reference display, in nits, and that display's system gamma less 1 (BT.2100). */
const HLG_PEAK_NITS = 1000;
const HLG_GAMMA_LESS_1 = 0.2;
/** Up to here a picture is kept as it is; what is brighter is rolled off, and `PEAK` becomes full white. */
const KNEE = 0.8;
const PEAK = HLG_PEAK_NITS / WHITE_NITS;
/** The brightest stored value that is told from full white: all of HLG's, and PQ's for 1,000 nits, what phones film up to. */
const TOP: Record<HdrCurve, number> = { hlg: 1, pq: 0.7518 };
/** What a normal video's values are made with (BT.1886). */
const VIDEO_GAMMA = 2.4;

const LUMA_2020: Rgb = [0.2627, 0.678, 0.0593];
const TO_709: Matrix = [[1.6605, -0.5876, -0.0728], [-0.1246, 1.1329, -0.0083], [-0.0182, -0.1006, 1.1187]];
const TO_2020: Matrix = [[0.6274, 0.3293, 0.0433], [0.0691, 0.9195, 0.0114], [0.0164, 0.088, 0.8956]];

const dot = (a: Rgb, b: Rgb): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const times = (m: Matrix, v: Rgb): Rgb => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const each = (v: Rgb, f: (x: number) => number): Rgb => [f(v[0]), f(v[1]), f(v[2])];
const unit = (x: number): number => Math.min(1, Math.max(0, x));

/** The part of `toLight` each of the three values has to itself: PQ's light, HLG's scene. */
function alone(curve: HdrCurve, x: number): number {
  if (curve === "hlg") {
    return x <= 0.5 ? (x * x) / 3 : (Math.exp((x - 0.55991073) / 0.17883277) + 0.28466892) / 12;
  }
  const m = x ** (1 / 78.84375);
  return (Math.max(m - 0.8359375, 0) / (18.8515625 - 18.6875 * m)) ** (1 / 0.1593017578125) * (10_000 / WHITE_NITS);
}

/** The part the three have together: an HLG display's gain follows the brightness. */
function together(curve: HdrCurve, v: Rgb): Rgb {
  if (curve === "pq") {
    return v;
  }
  const gain = Math.max(dot(v, LUMA_2020), 1e-6) ** HLG_GAMMA_LESS_1 * PEAK;
  return [v[0] * gain, v[1] * gain, v[2] * gain];
}

/** A picture's stored values (0 to 1) as light, 1 being normal white. */
export function toLight(curve: HdrCurve, signal: Rgb): Rgb {
  return together(curve, each(signal, (x) => alone(curve, x)));
}

/** The brightest of a colour's three parts, rolled off above `KNEE`: smooth there, and full white at `PEAK`. */
export function rolledOff(top: number): number {
  if (top <= KNEE) {
    return top;
  }
  const over = (x: number): number => (x - KNEE) / (x - KNEE + (1 - KNEE));
  return Math.min(1, KNEE + ((1 - KNEE) * over(top)) / over(PEAK));
}

/** Light in Rec. 2020 as a normal video's values. The hue is kept: all three parts are rolled off alike. */
function asVideo(light: Rgb): Rgb {
  const [r, g, b] = times(TO_709, light);
  const top = Math.max(r, g, b);
  const scale = top <= KNEE ? 1 : rolledOff(top) / top;
  return [unit(r * scale) ** (1 / VIDEO_GAMMA), unit(g * scale) ** (1 / VIDEO_GAMMA), unit(b * scale) ** (1 / VIDEO_GAMMA)];
}

/** An HDR picture's stored values (Rec. 2020, 0 to 1) as a normal video's (Rec. 709, 0 to 1). */
export function toNormal(curve: HdrCurve, signal: Rgb): Rgb {
  return asVideo(toLight(curve, each(signal, (x) => Math.min(x, TOP[curve]))));
}

/** The stored values out of what Chrome hands over: the sRGB curve taken off, and the primaries turned back. */
export function storedValues(handed: Rgb): Rgb {
  const flat = each(handed, (x) => {
    const a = Math.abs(x);
    return Math.sign(x) * (a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4);
  });
  return each(times(TO_2020, flat), unit);
}

// --- How the device's video hardware reads HDR --------------------------------

/** A colour standard's weights of red and blue in the brightness. */
type Weights = { red: number; blue: number };
const BT2020: Weights = { red: 0.2627, blue: 0.0593 };
/** An HDR file is written with BT.2020's; a device may read it with an older standard's (the Galaxy M13: BT.601). */
const READ_WITH: readonly Weights[] = [BT2020, { red: 0.299, blue: 0.114 }, { red: 0.2126, blue: 0.0722 }];

/** What a device does to an HDR picture: the matrix it reads it with, and whether it drops the two lowest of its ten bits. */
export type Reading = { with: Weights; dropsBits: boolean };
/** What brings the values such a device gives back to the file's own: `turn` first, then `add`. */
export type Correction = { turn: Matrix; add: Rgb };

/** What the known picture's four quarters hold, as the file's 10-bit codes: a red, a green, a blue and a grey, the two lowest bits all set. */
export const KNOWN_CODES: readonly Rgb[] = [[343, 459, 715], [507, 367, 327], [263, 715, 499], [503, 515, 515]];

/** A brightness and two colour differences as red, green and blue. */
function fromYuv(w: Weights, [y, u, v]: Rgb): Rgb {
  const green = 1 - w.red - w.blue;
  const r = y + 2 * (1 - w.red) * v;
  const b = y + 2 * (1 - w.blue) * u;
  return [r, (y - w.red * r - w.blue * b) / green, b];
}

function toYuv(w: Weights, [r, g, b]: Rgb): Rgb {
  const y = w.red * r + (1 - w.red - w.blue) * g + w.blue * b;
  return [y, (b - y) / (2 * (1 - w.blue)), (r - y) / (2 * (1 - w.red))];
}

/** The 10-bit codes as a device that reads so gives them. */
export function readAs(reading: Reading, codes: Rgb): Rgb {
  const kept = reading.dropsBits ? each(codes, (c) => Math.floor(c / 4) * 4) : codes;
  return fromYuv(reading.with, [(kept[0] - 64) / 876, (kept[1] - 512) / 896, (kept[2] - 512) / 896]);
}

/** How this device reads, by what it made of the known picture; with nothing read, the way the file says. */
export function readingOf(read: readonly Rgb[]): Reading {
  let best: Reading = { with: BT2020, dropsBits: false };
  let least = Number.POSITIVE_INFINITY;
  for (const way of READ_WITH.flatMap((w) => [{ with: w, dropsBits: false }, { with: w, dropsBits: true }])) {
    let far = 0;
    KNOWN_CODES.forEach((codes, i) => {
      const want = readAs(way, codes);
      const got = read[i] ?? [0, 0, 0];
      far += (got[0] - want[0]) ** 2 + (got[1] - want[1]) ** 2 + (got[2] - want[2]) ** 2;
    });
    if (read.length > 0 && far < least) {
      least = far;
      best = way;
    }
  }
  return best;
}

export function correctionOf(reading: Reading): Correction {
  const column = (v: Rgb): Rgb => fromYuv(BT2020, toYuv(reading.with, v));
  const [r, g, b] = [column([1, 0, 0]), column([0, 1, 0]), column([0, 0, 1])];
  // Two dropped bits hold one and a half on average.
  const lost = reading.dropsBits ? 1.5 : 0;
  return {
    turn: [[r[0], g[0], b[0]], [r[1], g[1], b[1]], [r[2], g[2], b[2]]],
    add: fromYuv(BT2020, [lost / 876, lost / 896, lost / 896]),
  };
}

/** One 10-bit HEVC picture of 256 x 256 with `KNOWN_CODES` in its quarters, HLG, Rec. 2020 (made by the kit's `hdr-probe.py`). */
const KNOWN_PICTURE =
  "AAAAAUABDAH//wIgAAADAJAAAAMAAAMAPJWYCQAAAAFCAQECIAAAAwCQAAADAAADADygCAgEBNllZpJMrmoSJBIIAAADAAgAAAMA8EAAAAABRAHBcaMSAAABTgGTARKAAAABKAGvBnIa/WmAYWbVf2/f///Dafof0+mYDvc08soVRuJ7R2X/6F3//9NOv//YD3Py7YfLdDbmUyySHJEyGDD3nQHdiqtLEtV/GDEruHIeATY8ddRkUqTqEAb+Oz3AV92HFi+EBXaU01T6n6bwABWQBb/0N9oCWR/Ufn//0uUXnBv/EEoT/6alhv/6h3x5X3uEm6p+/ogcxkG9AAAfZ6yIjn1Jh8VOza2tTalWJoRsvi7uYZGqAVftPB+qsfxYPt/dems1aIDoeJZAAPeA";
const KNOWN_SIZE = 256;
/** A picture nobody decodes in this time says nothing: the file is then taken to be read the way it says. */
const KNOWN_WAIT_MS = 3_000;

// --- On the graphics card -----------------------------------------------------

/**
 * The arithmetic above, worked out once for `SIDE` steps of red, green and blue and looked up for each point: on a slow
 * phone a frame then costs no more than the copy it replaces, and 25 ms more with the arithmetic itself there.
 */
const SIDE = 49;
/** The table's bytes, from black to `TOP`: red moves fastest, four bytes a step. */
export function lookupTable(curve: HdrCurve): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(SIDE ** 3 * 4);
  const steps = Array.from({ length: SIDE }, (_, i) => alone(curve, (i * TOP[curve]) / (SIDE - 1)));
  let at = 0;
  for (const b of steps) {
    for (const g of steps) {
      for (const r of steps) {
        const [x, y, z] = asVideo(together(curve, [r, g, b]));
        bytes[at] = Math.round(x * 255);
        bytes[at + 1] = Math.round(y * 255);
        bytes[at + 2] = Math.round(z * 255);
        bytes[at + 3] = 255;
        at += 4;
      }
    }
  }
  return bytes;
}

const row = (v: Rgb): string => `vec3f(${v.map((x) => x.toFixed(6)).join(", ")})`;

/** What Chrome hands over, as the values the device read (`storedValues`, before its limits). */
const UNDO = `
fn undo(handed: vec3f) -> vec3f {
  let a = abs(handed);
  let even = sign(handed) * select(pow((a + 0.055) / 1.055, vec3f(2.4)), a / 12.92, a <= vec3f(0.04045));
  return vec3f(${TO_2020.map((r) => `dot(even, ${row(r)})`).join(", ")});
}`;

/** One triangle over the whole picture, and the fragment that turns the frame into normal colour. */
function shader(curve: HdrCurve, { turn, add }: Correction): string {
  return `
@group(0) @binding(0) var grid: sampler;
@group(0) @binding(1) var frame: texture_external;
@group(0) @binding(2) var table: texture_3d<f32>;
struct Corner { @builtin(position) at: vec4f, @location(0) uv: vec2f };
@vertex fn corner(@builtin(vertex_index) i: u32) -> Corner {
  let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Corner(vec4f(q * 2.0 - 1.0, 0.0, 1.0), vec2f(q.x, 1.0 - q.y));
}
${UNDO}
@fragment fn normal(c: Corner) -> @location(0) vec4f {
  let read = undo(textureSampleBaseClampToEdge(frame, grid, c.uv).rgb);
  let own = vec3f(${turn.map((r) => `dot(read, ${row(r)})`).join(", ")}) + ${row(add)};
  let step = clamp(own / ${TOP[curve]}, vec3f(0.0), vec3f(1.0));
  return vec4f(textureSampleLevel(table, grid, step * ${((SIDE - 1) / SIDE).toFixed(6)} + ${(0.5 / SIDE).toFixed(6)}, 0.0).rgb, 1.0);
}`;
}

/** Reads the middle of the known picture's four quarters. */
const READ_KNOWN = `
@group(0) @binding(0) var grid: sampler;
@group(0) @binding(1) var frame: texture_external;
@group(0) @binding(2) var<storage, read_write> out: array<vec4f, 4>;
${UNDO}
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) g: vec3u) {
  let uv = vec2f(f32(g.x % 2u), f32(g.x / 2u)) * 0.5 + 0.25;
  out[g.x] = vec4f(undo(textureSampleBaseClampToEdge(frame, grid, uv).rgb), 1.0);
}`;

/** The standard's own numbers (WebGPU: `GPUBufferUsage`, `GPUTextureUsage`, `GPUMapMode`): the DOM's types do not name them. */
const MAP_READ = 1;
const COPY_SRC = 4;
const COPY_DST = 8;
const STORAGE = 128;
const MAP_MODE_READ = 1;
const COPY_TO_TEXTURE = 2;
const SAMPLED = 4;

async function decodeKnown(): Promise<VideoFrame | undefined> {
  let picture: VideoFrame | undefined;
  const decoder = new VideoDecoder({
    output: (frame) => {
      picture?.close();
      picture = frame;
    },
    // The flush below fails with it.
    error: () => undefined,
  });
  const late = new Promise<void>((resolve) => {
    setTimeout(resolve, KNOWN_WAIT_MS);
  });
  try {
    decoder.configure({ codec: "hvc1.2.4.L30.B0", codedWidth: KNOWN_SIZE, codedHeight: KNOWN_SIZE });
    decoder.decode(new EncodedVideoChunk({ type: "key", timestamp: 0, data: Uint8Array.from(atob(KNOWN_PICTURE), (c) => c.charCodeAt(0)) }));
    await Promise.race([decoder.flush(), late]);
  } finally {
    if (decoder.state !== "closed") {
      decoder.close();
    }
  }
  return picture;
}

async function readKnown(gpu: GPUDevice, grid: GPUSampler): Promise<Rgb[]> {
  const picture = await decodeKnown();
  if (picture === undefined) {
    return [];
  }
  const bytes = 4 * KNOWN_CODES.length * Float32Array.BYTES_PER_ELEMENT;
  const written = gpu.createBuffer({ size: bytes, usage: STORAGE | COPY_SRC });
  const back = gpu.createBuffer({ size: bytes, usage: MAP_READ | COPY_DST });
  try {
    const pipeline = gpu.createComputePipeline({ layout: "auto", compute: { module: gpu.createShaderModule({ code: READ_KNOWN }) } });
    const work = gpu.createCommandEncoder();
    const pass = work.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, gpu.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: grid }, { binding: 1, resource: gpu.importExternalTexture({ source: picture }) }, { binding: 2, resource: { buffer: written } }],
    }));
    pass.dispatchWorkgroups(KNOWN_CODES.length);
    pass.end();
    work.copyBufferToBuffer(written, 0, back, 0, bytes);
    gpu.queue.submit([work.finish()]);
    await back.mapAsync(MAP_MODE_READ);
    const values = new Float32Array(back.getMappedRange());
    return KNOWN_CODES.map((_, i): Rgb => [values[i * 4] ?? 0, values[i * 4 + 1] ?? 0, values[i * 4 + 2] ?? 0]);
  } finally {
    picture.close();
    written.destroy();
    back.destroy();
  }
}

/** Draws an HDR frame in normal colour over the whole of one of the engine's textures. */
type Taker = (frame: VideoFrame, curve: HdrCurve, into: GPUTexture) => void;

async function makeTaker(gpu: GPUDevice): Promise<Taker> {
  const grid = gpu.createSampler({ magFilter: "linear", minFilter: "linear" });
  const correction = correctionOf(readingOf(await readKnown(gpu, grid).catch(() => [])));
  const format = "rgba8unorm";
  const made = new Map<HdrCurve, { pipeline: GPURenderPipeline; table: GPUTextureView }>();
  const toolsOf = (curve: HdrCurve): { pipeline: GPURenderPipeline; table: GPUTextureView } => {
    const before = made.get(curve);
    if (before !== undefined) {
      return before;
    }
    const size = [SIDE, SIDE, SIDE];
    const table = gpu.createTexture({ size, dimension: "3d", format, usage: COPY_TO_TEXTURE | SAMPLED });
    gpu.queue.writeTexture({ texture: table }, lookupTable(curve), { bytesPerRow: SIDE * 4, rowsPerImage: SIDE }, size);
    const module = gpu.createShaderModule({ code: shader(curve, correction) });
    const pipeline = gpu.createRenderPipeline({ layout: "auto", vertex: { module }, fragment: { module, targets: [{ format }] } });
    const tools = { pipeline, table: table.createView() };
    made.set(curve, tools);
    return tools;
  };
  return (frame, curve, into) => {
    const { pipeline, table } = toolsOf(curve);
    const work = gpu.createCommandEncoder();
    const pass = work.beginRenderPass({ colorAttachments: [{ view: into.createView(), loadOp: "clear", storeOp: "store" }] });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, gpu.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: grid }, { binding: 1, resource: gpu.importExternalTexture({ source: frame }) }, { binding: 2, resource: table }],
    }));
    pass.draw(3);
    pass.end();
    gpu.queue.submit([work.finish()]);
  };
}

// --- The engine's device, and its one copy of a frame ---------------------------

let engine: GPUDevice | undefined;
let taker: Taker | undefined;
let making: Promise<void> | undefined;
/** An HDR clip was opened: a device that comes later is made ready at once. */
let expected = false;
/** Nothing can be made for this device, or none came: frames go through as Chrome gives them, and the video still opens. */
let without = false;
/** Told when the engine has its device. */
let came: (() => void) | undefined;

function curveOf(frame: VideoFrame): HdrCurve | undefined {
  // Beyond the names the DOM's types know.
  const transfer = String(frame.colorSpace.transfer);
  return transfer === "hlg" || transfer === "pq" ? transfer : undefined;
}

/** The engine's device, once it has one; `undefined` after `KNOWN_WAIT_MS` without. */
function engineMade(): Promise<GPUDevice | undefined> {
  if (engine !== undefined) {
    return Promise.resolve(engine);
  }
  return new Promise((resolve) => {
    const late = setTimeout(resolve, KNOWN_WAIT_MS);
    came = () => {
      clearTimeout(late);
      resolve(engine);
    };
  });
}

/** Makes the engine's device ready for HDR, once at a time. It never fails. */
function make(): Promise<void> | undefined {
  if (taker !== undefined || without) {
    return undefined;
  }
  making ??= engineMade()
    .then(async (device) => {
      const made = device === undefined ? undefined : await makeTaker(device).catch(() => undefined);
      // Another device may have come meanwhile: the next HDR frame then waits for that one.
      if (device === engine) {
        taker = made;
        without = made === undefined;
      }
    })
    .finally(() => {
      making = undefined;
    });
  return making;
}

/** The engine's copy of an HDR frame, done here in normal colour. `false`: not one, or not possible, and the copy is the browser's as ever. */
function took(queue: GPUQueue, frame: unknown, into: GPUTexture): boolean {
  if (taker === undefined || engine?.queue !== queue || !(frame instanceof VideoFrame)) {
    return false;
  }
  const curve = curveOf(frame);
  if (curve === undefined || into.width !== frame.displayWidth || into.height !== frame.displayHeight) {
    return false;
  }
  try {
    taker(frame, curve, into);
    return true;
  } catch {
    return false;
  }
}

/**
 * The engine makes its device and copies each frame into a texture of its own. On a phone both calls pass by here: the
 * device is remembered, and an HDR frame is drawn into that texture in normal colour, in place of the copy. So it costs
 * no second device and no second frame (those took 20 ms a frame on the Galaxy M13; this takes nothing that can be measured). On a computer nothing is touched.
 */
export function watchEngine(): void {
  if (!onPhone() || typeof GPUAdapter === "undefined") {
    return;
  }
  const adapters: { requestDevice: (this: GPUAdapter, ...asked: Parameters<GPUAdapter["requestDevice"]>) => Promise<GPUDevice> } = GPUAdapter.prototype;
  const ask = adapters.requestDevice;
  adapters.requestDevice = async function (...asked) {
    const device = await ask.apply(this, asked);
    engine = device;
    taker = undefined;
    without = false;
    came?.();
    if (expected) {
      void make();
    }
    return device;
  };
  type Copy = [source: GPUCopyExternalImageSourceInfo, destination: GPUCopyExternalImageDestInfo, size: GPUExtent3D];
  const queues: { copyExternalImageToTexture: (this: GPUQueue, ...copy: Copy) => void } = GPUQueue.prototype;
  const copyOf = queues.copyExternalImageToTexture;
  queues.copyExternalImageToTexture = function (...copy) {
    if (!took(this, copy[0].source, copy[1].texture)) {
      copyOf.apply(this, copy);
    }
  };
}
watchEngine();

// --- What the frame decoder calls ----------------------------------------------

/** HEVC Main 10, what phones film HDR in. */
const TEN_BIT = /^(hvc1|hev1)\.2\./;

/** A clip in this codec is opened: on a phone the engine is made ready for a likely HDR one now, so that its first picture need not wait. */
export function expectHdr(codec: string): void {
  if (TEN_BIT.test(codec) && onPhone()) {
    expected = true;
    void make();
  }
}

/** What `frame` has to wait for before the engine may take it; `undefined` for every frame that need not wait. */
export function hdrWait(frame: VideoFrame): Promise<void> | undefined {
  return onPhone() && curveOf(frame) !== undefined ? make() : undefined;
}

// --- What a worker without the engine calls: the small picture of an HDR B-roll --

/** A file in this codec is about to be read where there is no engine: on a phone, for a likely HDR one, a device is asked for in its place. */
export function standInEngine(codec: string): void {
  if (TEN_BIT.test(codec) && onPhone() && engine === undefined) {
    const ask = async (): Promise<void> => {
      const adapter = await navigator.gpu.requestAdapter();
      await adapter?.requestDevice();
    };
    // Without one the picture is drawn as Chrome gives it: `engineMade` ends the wait.
    void ask().catch(() => undefined);
  }
}

/** An HDR frame on a phone as a picture in normal colour, to be drawn at once; any other frame is the same object. */
export function normalPicture(frame: VideoFrame): VideoFrame | OffscreenCanvas {
  const curve = curveOf(frame);
  if (curve === undefined || taker === undefined || engine === undefined) {
    return frame;
  }
  try {
    const canvas = new OffscreenCanvas(frame.displayWidth, frame.displayHeight);
    const context = canvas.getContext("webgpu");
    if (!(context instanceof GPUCanvasContext)) {
      return frame;
    }
    context.configure({ device: engine, format: "rgba8unorm", alphaMode: "opaque" });
    taker(frame, curve, context.getCurrentTexture());
    return canvas;
  } catch {
    return frame;
  }
}
