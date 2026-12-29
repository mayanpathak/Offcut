// V6.11 (P571; D-1171, D-1172, D-1211): which pictures are taken, and the
// reading of a part with a decoder that is not the browser's. The browser's own
// is the look of step 4, on real recordings.

import { describe, expect, it } from "vitest";

import type { CoreApi } from "../../wasm/load-core";
import type { BakePart } from "./bake-protocol";
import { Trouble } from "./cutter";
import { framesTaken, type From, openPart, type PartFrame, type PartReader, WAITING_MAX } from "./read-part";

// A file of pictures and a decoder that needs no browser: pictures are plain objects that count how often they are closed.

type FakeFrame = { timestamp: number; closed: number; stood?: string; colorSpace: { fullRange: boolean; matrix: null; primaries: null; transfer: null } };
/** One sample in the order it is decoded. */
type Sample = { at: number; long: number; key: boolean };

/** Pictures at `times`, each until the next, the last as long as the one before it; a key every 60. */
function samplesAt(times: readonly number[]): Sample[] {
  const last = (times.at(-1) ?? 0) - (times.at(-2) ?? -33_333);
  return times.map((at, i) => ({ at, long: (times[i + 1] ?? at + last) - at, key: i % 60 === 0 }));
}
/** `count` pictures at `rate` a second. */
const evenTimes = (rate: number, count: number): number[] => Array.from({ length: count }, (_, i) => Math.round((i * 1_000_000) / rate));
const tableOf = (samples: readonly Sample[]): Float64Array => Float64Array.from(samples.flatMap(({ at, long, key }) => [at, long, key ? 1 : 0]));

type FakeOptions = {
  hevc?: boolean;
  fullRange?: boolean;
  rejected?: string;
  /** The decoder gives a picture out only when this many later ones were fed (frames out of order need it). */
  holds?: number;
  /** It gives nothing out from this sample on, and its flush never ends. */
  silentFrom?: number;
  /** It fails at this sample. */
  failAt?: number;
  /** It leaves these out. */
  drops?: readonly number[];
};
type FakeLog = { frames: FakeFrame[]; configs: VideoDecoderConfig[]; fed: number[]; freed: number; closed: number };

function fakePart(samples: readonly Sample[], options: FakeOptions = {}): { core: CoreApi; from: From; log: FakeLog; file: Blob } {
  const log: FakeLog = { frames: [], configs: [], fed: [], freed: 0, closed: 0 };
  const demuxer = {
    videoSampleTable: () => tableOf(samples),
    videoDescription: () => (options.hevc === true ? undefined : Uint8Array.of(1, 2, 3)),
    hevcDescription: () => (options.hevc === true ? Uint8Array.of(9, 9) : undefined),
    readVideoSample: (index: number) => Uint8Array.of(index % 256),
    free: () => (log.freed += 1),
  };
  const core = {
    openDemuxerReader: () => (options.rejected === undefined ? demuxer : { rejected: options.rejected }),
    fullRange: () => options.fullRange,
  } as unknown as CoreApi;

  class Decoder {
    state: CodecState = "unconfigured";
    decodeQueueSize = 0;
    private readonly held: { at: number; config: VideoDecoderConfig }[] = [];
    private config: VideoDecoderConfig = { codec: "" };
    private fed = 0;
    constructor(private readonly init: VideoDecoderInit) {}
    configure(config: VideoDecoderConfig) {
      this.state = "configured";
      this.config = config;
      log.configs.push(config);
    }
    private give(leave: number) {
      this.held.sort((a, b) => a.at - b.at);
      while (this.held.length > leave) {
        const { at, config } = this.held.shift() ?? { at: 0, config: this.config };
        const frame: FakeFrame = { timestamp: at, closed: 0, colorSpace: { fullRange: config.colorSpace?.fullRange === true, matrix: null, primaries: null, transfer: null } };
        log.frames.push(frame);
        this.init.output(Object.assign(frame, { close: () => void (frame.closed += 1) }) as unknown as VideoFrame);
      }
    }
    decode({ timestamp }: { timestamp: number }) {
      const index = this.fed;
      this.fed += 1;
      this.decodeQueueSize += 1;
      log.fed.push(timestamp);
      setTimeout(() => {
        if (this.state !== "configured") {
          return;
        }
        this.decodeQueueSize -= 1;
        if (options.failAt === index) {
          this.init.error(new DOMException("broken", "EncodingError"));
          return;
        }
        if (index < (options.silentFrom ?? Infinity) && options.drops?.includes(index) !== true) {
          this.held.push({ at: timestamp, config: this.config });
          this.give(options.holds ?? 0);
        }
      }, 0);
    }
    flush() {
      return new Promise<void>((resolve) => {
        if (options.silentFrom === undefined) {
          setTimeout(() => {
            if (this.state === "configured") {
              this.give(0);
              resolve();
            }
          }, 1);
        }
      });
    }
    close() {
      this.state = "closed";
      log.closed += 1;
    }
  }
  class Chunk {
    readonly timestamp: number;
    constructor(init: EncodedVideoChunkInit) {
      this.timestamp = init.timestamp;
    }
  }
  const from = {
    VideoDecoder: Decoder,
    EncodedVideoChunk: Chunk,
    standUp: (frame: VideoFrame, part: BakePart) => Object.assign(frame, { stood: part.rotation }),
  } as unknown as From;
  return { core, from, log, file: new Blob(["a file"]) };
}

