// V6.11 (D-1171, D-1172, D-1211, §1A; P571): the pictures of one part's file, in
// the order they are shown, upright, at most 30 a second, each once and with its
// own time. It reads what Offcut opens: H.264 and HEVC, frames stored out of
// order, any frame rate, full-range recordings, recordings turned by a phone.
//
// `framesTaken` says which pictures are taken and when each is written; the
// cutting, the drawing and the tests all ask it. Decoded pictures that nobody
// took yet wait here, few at a time: the decoder is fed only while there is room.

import type { CoreApi } from "../../wasm/load-core";
import { fileRandomAccess } from "../media/file-random-access";
import type { BakePart } from "./bake-protocol";
import { Trouble } from "./cutter";

/** 30 pictures a second, in microseconds. */
const STEP_US = 1_000_000 / 30;
/** A picture that comes this much before its time counts (D-1172). */
const EARLY_US = 4_000;
/** A recording is even when every distance is this near to the middle one (D-1211). */
const EVEN_US = 2_000;
/** Decoded pictures that wait for the cutter. */
export const WAITING_MAX = 3;
/** A decoder that gave nothing for this long, while nothing waits, is given one sample more: it may want to hold some. */
const HOLD_MS = 100;

/**
 * A picture that is taken. `atUs`: its own time in the file, from the first picture shown. `writeUs`: the time it is
 * written with in the finished file; the two differ only by D-1211. `lengthUs`: from `writeUs` to the next one's, the
 * last one's to the part's end.
 */
export type Taken = { atUs: number; writeUs: number; lengthUs: number };

/**
 * Which pictures of a file are taken, in the order they are shown. `table`: `videoSampleTable()`, three numbers a
 * sample (when it is shown, for how long, 1 for a key), in microseconds and in the order they are decoded.
 */
export function framesTaken(table: ArrayLike<number>): Taken[] {
  const times: number[] = [];
  let end = 0;
  for (let i = 0; i + 2 < table.length; i += 3) {
    const at = table[i] ?? 0;
    times.push(at);
    end = Math.max(end, at + (table[i + 1] ?? 0));
  }
  times.sort((a, b) => a - b);
  const taken = isBetween30And60(times) ? byStep(times, end) : byTime(times);
  return taken.map((t, i) => ({ ...t, lengthUs: Math.max(1, (taken[i + 1]?.writeUs ?? end) - t.writeUs) }));
}

/** Every picture of a file of our own, a matte: what lies in it was chosen when it was made. */
export function everyPicture(table: ArrayLike<number>): Taken[] {
  const all: Taken[] = [];
  for (let i = 0; i + 2 < table.length; i += 3) {
    const at = table[i] ?? 0;
    all.push({ atUs: at, writeUs: at, lengthUs: table[i + 1] ?? 0 });
  }
  return all.sort((a, b) => a.atUs - b.atUs);
}

/** An even recording of 31 to 59 pictures a second. */
function isBetween30And60(times: readonly number[]): boolean {
  const apart = times.slice(1).map((at, i) => at - (times[i] ?? 0));
  const middle = [...apart].sort((a, b) => a - b)[Math.floor(apart.length / 2)];
  return middle !== undefined && middle >= 1_000_000 / 59.5 && middle <= 1_000_000 / 30.5 && apart.every((d) => Math.abs(d - middle) <= EVEN_US);
}

/** D-1211: for each step of 1/30 s the picture nearest to it, written with the step's time; a step at the very end, shorter than `EARLY_US`, is none. */
function byStep(times: readonly number[], end: number): Omit<Taken, "lengthUs">[] {
  const out: Omit<Taken, "lengthUs">[] = [];
  let i = 0;
  for (let step = 0; step * STEP_US < end - EARLY_US && i < times.length; step += 1) {
    const due = step * STEP_US;
    while (i + 1 < times.length && Math.abs((times[i + 1] ?? 0) - due) < Math.abs((times[i] ?? 0) - due)) {
      i += 1;
    }
    out.push({ atUs: times[i] ?? 0, writeUs: Math.round(due) });
    i += 1;
  }
  return out;
}

/** D-1172: a picture is taken when its time has reached the next due time. */
function byTime(times: readonly number[]): Omit<Taken, "lengthUs">[] {
  const out: Omit<Taken, "lengthUs">[] = [];
  let due = 0;
  let last = Number.NEGATIVE_INFINITY;
  for (const at of times) {
    if (at > last && at >= due - EARLY_US) {
      out.push({ atUs: at, writeUs: at });
      due = Math.max(due, at - STEP_US) + STEP_US;
      last = at;
    }
  }
  return out;
}

