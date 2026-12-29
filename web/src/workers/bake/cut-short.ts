// V6.11 (D-1169 step 1, D-1170, D-1171, D-1209, §6.1 to §6.3; P573): the cut of
// a whole short. Each part file, whole, one after the other, becomes a grey
// video of the person (the matte), its repair planes, and a list of how far the
// camera moved. The recordings are only read. Until the last part is whole a
// cancel, a fault or a full disk takes away everything that was written here;
// from then on the cut is finished and stays.

import { getFile, list, OpfsError, remove, roomFiles } from "../../persistence/opfs";
import type { CoreApi } from "../../wasm/load-core";
import { chooseEncoder } from "../media/convert";
import { fileRandomAccess } from "../media/file-random-access";
import { openPartFile } from "../media/import";
import { OpfsSink } from "../render/opfs-sink";
import type { BakePart, CutFiles, Cutter } from "./bake-protocol";
import { cutFrames, watch } from "./cut-frames";
import { type OpenCutter, type Size, Trouble } from "./cutter";
import { framesTaken, openPart, type PartFrame, type PartReader, type Taken, WAITING_MAX } from "./read-part";
import { blurred, openRepair } from "./repair";
import { packPlane, packPlanes, type PlaneFrame } from "./runs";
import { followRoom, hasJumped, type Room } from "./shift";

/** The matte's longest side, and the small planes' (§6.2, §6.3). */
const MATTE_MAX = 1920;
export const SMALL = 480;
/** Bits a second of a matte of 1920 x 1080; another size by its area (TE-88). */
export const MATTE_RATE = 2_000_000;
/** Pictures that wait inside an encoder, and how far apart its key frames are. */
const ENCODING_MAX = 8;
const KEY_EVERY_US = 2_000_000;

const fitted = (width: number, height: number, longest: number): number => longest / Math.max(width, height);
const even = (n: number): number => Math.max(2, 2 * Math.round(n / 2));
/** The recording's shape, at most 1920 long, even sides. */
export function matteSize(width: number, height: number): Size {
  const k = Math.min(1, fitted(width, height, MATTE_MAX));
  return { w: even(width * k), h: even(height * k) };
}
export function smallSize(width: number, height: number): Size {
  const k = fitted(width, height, SMALL);
  return { w: Math.max(1, Math.round(width * k)), h: Math.max(1, Math.round(height * k)) };
}

/** What the browser and the disk give, replaced in the test. */
export type From = {
  VideoEncoder: typeof VideoEncoder;
  VideoFrame: typeof VideoFrame;
  chooseEncoder: (width: number, height: number, framerate: number) => Promise<VideoEncoderConfig | null>;
  getFile: (path: string) => Promise<Blob>;
  openSink: (path: string) => Promise<Pick<OpfsSink, "writeAt" | "close" | "abort">>;
  openPart: (core: CoreApi, file: Blob, part: BakePart) => PartReader;
  /** Removes a folder that nothing is left in. */
  dropEmpty: (dir: string) => Promise<void>;
  sheet: (size: Size) => Sheet;
};

/**
 * Two pictures made small and read together. `read` holds the whole worker until the graphics chip has done all it was
 * given (measured; `getImageData` does too), so it is asked once for two pictures, where the chip is waited for anyway.
 */
export type Sheet = {
  /** The picture may be closed or drawn over at once. */
  put: (place: 0 | 1, picture: VideoFrame | OffscreenCanvas) => void;
  /** Both, four bytes a pixel. */
  read: () => Promise<[Uint8Array, Uint8Array]>;
};

function sheet({ w, h }: Size): Sheet {
  const canvas = new OffscreenCanvas(w, 2 * h);
  const draw = canvas.getContext("2d");
  if (draw === null) {
    throw new Trouble("failed", "no canvas");
  }
  // From 1920 to 480: without it only every fourth pixel is looked at.
  draw.imageSmoothingQuality = "high";
  return {
    put: (place, picture) => draw.drawImage(picture, 0, place * h, w, h),
    read: async () => {
      const both = new VideoFrame(canvas, { timestamp: 0 });
      try {
        const rgba = new Uint8Array(w * h * 8);
        await both.copyTo(rgba, { format: "RGBA" });
        return [rgba.subarray(0, w * h * 4), rgba.subarray(w * h * 4)];
      } finally {
        both.close();
      }
    },
  };
}