const PART: BakePart = { path: "p", codec: "avc1.640028", width: 1920, height: 1080, rotation: "r0" };

const STEP = 1_000_000 / 30;
const take = (times: readonly number[]) => framesTaken(tableOf(samplesAt(times)));

/** The most pictures taken in any one second. */
function mostInASecond(at: readonly number[]): number {
  return Math.max(...at.map((from) => at.filter((t) => t >= from && t < from + 1_000_000).length));
}

describe("which pictures are taken", () => {
  it.each([
    [23.976, 240, 240],
    [24, 240, 240],
    [25, 250, 250],
    [29.97, 300, 300],
    [30, 300, 300],
    [48, 480, 300],
    [50, 500, 300],
    [59.94, 600, 300],
    [60, 600, 300],
  ])("at %d a second: of %d, %d", (rate, count, taken) => {
    const got = take(evenTimes(rate, count));
    expect(got).toHaveLength(taken);
    expect(mostInASecond(got.map((t) => t.writeUs))).toBeLessThanOrEqual(31);
  });

  it("lengths reach from one to the next, and the last to the end", () => {
    for (const rate of [24, 25, 30, 48, 50, 60]) {
      const times = evenTimes(rate, 10 * rate);
      const samples = samplesAt(times);
      const got = take(times);
      got.slice(1).forEach((t, i) => expect(t.writeUs).toBe((got[i]?.writeUs ?? 0) + (got[i]?.lengthUs ?? 0)));
      const last = got.at(-1);
      const end = Math.max(...samples.map((s) => s.at + s.long));
      expect((last?.writeUs ?? 0) + (last?.lengthUs ?? 0)).toBe(end);
      expect(got[0]).toMatchObject({ atUs: 0, writeUs: 0 });
    }
  });

  it("24 to 30: every picture, each with its own time", () => {
    for (const rate of [23.976, 24, 25, 29.97, 30]) {
      const times = evenTimes(rate, 200);
      expect(take(times).map((t) => [t.atUs, t.writeUs])).toEqual(times.map((t) => [t, t]));
    }
  });

  it("60: every second one, with its own time", () => {
    const times = evenTimes(60, 600);
    expect(take(times).map((t) => t.writeUs)).toEqual(times.filter((_, i) => i % 2 === 0));
  });

  it.each([48, 50, 33, 58])("%d and even: even steps, none twice, none over half a picture away (D-1211)", (rate) => {
    const got = take(evenTimes(rate, 10 * rate));
    got.forEach((t, i) => expect(t.writeUs).toBe(Math.round(i * STEP)));
    got.forEach((t) => expect(Math.abs(t.atUs - t.writeUs)).toBeLessThanOrEqual(500_000 / rate + 1));
    expect(new Set(got.map((t) => t.atUs)).size).toBe(got.length);
  });

  it("50 with one picture lost is not even: by time, each with its own", () => {
    const times = evenTimes(50, 500).filter((_, i) => i !== 77);
    const got = take(times);
    got.forEach((t) => expect(t.writeUs).toBe(t.atUs));
    expect(mostInASecond(got.map((t) => t.atUs))).toBeLessThanOrEqual(31);
  });

  it("24 that becomes 60: never more than 31 in a second (A2-7)", () => {
    const slow = evenTimes(24, 120);
    const times = [...slow, ...evenTimes(60, 600).map((t) => t + 5_000_000)];
    const got = take(times).map((t) => t.atUs);
    expect(mostInASecond(got)).toBeLessThanOrEqual(31);
    expect(got.filter((t) => t < 5_000_000)).toHaveLength(120);
    // The one more is where it changes: at 24 every picture comes after its time, so the first two at 60 are both due.
    expect(got.filter((t) => t >= 5_000_000)).toHaveLength(301);
  });

  it("uneven, with holes and two at one time: in order, none twice, none dropped that had room", () => {
    const gaps = [33_333, 16_667, 50_000, 41_708, 0, 200_000, 33_366, 8_000];
    let at = 0;
    const times = Array.from({ length: 400 }, (_, i) => (i === 0 ? 0 : (at += gaps[i % gaps.length] ?? 0)));
    const got = take(times).map((t) => t.atUs);
    got.slice(1).forEach((t, i) => expect(t).toBeGreaterThan(got[i] ?? 0));
    expect(mostInASecond(got)).toBeLessThanOrEqual(31);
    // Whatever comes 38 ms or more after the last one taken is taken.
    const kept = new Set(got);
    times.forEach((t) => {
      const before = got.filter((g) => g < t).at(-1);
      if (!kept.has(t) && before !== undefined) {
        expect(t - before).toBeLessThan(2 * STEP);
      }
    });
  });

  it("the order they are stored in does not matter; one picture; none", () => {
    const samples = samplesAt(evenTimes(25, 60));
    const mixed = [...samples].sort((a, b) => (a.at % 7) - (b.at % 7));
    expect(framesTaken(tableOf(mixed))).toEqual(framesTaken(tableOf(samples)));
    expect(framesTaken([0, 40_000, 1])).toEqual([{ atUs: 0, writeUs: 0, lengthUs: 40_000 }]);
    expect(framesTaken([])).toEqual([]);
  });
});