/** How many pictures a decoder must hold back at least, because later ones are stored before them. */
function heldBack(table: Float64Array): number {
  const count = table.length / 3;
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => (table[a * 3] ?? 0) - (table[b * 3] ?? 0));
  return order.reduce((most, stored, shown) => Math.max(most, stored - shown), 0);
}

/** The last key sample that is shown at `atUs` or before it; the first sample when there is none. */
function keyBefore(table: Float64Array, atUs: number): number {
  let found = 0;
  for (let i = 0; i * 3 + 2 < table.length; i += 1) {
    if (table[i * 3 + 2] === 1 && (table[i * 3] ?? 0) <= atUs) {
      found = i;
    }
  }
  return found;
}

/** A picture handed over: upright, `n` pictures after the first. Whoever takes it closes it. */
export type PartFrame = Taken & { n: number; frame: VideoFrame };
export type PartReader = {
  /** How many pictures will come. */
  total: number;
  /** The next picture; `undefined` after the last. Throws a `Trouble`. */
  next: () => Promise<PartFrame | undefined>;
  /** Lets go of the decoder, the file and every picture that waits. */
  close: () => void;
  /** The most decoded pictures that ever waited at once. */
  mostWaiting: () => number;
};

/** What the browser gives, replaced in the test. */
export type From = {
  VideoDecoder: new (init: VideoDecoderInit) => VideoDecoder;
  EncodedVideoChunk: new (init: EncodedVideoChunkInit) => EncodedVideoChunk;
  /** A picture that lies as it is stored, stood up as `part` is shown. Closes the one it was given. */
  standUp: (frame: VideoFrame, part: BakePart) => VideoFrame;
};

/** Quarter turns to the right that stand a stored picture up. */
const TURNS = { r0: 0, r90: 1, r180: 2, r270: 3 } as const;

/** Turned on a canvas of the shown size; a canvas is kept for the part. */
function turner(): From["standUp"] {
  let canvas: OffscreenCanvas | undefined;
  return (frame, { width, height, rotation }) => {
    if (rotation === "r0") {
      return frame;
    }
    canvas ??= new OffscreenCanvas(width, height);
    const draw = canvas.getContext("2d");
    const turns = TURNS[rotation];
    const [w, h] = turns % 2 === 1 ? [height, width] : [width, height];
    draw?.setTransform(1, 0, 0, 1, width / 2, height / 2);
    draw?.rotate((turns * Math.PI) / 2);
    draw?.drawImage(frame, -w / 2, -h / 2, w, h);
    const { timestamp, duration } = frame;
    frame.close();
    return new VideoFrame(canvas, { timestamp, ...(duration === null ? {} : { duration }) });
  };
}

const own = (): From => ({ VideoDecoder, EncodedVideoChunk, standUp: turner() });

/**
 * Opens `file`, the file of `part`. `waitingMax`: decoded pictures that may wait here. `pick`: which pictures are taken;
 * the reading starts at the last key before the first of them. Throws a `Trouble` ("decode") when it holds no picture that can be read.
 */