/** One picture fewer waits in the reader: `inPairs` holds it. */
const openOneFewer: From["openPart"] = (core, file, part) => openPart(core, file, part, undefined, WAITING_MAX - 1);

async function dropEmpty(dir: string): Promise<void> {
  if ((await list(dir)).length === 0) {
    await remove(dir);
  }
}

export const own = (): From => ({ VideoEncoder, VideoFrame, chooseEncoder, getFile, openSink: (path) => OpfsSink.open(path), openPart: openOneFewer, dropEmpty, sheet });

/** A file of pictures while it is made: the matte here, the baked part in the drawing step. */
export type PictureFile = {
  /** Whether the browser was asked for the computer's own encoder. */
  isHardware: boolean;
  /** Takes the picture, closes it, and waits while the encoder has enough. */
  add: (frame: VideoFrame) => Promise<void>;
  /** The file is whole: its pictures, its bytes, and the codec's text as the file itself has it, not as it was asked for. */
  finish: () => Promise<{ frames: number; bytes: number; codec: string }>;
  /** Lets go of everything and removes the file. Never throws. */
  drop: () => Promise<void>;
};

/** The codec's text of an `avcC`: its profile, its constraints and its level. */
export const codecOf = (avcc: Uint8Array): string => `avc1.${[...avcc.subarray(1, 4)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;

/** Opens `path` for pictures of `size`, encoded at `bitrate`. Pictures come in the order they are shown; the first stands at 0. */
export async function openPictureFile(core: CoreApi, path: string, o: { size: Size; bitrate: number; framerate: number }, from: Pick<From, "VideoEncoder" | "chooseEncoder" | "openSink"> = own()): Promise<PictureFile> {
  const { w, h } = o.size;
  const chosen = await from.chooseEncoder(w, h, o.framerate);
  const config = chosen === null ? null : { ...chosen, bitrate: o.bitrate };
  if (config === null || (await from.VideoEncoder.isConfigSupported(config)).supported !== true) {
    throw new Trouble("encode", "no encoder");
  }
  const sink = await from.openSink(path);
  const lengths: number[] = [];
  let writer: ReturnType<CoreApi["newPictureWriter"]> | undefined;
  let codec = "";
  let failure: Error | undefined;
  let nextKeyAt = Number.NEGATIVE_INFINITY;
  let wake: () => void = () => undefined;
  const fail = (thrown: unknown): void => {
    failure ??= thrown instanceof Trouble || thrown instanceof OpfsError ? thrown : new Trouble("encode", String(thrown));
    wake();
  };
  // The writer turns whatever its sink throws into its own error, so a full disk is kept here.
  const kept = {
    writeAt: (offset: Parameters<OpfsSink["writeAt"]>[0], data: Uint8Array): void => {
      try {
        sink.writeAt(offset, data);
      } catch (thrown) {
        fail(thrown);
        throw thrown;
      }
    },
  };
  const encoder = new from.VideoEncoder({
    output: (chunk, metadata) => {
      try {
        const told = metadata?.decoderConfig;
        if (writer === undefined) {
          if (told?.description === undefined) {
            throw new Trouble("encode", "no avcC");
          }
          const { description: d, colorSpace } = told;
          const avcc = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d);
          codec = codecOf(avcc);
          const matrix = colorSpace?.matrix === "bt709" ? "bt709" : "bt601";
          writer = core.newPictureWriter(kept, { width: w, height: h, avcc: avcc.slice(), matrix, fullRange: colorSpace?.fullRange === true });
        }
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        writer.add(data, chunk.timestamp, chunk.timestamp, lengths.shift() ?? 1, chunk.type === "key");
      } catch (thrown) {
        fail(thrown);
      }
      wake();
    },
    error: (error) => fail(error.name),
  });
  const stop = (): void => {
    if (encoder.state !== "closed") {
      encoder.close();
    }
    writer?.free();
    writer = undefined;
  };
  const whole = (): void => {
    if (failure !== undefined) {
      throw failure;
    }
  };
  let count = 0;
  try {
    encoder.configure(config);
  } catch (thrown) {
    stop();
    await sink.abort().catch(() => undefined);
    throw new Trouble("encode", String(thrown));
  }
  return {
    isHardware: config.hardwareAcceleration === "prefer-hardware",
    add: async (frame) => {
      try {
        whole();
        const isKey = frame.timestamp >= nextKeyAt;
        if (isKey) {
          nextKeyAt = frame.timestamp + KEY_EVERY_US;
        }
        lengths.push(frame.duration ?? 1);
        encoder.encode(frame, { keyFrame: isKey });
        count += 1;
      } finally {
        frame.close();
      }
      while (encoder.encodeQueueSize > ENCODING_MAX && failure === undefined) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
      whole();
    },
    finish: async () => {
      try {
        await encoder.flush();
      } catch (thrown) {
        fail(thrown);
      }
      whole();
      const file = writer?.finish();
      whole();
      if (file?.frames !== count) {
        throw new Trouble("encode", `${String(file?.frames ?? 0)} of ${String(count)} pictures`);
      }
      stop();
      await sink.close();
      return { frames: file.frames, bytes: file.bytes, codec };
    },
    drop: async () => {
      stop();
      await sink.abort().catch(() => undefined);
    },
  };
}

/**
 * Holds the short's own files, so that no other tab opens or deletes the short while its background is made (D-1170).
 * They are read beside it with `getFile`. Answers what lets go of them.
 */
export async function holdOriginals(parts: readonly BakePart[], open: typeof openPartFile = openPartFile): Promise<() => void> {
  const held: FileSystemSyncAccessHandle[] = [];
  const letGo = (): void => held.splice(0).forEach((handle) => handle.close());
  try {
    for (const path of new Set(parts.map((part) => part.path))) {
      held.push(await open(path));
    }
  } catch (thrown) {
    letGo();
    throw thrown;
  }
  return letGo;
}

/** Which pictures of a part's file are taken. */
export function takenOf(core: CoreApi, file: Blob): Taken[] {
  const demuxer = core.openDemuxerReader(fileRandomAccess(file));
  if ("rejected" in demuxer) {
    throw new Trouble("decode", demuxer.rejected);
  }
  try {
    return framesTaken(demuxer.videoSampleTable());
  } finally {
    demuxer.free();
  }
}

/** Pictures a second, for an encoder's rate control. */
export function framerateOf(taken: readonly Taken[]): number {
  const last = taken.at(-1);
  return last === undefined ? 30 : Math.min(30, Math.max(1, Math.round((taken.length * 1_000_000) / (last.writeUs + last.lengthUs))));
}

/** A part's pictures, taken and read small two at a time. `small`: the one that `next` gave last. */
export function inPairs(part: PartReader, { put, read }: Sheet): PartReader & { small: () => Uint8Array } {
  const waiting: PartFrame[] = [];
  let smalls: Uint8Array[] = [];
  let small: Uint8Array = new Uint8Array(0);
  return {
    ...part,
    next: async () => {
      if (waiting.length === 0) {
        for (const place of [0, 1] as const) {
          const picture = await part.next();
          if (picture === undefined) {
            break;
          }
          waiting.push(picture);
          put(place, picture.frame);
        }
        smalls = waiting.length === 0 ? [] : await read();
      }
      small = smalls.shift() ?? small;
      return waiting.shift();
    },
    small: () => small,
    close: () => {
      waiting.splice(0).forEach(({ frame }) => frame.close());
      part.close();
    },
  };
}

const hundredth = (n: number): number => Math.round(n * 100) / 100;

export type CutAsk = {
  parts: readonly BakePart[];
  /** For each part, the camera's cuts, in microseconds of its file. */
  cuts: readonly (readonly number[])[];
  cutter: Cutter;
  /** The folder of the cut; what is made here is all that is in it. */
  into: string;
};

/** The whole cut. `cutter` is the caller's to close. Throws a `Trouble`, or what the disk said, and then leaves no file. */
export async function cutShort(
  core: CoreApi,
  cutter: OpenCutter,
  { parts, cuts, cutter: which, into }: CutAsk,
  o: { signal: AbortSignal; onProgress: (done: number, total: number) => void; matteRate?: number; from?: From },
): Promise<CutFiles> {
  const { signal, onProgress, matteRate = MATTE_RATE, from = own() } = o;
  const written: { drop: () => Promise<void> }[] = [];
  const files = await Promise.all(parts.map((part) => from.getFile(part.path)));
  const taken = files.map((file) => takenOf(core, file));
  const total = taken.reduce((sum, { length }) => sum + length, 0);
  let doneBefore = 0;
  onProgress(0, total);

  const cutPart = async (n: number, part: BakePart, file: Blob, pictures: readonly Taken[]): Promise<CutFiles["parts"][number] & { bytes: number }> => {
    const size = matteSize(part.width, part.height);
    const small = smallSize(part.width, part.height);
    const paths = roomFiles(into, n);
    const matte = await openPictureFile(core, paths.video, { size, bitrate: Math.round((matteRate * size.w * size.h) / (1920 * 1080)), framerate: framerateOf(pictures) }, from); // prettier-ignore
    written.push(matte);

    const cutouts = from.sheet(small);
    const cutoutOf = new Uint8Array(small.w * small.h);
    const times: number[] = [];
    const planes: PlaneFrame[] = [];
    const repair = openRepair(small.w, small.h, (plane) => {
      planes.push({ part: n, timeUs: times[planes.length] ?? 0, data: packPlane(plane) });
    });
    const room = followRoom(part.width / small.w);
    const shift: [number, number][] = [];
    let now: Uint32Array = new Uint32Array(0);
    /** Where the person was in the last picture that was worked on: for a jump, some pictures before is near enough. */
    let near: Room["near"] | undefined;
    type Held = { rgba: Uint8Array; picture: Uint32Array; atUs: number; isNewScene: boolean };
    const work = ({ rgba, picture, atUs, isNewScene }: Held): void => {
      for (let i = 0; i < cutoutOf.length; i += 1) {
        cutoutOf[i] = rgba[i * 4] ?? 0;
      }
      times.push(atUs);
      near = repair.push(cutoutOf, picture);
      const { x, y } = room.next({ w: small.w, h: small.h, picture, near }, isNewScene);
      shift.push([hundredth(x), hundredth(y)]);
    };
    // Two pictures at a time: while the graphics chip cuts these two, our own work on the two before them is done (about
    // 20 ms each); only then are these two's cutouts read, which waits for the chip.
    let read: Held[] = [];
    let given: Omit<Held, "rgba">[] = [];
    const readGiven = async (): Promise<void> => {
      read.forEach(work);
      const both = given.length === 0 ? [] : await cutouts.read();
      read = given.map((one, i) => ({ ...one, rgba: both[i] ?? new Uint8Array(0) }));
      given = [];
    };

    const reading = inPairs(from.openPart(core, file, part), from.sheet(small));
    try {
      await cutFrames(reading, cutter, {
        size,
        cuts: cuts[n] ?? [],
        signal,
        hasJumped: () => {
          const before = now;
          now = blurred(reading.small(), small.w, small.h);
          return near !== undefined && hasJumped({ w: small.w, h: small.h, picture: before, near }, now);
        },
        onCut: async ({ atUs, lengthUs, cutout, isNewScene, n: done }) => {
          await matte.add(new from.VideoFrame(cutout, { timestamp: atUs, duration: lengthUs }));
          cutouts.put(given.length === 0 ? 0 : 1, cutout);
          given.push({ picture: now, atUs, isNewScene });
          if (given.length === 2) {
            await readGiven();
          }
          onProgress(doneBefore + done + 1, total);
        },
      });
      // What is left: a picture without a second one, and the last two that were read.
      await readGiven();
      await readGiven();
    } finally {
      reading.close();
    }
    repair.end();
    doneBefore += pictures.length;

    const late = watch(signal);
    try {
      const made = await late.within(matte.finish());
      const packed = packPlanes({ width: small.w, height: small.h, files: [], frames: planes });
      const fix = await late.within(from.openSink(paths.fix));
      written.push({ drop: () => fix.abort() });
      fix.writeAt(0 as Parameters<OpfsSink["writeAt"]>[0], packed);
      await late.within(fix.close());
      return { matte: paths.video, fix: paths.fix, frames: made.frames, width: part.width, height: part.height, shift, bytes: made.bytes + packed.byteLength };
    } finally {
      late.end();
    }
  };

  try {
    const made: CutFiles["parts"] = [];
    let bytes = 0;
    for (const [n, part] of parts.entries()) {
      const { bytes: more, ...one } = await cutPart(n, part, files[n] ?? new Blob(), taken[n] ?? []);
      made.push(one);
      bytes += more;
    }
    return { cutter: which, parts: made, bytes };
  } catch (thrown) {
    for (const file of written) {
      await file.drop().catch(() => undefined);
    }
    await from.dropEmpty(into).catch(() => undefined);
    throw thrown;
  }
}