async function readAll(part: PartReader): Promise<PartFrame[]> {
  const out: PartFrame[] = [];
  for (let picture = await part.next(); picture !== undefined; picture = await part.next()) {
    out.push(picture);
    picture.frame.close();
  }
  return out;
}
/** I P B B: stored out of the order they are shown in. */
function withB(times: readonly number[]): Sample[] {
  const shown = samplesAt(times);
  const out: Sample[] = shown.slice(0, 1);
  for (let i = 1; i < shown.length; i += 3) {
    const [b1, b2, p] = shown.slice(i, i + 3);
    out.push(...[p, b1, b2].filter((s): s is Sample => s !== undefined));
  }
  return out.map((s, i) => ({ ...s, key: i === 0 }));
}
function open(samples: readonly Sample[], options: FakeOptions = {}, part = PART) {
  const made = fakePart(samples, options);
  return { ...made, part: openPart(made.core, made.file, part, made.from) };
}
const why = (thrown: unknown) => (thrown instanceof Trouble ? thrown.why : String(thrown));

describe("reading a part", () => {
  it("every picture once, in order, with its own time; all closed", async () => {
    const times = evenTimes(25, 130);
    const { part, log } = open(samplesAt(times));
    const got = await readAll(part);
    expect(part.total).toBe(130);
    expect(got.map((p) => [p.n, p.atUs, p.frame.timestamp])).toEqual(times.map((t, i) => [i, t, t]));
    expect(got.every((p) => p.lengthUs === 40_000)).toBe(true);
    part.close();
    part.close();
    expect(log.frames.every((f) => f.closed === 1)).toBe(true);
    expect([log.freed, log.closed]).toEqual([1, 1]);
  });

  it("pictures stored out of order come in the order they are shown", async () => {
    const times = evenTimes(25, 100);
    const { part, log } = open(withB(times), { holds: 2 });
    expect(log.fed).toEqual([]);
    expect((await readAll(part)).map((p) => p.atUs)).toEqual(times);
    expect(log.fed[1]).toBe(times[3]);
  });

  it("at 60 a second the ones not taken are closed at once", async () => {
    const { part, log } = open(samplesAt(evenTimes(60, 240)));
    expect(await readAll(part)).toHaveLength(120);
    // The last one is not taken, and nobody waits for it.
    expect(log.frames.length).toBeGreaterThanOrEqual(239);
    expect(log.frames.every((f) => f.closed === 1)).toBe(true);
  });

  it("at 50 a second the time it is written with is the step's", async () => {
    const got = await readAll(open(samplesAt(evenTimes(50, 200))).part);
    expect(got).toHaveLength(120);
    expect(got.map((p) => p.writeUs)).toEqual(got.map((_, i) => Math.round(i * STEP)));
    expect(got.every((p) => p.frame.timestamp === p.atUs)).toBe(true);
  });

  it("a few pictures of a long file: with the last of them it is over, and the rest is not decoded (P595)", async () => {
    const samples = samplesAt(evenTimes(25, 2_000));
    const made = fakePart(samples);
    const run = framesTaken(tableOf(samples)).slice(10, 14);
    const part = openPart(made.core, made.file, PART, made.from, WAITING_MAX, () => run);
    expect((await readAll(part)).map((p) => p.n)).toEqual([0, 1, 2, 3]);
    expect(made.log.fed.length).toBeLessThan(60);
    part.close();
    expect(made.log.frames.every((f) => f.closed === 1)).toBe(true);
  });

  it("never more than three wait, and nothing is fed while they do", async () => {
    const { part, log } = open(samplesAt(evenTimes(30, 90)));
    const first = await part.next();
    await new Promise((r) => setTimeout(r, 30));
    expect(log.frames.filter((f) => f.closed === 0).length).toBeLessThanOrEqual(WAITING_MAX + 1);
    expect(log.fed.length).toBeLessThanOrEqual(WAITING_MAX + 1);
    first?.frame.close();
    await readAll(part);
    expect(part.mostWaiting()).toBe(WAITING_MAX);
  });

  it("a decoder that keeps five before it gives one is fed five more, and still no more than three wait", async () => {
    const times = evenTimes(30, 60);
    const { part, log } = open(samplesAt(times), { holds: 5 });
    const first = await part.next();
    await new Promise((r) => setTimeout(r, 30));
    expect(log.fed.length).toBeLessThanOrEqual(1 + WAITING_MAX + 5);
    first?.frame.close();
    expect((await readAll(part)).map((p) => p.atUs)).toEqual(times.slice(1));
  });

  it("a full-range recording is set up again from the start, once (D-70)", async () => {
    const times = evenTimes(30, 60);
    const { part, log } = open(samplesAt(times), { fullRange: true });
    const got = await readAll(part);
    expect(got.map((p) => p.atUs)).toEqual(times);
    expect(got.every((p) => p.frame.colorSpace.fullRange === true)).toBe(true);
    expect(log.configs).toHaveLength(2);
    expect(log.configs[1]?.colorSpace).toEqual({ fullRange: true, matrix: "bt709", primaries: "bt709", transfer: "bt709" });
    expect(log.frames.every((f) => f.closed === 1)).toBe(true);
  });

  it("a recording that does not say so is set up once", async () => {
    const { part, log } = open(samplesAt(evenTimes(30, 10)), { fullRange: false });
    await readAll(part);
    expect(log.configs).toHaveLength(1);
    expect(log.configs[0]?.colorSpace).toBeUndefined();
  });

  it("a turned recording is decoded lying down and stood up; HEVC has its own set-up", async () => {
    const { part, log } = open(samplesAt(evenTimes(30, 5)), { hevc: true }, { ...PART, codec: "hvc1.1.6.L120.90", width: 1080, height: 1920, rotation: "r90" });
    const got = await readAll(part);
    expect(got.map((p) => (p.frame as unknown as { stood: string }).stood)).toEqual(Array(5).fill("r90"));
    expect(log.configs[0]).toMatchObject({ codec: "hvc1.1.6.L120.90", codedWidth: 1920, codedHeight: 1080, description: Uint8Array.of(9, 9) });
  });

  it("pictures before the first one that can be decoded: the first that came stands from the beginning", async () => {
    const got = await readAll(open(samplesAt(evenTimes(25, 20)), { drops: [0, 1] }).part);
    expect(got).toHaveLength(18);
    expect(got[0]).toMatchObject({ n: 0, atUs: 0, writeUs: 0, lengthUs: 120_000 });
    expect(got[1]).toMatchObject({ n: 1, atUs: 120_000 });
  });

  it.each<[string, FakeOptions]>([
    ["a picture missing in the middle", { drops: [9] }],
    ["the last one missing", { drops: [19] }],
    ["none at all", { drops: Array.from({ length: 20 }, (_, i) => i) }],
    ["a decoder that fails", { failAt: 7 }],
  ])("%s: decode", async (_, options) => {
    const { part, log } = open(samplesAt(evenTimes(25, 20)), options);
    expect(why(await readAll(part).catch((e: unknown) => e))).toBe("decode");
    part.close();
    expect(log.frames.every((f) => f.closed === 1)).toBe(true);
  });

  it("a file that does not open, or holds no picture: decode", () => {
    for (const [samples, options] of [
      [samplesAt(evenTimes(25, 5)), { rejected: "REJECT_CORRUPT" }],
      [[], {}],
    ] as const) {
      let thrown: unknown;
      try {
        open(samples, options);
      } catch (error) {
        thrown = error;
      }
      expect(why(thrown)).toBe("decode");
    }
  });

  it("closed while it is waited for: cancelled, and what waited is closed", async () => {
    const { part, log } = open(samplesAt(evenTimes(25, 200)), { silentFrom: 2 });
    (await part.next())?.frame.close();
    (await part.next())?.frame.close();
    const waits = part.next().catch((e: unknown) => e);
    await new Promise((r) => setTimeout(r, 5));
    part.close();
    expect(why(await waits)).toBe("cancelled");
    expect(log.frames.every((f) => f.closed === 1)).toBe(true);
  });
});