export function openPart(core: CoreApi, file: Blob, part: BakePart, from: From = own(), waitingMax = WAITING_MAX, pick = framesTaken): PartReader {
  const demuxer = core.openDemuxerReader(fileRandomAccess(file));
  if ("rejected" in demuxer) {
    throw new Trouble("decode", demuxer.rejected);
  }
  const table = demuxer.videoSampleTable();
  const taken = pick(table);
  const avcc = demuxer.videoDescription();
  const description = avcc ?? demuxer.hevcDescription();
  if (taken.length === 0 || description === undefined) {
    demuxer.free();
    throw new Trouble("decode", "no picture");
  }
  const isFullRange = avcc !== undefined && core.fullRange(avcc) === true;
  const count = table.length / 3;
  const least = heldBack(table);
  const firstSample = keyBefore(table, taken[0]?.atUs ?? 0);
  const indexAt = new Map(taken.map((t, i) => [t.atUs, i]));
  const turned = part.rotation === "r90" || part.rotation === "r270";

  let config: VideoDecoderConfig = {
    codec: part.codec,
    codedWidth: turned ? part.height : part.width,
    codedHeight: turned ? part.width : part.height,
    description,
  };
  let decoder: VideoDecoder | undefined;
  let sample = firstSample;
  /** Samples the decoder has and gave no picture for yet, and how many of them it is let keep. */
  let inside = 0;
  let hold = least;
  let isFlushing = false;
  let isDrained = false;
  let isClosed = false;
  /** The decoder must be told of the full range, and starts again (D-70). */
  let mustRestart = false;
  let failure: Trouble | undefined;
  let wake: () => void = () => undefined;
  const waiting: { i: number; frame: VideoFrame }[] = [];
  let most = 0;
  /** The picture expected next, and how many were handed over. */
  let expected = 0;
  let given = 0;

  const fail = (thrown: unknown): void => {
    failure ??= thrown instanceof Trouble ? thrown : new Trouble("decode", String(thrown));
    wake();
  };
  /** D-70: the browser obeys only a whole colour space, so the range is told with the colours it assumed. */
  const toldFullRange = ({ colorSpace: assumed }: VideoFrame): boolean => {
    if (!isFullRange || assumed.fullRange === true || config.colorSpace !== undefined) {
      return false;
    }
    const { matrix, primaries, transfer } = assumed;
    config = { ...config, colorSpace: { fullRange: true, matrix: matrix ?? "bt709", primaries: primaries ?? "bt709", transfer: transfer ?? "bt709" } };
    return true;
  };
  const came = (frame: VideoFrame): void => {
    if (toldFullRange(frame)) {
      frame.close();
      mustRestart = true;
      wake();
      return;
    }
    const i = indexAt.get(frame.timestamp);
    if (i === undefined || i < expected) {
      frame.close();
      return;
    }
    // Pictures before the first one that can be decoded are left out; one that is missing later is a fault.
    if (i > expected && (given > 0 || waiting.length > 0)) {
      frame.close();
      fail(`picture ${String(expected)} is missing`);
      return;
    }
    expected = i + 1;
    waiting.push({ i, frame });
    most = Math.max(most, waiting.length);
    wake();
  };
  const feed = (): void => {
    const now = decoder;
    if (now === undefined || now.state !== "configured" || mustRestart || failure !== undefined || isClosed) {
      return;
    }
    try {
      while (sample < count && waiting.length + inside < waitingMax + hold) {
        const data = demuxer.readVideoSample(sample);
        const [timestamp = 0, duration = 0, key = 0] = table.subarray(sample * 3, sample * 3 + 3);
        sample += 1;
        inside += 1;
        now.decode(new from.EncodedVideoChunk({ type: key === 1 ? "key" : "delta", timestamp, duration, data }));
      }
      if (sample >= count && !isFlushing) {
        isFlushing = true;
        now.flush().then(
          () => {
            if (now === decoder) {
              isDrained = true;
              wake();
            }
          },
          (thrown: unknown) => {
            if (now === decoder) {
              fail(thrown);
            }
          },
        );
      }
    } catch (thrown) {
      fail(thrown);
    }
  };
  const stop = (): void => {
    if (decoder !== undefined && decoder.state !== "closed") {
      decoder.close();
    }
    decoder = undefined;
  };
  const start = (): void => {
    stop();
    mustRestart = false;
    sample = firstSample;
    inside = 0;
    hold = least;
    isFlushing = false;
    const made = new from.VideoDecoder({
      output: (frame) => {
        if (made !== decoder || mustRestart || failure !== undefined) {
          frame.close();
        } else {
          // What it still has when a picture comes out is what it needs to hold, or less.
          inside -= 1;
          hold = Math.max(least, Math.min(hold, inside));
          came(frame);
          feed();
        }
      },
      error: (error) => {
        if (made === decoder) {
          fail(error.name);
        }
      },
    });
    decoder = made;
    try {
      made.configure(config);
    } catch (thrown) {
      fail(thrown);
    }
  };

  const next = async (): Promise<PartFrame | undefined> => {
    for (;;) {
      if (isClosed) {
        throw new Trouble("cancelled");
      }
      if (failure !== undefined) {
        throw failure;
      }
      if (decoder === undefined || mustRestart) {
        start();
      }
      feed();
      const first = waiting.shift();
      const place = first === undefined ? undefined : taken[first.i];
      if (first !== undefined && place !== undefined) {
        feed();
        const n = given;
        given += 1;
        // The first picture stands from the beginning, also when some before it could not be decoded.
        const at = n > 0 ? place : { atUs: 0, writeUs: 0, lengthUs: place.writeUs + place.lengthUs };
        return { ...at, n, frame: from.standUp(first.frame, part) };
      }
      // The last one is given: what the file holds after it is nobody's (P595; a sample of the still is four pictures of a long file).
      if (given === taken.length) {
        return undefined;
      }
      if (isDrained) {
        if (expected !== taken.length) {
          throw new Trouble("decode", `${String(expected)} of ${String(taken.length)} pictures`);
        }
        return undefined;
      }
      // Something may have come while the decoder was fed.
      if (waiting.length === 0 && failure === undefined && !mustRestart) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => {
            hold += 1;
            resolve();
          }, HOLD_MS);
          wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
      }
    }
  };
  return {
    total: taken.length,
    next,
    close: () => {
      if (!isClosed) {
        isClosed = true;
        stop();
        waiting.splice(0).forEach(({ frame }) => frame.close());
        demuxer.free();
        wake();
      }
    },
    mostWaiting: () => most,
  };
}
