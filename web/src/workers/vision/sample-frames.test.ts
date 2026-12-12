// V6.5 (v6.5implementation D-630, §8): the sampler against fake files, a fake
// decoder and a fake detector: which samples are chosen; the keyframes' bytes
// read before any decode; times through two regions of one file and through
// two files; the refinement, its order and its budget; a decoder that fails;
// and every frame closed.

import { describe, expect, it } from "vitest";

import type { ClipInfo, FaceBox, FaceSample, FrameKey } from "../../gen/domain";
import type { FrameRead } from "../protocol";
import {
  chooseKeys,
  type DecoderLike,
  FACE_FPS,
  frameClip,
  type FrameDeps,
  type FrameLike,
  type FrameSource,
  CALM_STEP_MS,
  KEY_STEP_MS,
  type Picture,
  pictureStats,
  stillInOrder,
  stillSince,
  type VideoSample,
} from "./sample-frames";

const CLIP = { rotation: "r0", display_width: 1280, display_height: 720, video_codec_string: "avc1.640028", duration: 60_000 } as unknown as ClipInfo;
const FPS = 30;

/** A file of `seconds` at 30 fps with a keyframe every `gopS` seconds; sample `i` is shown at `i / 30` s. */
function fileOf(seconds: number, gopS: number, o: { failAt?: number; description?: boolean } = {}) {
  const samples: VideoSample[] = [];
  for (let i = 0; i < seconds * FPS; i += 1) {
    samples.push({ index: i, ptsUs: Math.round((i * 1_000_000) / FPS), durationUs: 33_333, key: i % (gopS * FPS) === 0 });
  }
  const reads: number[] = [];
  let closed = 0;
  const source: FrameSource = {
    samples,
    description: o.description === false ? undefined : new Uint8Array([1, 100, 0, 40]),
    read(index) {
      if (index === o.failAt) {
        throw new Error("cannot read");
      }
      reads.push(index);
      return new Uint8Array([index % 256]);
    },
    close() {
      closed += 1;
    },
  };
  return { source, reads, closed: () => closed };
}

type World = {
  deps: FrameDeps;
  log: string[];
  frames: { made: number; closed: number };
  built: FaceSample[];
  clock: { now: number };
  configs: number;
};

/**
 * The fakes. `faceAt` says where the one face is at a time of the file (a share of the width), or
 * `null` for no face; each decoded frame costs `decodeMs` and each detection `detectMs` of the clock.
 */
function world(
  files: Record<string, FrameSource>,
  o: {
    faceAt?: (ptsUs: number) => number | null;
    /** A second sure face, at this share of the width, in every picture. */
    otherFaceAt?: number;
    decodeMs?: number;
    detectMs?: number;
    failDecodeAt?: number;
    pictureThrows?: boolean;
    cancelAfter?: number;
    /** The time of a cut: the picture is dark before it and light from it on. */
    cutAtUs?: number;
    /** P281: the time of a cut the histogram cannot see: the same two greys, each where the other was. */
    swapAtUs?: number;
  } = {},
): World {
  const log: string[] = [];
  const frames = { made: 0, closed: 0 };
  const built: FaceSample[] = [];
  const clock = { now: 0 };
  const stamps = new WeakMap<Picture, number>();
  let decodes = 0;
  let checks = 0;
  const w: World = { deps: undefined as unknown as FrameDeps, log, frames, built, clock, configs: 0 };
  w.deps = {
    open: (path) => {
      log.push(`open ${path}`);
      const source = files[path];
      return source === undefined ? Promise.reject(new Error("no such file")) : Promise.resolve(source);
    },
    decoder: (output, failed): DecoderLike => {
      let queue: { type: "key" | "delta"; timestamp: number }[] = [];
      return {
        configure: () => {
          w.configs += 1;
        },
        decode: (chunk) => {
          queue.push(chunk);
        },
        flush: () => {
          const batch = queue;
          queue = [];
          log.push(`decode ${String(batch.length)}${batch[0]?.type === "key" ? "" : " (no key first)"}`);
          for (const chunk of [...batch].sort((a, b) => a.timestamp - b.timestamp)) {
            decodes += 1;
            clock.now += o.decodeMs ?? 0;
            if (decodes === o.failDecodeAt) {
              failed();
              return Promise.resolve();
            }
            frames.made += 1;
            const frame: FrameLike = {
              timestamp: chunk.timestamp,
              displayWidth: 1280,
              displayHeight: 720,
              close: () => {
                frames.closed += 1;
              },
            };
            output(frame);
          }
          return Promise.resolve();
        },
        close: () => {
          log.push("decoder closed");
        },
      };
    },
    picture: (frame) => {
      if (o.pictureThrows === true) {
        throw new Error("no canvas");
      }
      const grey = o.cutAtUs !== undefined && frame.timestamp >= o.cutAtUs ? 220 : 120;
      const picture: Picture = { rgba: new Uint8ClampedArray(8 * 8 * 4).fill(grey), frame: { width: 8, height: 8, scale: 1, inW: 8, inH: 8 } };
      if (o.swapAtUs !== undefined) {
        // The left half one grey and the right half another; from the cut on, the other way round.
        const swapped = frame.timestamp >= o.swapAtUs;
        for (let y = 0; y < 8; y += 1) {
          for (let x = 0; x < 8; x += 1) {
            picture.rgba.fill(x < 4 !== swapped ? 100 : 140, (y * 8 + x) * 4, (y * 8 + x) * 4 + 3);
          }
        }
      }
      stamps.set(picture, frame.timestamp);
      return picture;
    },
    detect: (picture) => {
      clock.now += o.detectMs ?? 0;
      const x = (o.faceAt ?? (() => 0.5))(stamps.get(picture) ?? 0);
      const face = (at: number): FaceBox => ({ rect: { x: at - 0.05, y: 0.2, w: 0.1, h: 0.3 }, eyes_y: 0.3, mouth_y: 0.4, score: 0.9 });
      const faces: FaceBox[] = x === null ? [] : [face(x)];
      if (o.otherFaceAt !== undefined) {
        faces.push(face(o.otherFaceAt));
      }
      return Promise.resolve(faces);
    },
    buildPath: (samples) => {
      built.push(...samples);
      return samples.map((s, i): FrameKey => ({ at: s.at, cx: 0.5, cut: i === 0, layout: { kind: "single" }, zone: null }));
    },
    // The core's rule, stood in for: one shot while the two histograms have their weight in the same bins.
    sameShot: (a, b) => a.every((v, i) => (v > 0) === ((b[i] ?? 0) > 0)),
    // The core's rule (P280a, P281), stood in for: one face in each, more than 12% of the width apart, faster than 0.75
    // widths a second; or a picture far less still than the one before it and the one after it.
    cutBetween: (before, after, next) => {
      if (next !== undefined && after.still + 0.3 <= before.still && after.still + 0.3 <= next.still) {
        return true;
      }
      const [was, is] = [before.faces[0], after.faces[0]];
      if (was === undefined || is === undefined || before.faces.length !== 1 || after.faces.length !== 1 || after.at <= before.at) {
        return false;
      }
      const moved = Math.abs(is.rect.x + is.rect.w / 2 - (was.rect.x + was.rect.w / 2));
      return moved > 0.12 && moved > (0.75 * (after.at - before.at)) / 1000;
    },
    now: () => clock.now,
    cancelled: () => {
      checks += 1;
      return o.cancelAfter !== undefined && checks > o.cancelAfter;
    },
  };
  return w;
}

const whole = (path: string, seconds: number): FrameRead => ({ path, startsAt: 0, fromMs: 0, toMs: seconds * 1000, at: 0 });
const times = (w: World): number[] => w.built.map((s) => s.at);

describe("chooseKeys", () => {
  it("takes the sync samples inside the region, at most one per second", () => {
    const sparse = fileOf(10, 1).source;
    const read: FrameRead = { path: "a", startsAt: 0, fromMs: 2000, toMs: 8000, at: 0 };
    expect(chooseKeys(sparse, read).map((k) => k.ptsUs / 1_000_000)).toEqual([2, 3, 4, 5, 6, 7]);
    // A keyframe every third of a second is thinned to one a second.
    const dense: FrameSource = { ...sparse, samples: sparse.samples.map((s) => ({ ...s, key: s.index % 10 === 0 })) };
    const chosen = chooseKeys(dense, { path: "a", startsAt: 0, fromMs: 0, toMs: 4000, at: 0 }).map((k) => k.ptsUs / 1000);
    expect(chosen.map((ms) => Math.round(ms))).toEqual([0, 1000, 2000, 3000]);
    expect(KEY_STEP_MS).toBe(1000);
  });

  it("reads the region on the source's clock when the file starts later", () => {
    // The file's time 0 is the source's 30 s; the part is the source's 31 s to 33 s.
    const source = fileOf(10, 1).source;
    const read: FrameRead = { path: "b", startsAt: 30_000, fromMs: 31_000, toMs: 33_000, at: 5000 };
    expect(chooseKeys(source, read).map((k) => k.ptsUs / 1_000_000)).toEqual([1, 2]);
  });
});

describe("frameClip: the keyframe pass", () => {
  it("decodes each chosen keyframe alone, after every keyframe's bytes are read, and closes every frame", async () => {
    const a = fileOf(6, 1);
    const w = world({ a: a.source });
    const framed = await frameClip({ files: [whole("a", 6)], clipInfo: CLIP, joins: [], budgetMs: 10_000 }, w.deps);
    expect(framed).toEqual({ keys: expect.any(Array) as FrameKey[], outcome: "ok", ms: 0, samples: 6 });
    expect(times(w)).toEqual([0, 1000, 2000, 3000, 4000, 5000]);
    // The six keyframes' bytes, then six decodes of one sample each: never a delta, never two at once.
    expect(a.reads).toEqual([0, 30, 60, 90, 120, 150]);
    expect(w.log).toEqual(["open a", "decode 1", "decode 1", "decode 1", "decode 1", "decode 1", "decode 1", "decoder closed"]);
    expect(w.frames).toEqual({ made: 6, closed: 6 });
    expect(w.configs).toBe(1);
    expect(a.closed()).toBe(1);
  });

  it("gives the clip's recording time through two regions of one file, which it opens once", async () => {
    const a = fileOf(14, 1);
    const w = world({ a: a.source });
    const files: FrameRead[] = [
      { path: "a", startsAt: 0, fromMs: 2000, toMs: 4000, at: 0 },
      { path: "a", startsAt: 0, fromMs: 10_000, toMs: 12_000, at: 2000 },
    ];
    await frameClip({ files, clipInfo: CLIP, joins: [2000], budgetMs: 10_000 }, w.deps);
    expect(times(w)).toEqual([0, 1000, 2000, 3000]);
    expect(w.log.filter((line) => line.startsWith("open"))).toEqual(["open a"]);
  });

  it("gives the clip's recording time through two files, each on the source's clock", async () => {
    const a = fileOf(8, 1);
    const b = fileOf(8, 1);
    const w = world({ a: a.source, b: b.source });
    const files: FrameRead[] = [
      // The source's 4 s to 6 s, in a file that starts at the source's 3 s.
      { path: "a", startsAt: 3000, fromMs: 4000, toMs: 6000, at: 0 },
      // The source's 31 s to 33 s, in a file that starts at the source's 30 s.
      { path: "b", startsAt: 30_000, fromMs: 31_000, toMs: 33_000, at: 2000 },
    ];
    const framed = await frameClip({ files, clipInfo: CLIP, joins: [2000], budgetMs: 10_000 }, w.deps);
    expect(framed).toMatchObject({ outcome: "ok", samples: 4 });
    expect(times(w)).toEqual([0, 1000, 2000, 3000]);
    expect(a.reads).toEqual([30, 60]);
    expect(b.reads).toEqual([30, 60]);
    // The decoder is set up again for the second file.
    expect(w.configs).toBe(2);
    expect([a.closed(), b.closed()]).toEqual([1, 1]);
  });
});

describe("frameClip: the refinement", () => {
  /** Still until 5 s, moving right from 5 s to 10 s, still after. */
  const moving = (ptsUs: number): number => 0.3 + 0.3 * Math.min(1, Math.max(0, (ptsUs - 5_000_000) / 5_000_000));

  it("refines the stretch where the face moved, sampling it five times a second", async () => {
    const a = fileOf(15, 5);
    const w = world({ a: a.source }, { faceAt: moving });
    const framed = await frameClip({ files: [whole("a", 15)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps);
    // Three keyframes, then all three stretches: the one that moved first, then the two long groups
    // (P279: the last keyframe's own group, from 10 s to the clip's end, is one of them).
    expect(w.log.filter((line) => line.startsWith("decode "))).toEqual(["decode 1", "decode 1", "decode 1", "decode 150", "decode 150", "decode 150"]);
    expect(framed).toMatchObject({ outcome: "ok" });
    // Between 5 s and 10 s: a sample every 200 ms, strictly between the two keyframes.
    const between = times(w).filter((t) => t > 5000 && t < 10_000);
    expect(between).toHaveLength(5 * FACE_FPS - 1);
    expect(between[0]).toBe(5200);
    expect(times(w)).toEqual([...times(w)].sort((x, y) => x - y));
    expect(w.frames.made).toBe(3 + 450);
    expect(w.frames.closed).toBe(w.frames.made);
  });

  it("takes the stretch with the most movement first, then a face lost, then a long group", async () => {
    // Keyframes at 0, 5, 10, 15: a small move, a large move, then the face gone.
    const centres = [0.3, 0.42, 0.7, null];
    const faceAt = (ptsUs: number): number | null => centres[Math.min(3, Math.floor(ptsUs / 5_000_000))] ?? null;
    const a = fileOf(20, 5);
    const w = world({ a: a.source }, { faceAt, detectMs: 100 });
    // The four keyframes take 400 ms and a stretch 2,400 ms (24 detections): room for one stretch, not for two.
    const framed = await frameClip({ files: [whole("a", 20)], clipInfo: CLIP, joins: [], budgetMs: 2000 }, w.deps);
    expect(framed).toMatchObject({ outcome: "partial" });
    const refined = times(w).filter((t) => t % 5000 !== 0);
    expect(Math.min(...refined)).toBeGreaterThan(5000);
    expect(Math.max(...refined)).toBeLessThan(10_000);
  });

  it("the budget ends the refinement: the answer is partial and the keyframe samples stand", async () => {
    const a = fileOf(15, 5);
    const w = world({ a: a.source }, { faceAt: moving, detectMs: 50 });
    // The keyframe pass alone takes 150 ms; a stretch is taken to cost 1,500 ms before one has run.
    const tight = await frameClip({ files: [whole("a", 15)], clipInfo: CLIP, joins: [], budgetMs: 1000 }, w.deps);
    expect(tight).toMatchObject({ outcome: "partial", samples: 3 });
    expect(times(w)).toEqual([0, 5000, 10_000]);
    expect(w.frames).toEqual({ made: 3, closed: 3 });

    // Room for one stretch (24 samples at 50 ms: 1,200 ms), not for a second like it.
    const w2 = world({ a: fileOf(15, 5).source }, { faceAt: moving, detectMs: 50 });
    const one = await frameClip({ files: [whole("a", 15)], clipInfo: CLIP, joins: [], budgetMs: 150 + 1500 + 600 }, w2.deps);
    expect(one).toMatchObject({ outcome: "partial", samples: 3 + 24 });

    // Room for everything.
    const w3 = world({ a: fileOf(15, 5).source }, { faceAt: moving, detectMs: 50 });
    expect(await frameClip({ files: [whole("a", 15)], clipInfo: CLIP, joins: [], budgetMs: 60_000 }, w3.deps)).toMatchObject({ outcome: "ok", samples: 3 + 24 + 24 + 24 });
  });

  it("P279: the seconds after a region's last keyframe, and before its first, are sampled when they last longer than a long group", async () => {
    // 15 s with keyframes at 0 and 9: the six seconds after the last keyframe had no sample at all.
    const tail = fileOf(15, 9);
    const w = world({ a: tail.source }, { faceAt: () => 0.5 });
    const framed = await frameClip({ files: [whole("a", 15)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps);
    expect(framed).toMatchObject({ outcome: "ok" });
    const after = times(w).filter((t) => t > 9_000);
    expect(after[0]).toBe(9_200);
    expect(Math.max(...after)).toBe(14_800);
    expect(after).toHaveLength(29);

    // A tail of four seconds or less is left to its keyframe sample.
    const short = world({ a: fileOf(15, 9).source }, { faceAt: () => 0.5 });
    await frameClip({ files: [whole("a", 13)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, short.deps);
    expect(times(short).filter((t) => t > 9_000)).toEqual([]);

    // A short's part that starts between two keyframes: read from the keyframe before it, sampled from its start.
    const part = fileOf(30, 10);
    const w2 = world({ a: part.source }, { faceAt: () => 0.5 });
    const read: FrameRead = { path: "a", startsAt: 100_000, fromMs: 104_000, toMs: 112_000, at: 3_000 };
    const head = await frameClip({ files: [read], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w2.deps);
    expect(head).toMatchObject({ outcome: "ok" });
    // The part plays the file's 4 s to 12 s as the clip's 3 s to 11 s: its one keyframe (the file's 10 s) is the clip's 9 s.
    const taken = times(w2);
    expect(taken).toContain(9_000);
    expect(taken[0]).toBe(3_000);
    expect(taken.filter((t) => t < 9_000)).toHaveLength(30);
    expect(taken.every((t) => t >= 3_000 && t < 11_000)).toBe(true);
    // Decoded from the file's first keyframe: nothing can be shown from the middle of a group.
    expect(part.reads).toContain(0);
    expect(w2.frames.closed).toBe(w2.frames.made);
  });

  it("a jump across a cut is not a move: it is not refined, and the answer is ok", async () => {
    // The face at 0.3 until the cut at 4 s, then at 0.7: a keyframe every second.
    const jump = (ptsUs: number): number => (ptsUs < 4_000_000 ? 0.3 : 0.7);
    const w = world({ a: fileOf(8, 1).source }, { faceAt: jump, cutAtUs: 4_000_000 });
    expect(await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps)).toMatchObject({ outcome: "ok", samples: 8 });
    expect(w.log.filter((line) => line.startsWith("decode ")).every((line) => line === "decode 1")).toBe(true);
    // The same jump with no cut in the picture is a move, and is refined.
    const w2 = world({ a: fileOf(8, 1).source }, { faceAt: jump });
    await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w2.deps);
    expect(w2.log.filter((line) => line.startsWith("decode "))).toContain("decode 30");
  });

  it("two people are not a move from one to the other: nothing is refined", async () => {
    // The first face listed is at the left in one keyframe and at the right in the next; a second is always there.
    const flip = (ptsUs: number): number => (Math.floor(ptsUs / 1_000_000) % 2 === 0 ? 0.25 : 0.75);
    const w = world({ a: fileOf(8, 1).source }, { faceAt: flip, otherFaceAt: 0.5 });
    expect(await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps)).toMatchObject({ outcome: "ok", samples: 8 });
    expect(w.log.filter((line) => line.startsWith("decode ")).every((line) => line === "decode 1")).toBe(true);
  });

  it("a still face in short groups of pictures needs no refinement", async () => {
    const a = fileOf(8, 2);
    const w = world({ a: a.source });
    expect(await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 10_000 }, w.deps)).toMatchObject({ outcome: "ok", samples: 4 });
    expect(w.log.filter((line) => line.startsWith("decode "))).toEqual(["decode 1", "decode 1", "decode 1", "decode 1"]);
  });

  it("a read that fails ends the refinement, never the pass", async () => {
    const a = fileOf(15, 5, { failAt: 200 });
    const w = world({ a: a.source }, { faceAt: moving });
    const framed = await frameClip({ files: [whole("a", 15)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps);
    expect(framed).toMatchObject({ outcome: "partial", samples: 3 });
    expect(times(w)).toEqual([0, 5000, 10_000]);
  });

  it("a decoder that fails in a stretch leaves the keyframe samples and the answer partial", async () => {
    const w = world({ a: fileOf(15, 5).source }, { faceAt: moving, failDecodeAt: 50 });
    const framed = await frameClip({ files: [whole("a", 15)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps);
    expect(framed).toMatchObject({ outcome: "partial", samples: 3 });
    expect(w.frames.closed).toBe(w.frames.made);
  });
});

describe("frameClip: every stretch, under the finished look (V6.6b QT6)", () => {
  it("a still face in short groups of pictures is looked at twice a second all the same, and its tail is read whole", async () => {
    // Keyframes at 0, 2, 4 and 6 of 8 s: without `every` nothing of it is refined (the test above).
    const w = world({ a: fileOf(8, 2).source });
    const framed = await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000, every: true }, w.deps);
    const tail = Array.from({ length: 9 }, (_, i) => 6200 + i * 200);
    expect(framed).toMatchObject({ outcome: "ok", samples: 4 + 9 + 9 });
    // The four keyframes; the last keyframe's own group; then the calm stretches, the first two as one (four
    // seconds, `LONG_GOP_MS`, is the most that is read as one) and the third alone. None is decoded twice.
    expect(w.log.filter((line) => line.startsWith("decode "))).toEqual(["decode 1", "decode 1", "decode 1", "decode 1", "decode 60", "decode 120", "decode 60"]);
    // A look every 500 ms; a keyframe inside a stretch was sampled before and is not sampled again.
    expect(times(w)).toEqual([0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, ...tail]);
    expect(CALM_STEP_MS).toBe(500);
    expect(w.frames.closed).toBe(w.frames.made);
  });

  it("a speaker who leans out and back inside a calm stretch is seen by its looks, and the frames around each jump are read", async () => {
    // Between the keyframes at 2 s and 4 s, which both show the face where it was.
    const faceAt = (ptsUs: number): number => (ptsUs >= 2_500_000 && ptsUs < 3_500_000 ? 0.7 : 0.3);
    const w = world({ a: fileOf(8, 2).source }, { faceAt });
    const framed = await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000, every: true }, w.deps);
    expect(framed).toMatchObject({ outcome: "ok" });
    const taken = times(w);
    expect(new Set(taken).size).toBe(taken.length);
    for (const look of [2500, 3000, 3500]) {
      expect(taken).toContain(look);
    }
    // The 14 frames between the two looks the face jumps between, out and back (P280a), and no other frame.
    const between = taken.filter((t) => t % 500 !== 0 && t < 6000);
    expect(between.filter((t) => t > 2000 && t < 2500)).toHaveLength(14);
    expect(between.filter((t) => t > 3000 && t < 3500)).toHaveLength(14);
    expect(between).toHaveLength(28);
    // No stretch is decoded whole a second time: the two jumps are read from the stretch's start up to the jump.
    expect(w.log.filter((line) => line === "decode 120")).toHaveLength(1);
    expect(w.frames.closed).toBe(w.frames.made);
  });

  it("a calm stretch whose two ends are two shots is read five times a second, and its cut to the frame", async () => {
    // Another picture from 2.5 s on, the face in the same place: V6.5 reads nothing between the keyframes at 2 s and 4 s.
    const o = { faceAt: () => 0.5, cutAtUs: 2_500_000 };
    const before = world({ a: fileOf(8, 2).source }, o);
    await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, before.deps);
    expect(times(before).filter((t) => t > 2000 && t < 4000)).toEqual([]);
    const w = world({ a: fileOf(8, 2).source }, o);
    await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000, every: true }, w.deps);
    const taken = times(w);
    expect(new Set(taken).size).toBe(taken.length);
    const inside = taken.filter((t) => t > 2000 && t < 4000);
    expect(inside.filter((t) => t % 200 === 0)).toEqual(Array.from({ length: 9 }, (_, i) => 2200 + i * 200));
    // And the five frames between the two samples the picture changes between (P280a), as in any refined stretch.
    expect(inside.filter((t) => t % 200 !== 0)).toHaveLength(5);
    expect(inside.filter((t) => t % 200 !== 0).every((t) => t > 2400 && t < 2600)).toBe(true);
    // The stretches either side of it are one shot each: looked at twice a second, and not read as one with it.
    expect(taken.filter((t) => t > 0 && t < 2000)).toEqual([500, 1000, 1500]);
    expect(taken.filter((t) => t > 4000 && t < 6000)).toEqual([4500, 5000, 5500]);
  });

  it("a look is never more than 16 frames after the one before: a clip of 60 frames a second is looked at more often", async () => {
    const fast = fileOf(4, 2);
    for (const one of fast.source.samples) {
      one.durationUs = 16_667;
    }
    const w = world({ a: fast.source });
    await frameClip({ files: [whole("a", 4)], clipInfo: CLIP, joins: [], budgetMs: 100_000, every: true }, w.deps);
    // 16 frames of 16.667 ms are 267 ms: the first frame shown at or after each such step (the fake's frames are
    // still shown 33 ms apart, so that is every ninth of them), not one every 500 ms.
    expect(times(w).filter((t) => t < 2000)).toEqual([0, 300, 600, 900, 1200, 1500, 1800]);
  });

  it("the calm stretches come last: the one where the face moved is read first, and the answer is partial until all are", async () => {
    // The face moves between the keyframes at 4 s and 6 s; everywhere else it holds.
    const faceAt = (ptsUs: number): number => (ptsUs < 6_000_000 ? 0.3 : 0.6);
    const w = world({ a: fileOf(8, 2).source }, { faceAt, detectMs: 100 });
    // The four keyframes take 400 ms and a stretch 900 ms (9 detections): a second one like it would end past the budget.
    const framed = await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 400 + 1500 + 200, every: true }, w.deps);
    expect(framed).toMatchObject({ outcome: "partial", samples: 4 + 9 });
    const refined = times(w).filter((t) => t % 2000 !== 0);
    expect(Math.min(...refined)).toBeGreaterThan(4000);
    expect(Math.max(...refined)).toBeLessThan(6000);
    // The same clip without `every`, and all the time it wants: that one stretch is all it reads, and the answer is ok.
    const w2 = world({ a: fileOf(8, 2).source }, { faceAt, detectMs: 100 });
    expect(await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w2.deps)).toMatchObject({ outcome: "ok" });
    const read = times(w2).filter((t) => t % 2000 !== 0);
    expect(read.length).toBeGreaterThanOrEqual(9);
    expect(Math.min(...read)).toBeGreaterThan(4000);
    expect(Math.max(...read)).toBeLessThan(6000);
  });

  it("a part's first second before its first keyframe is read, where a head of four seconds or less was left out", async () => {
    // The part plays the file's 9 s to 12 s as the clip's 0 s to 3 s: its one keyframe (the file's 10 s) is the clip's 1 s.
    const read: FrameRead = { path: "a", startsAt: 100_000, fromMs: 109_000, toMs: 112_000, at: 0 };
    const without = world({ a: fileOf(30, 10).source }, { faceAt: () => 0.5 });
    await frameClip({ files: [read], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, without.deps);
    expect(times(without)).toEqual([1000]);
    const part = fileOf(30, 10);
    const w = world({ a: part.source }, { faceAt: () => 0.5 });
    const framed = await frameClip({ files: [read], clipInfo: CLIP, joins: [], budgetMs: 100_000, every: true }, w.deps);
    expect(framed).toMatchObject({ outcome: "ok" });
    const taken = times(w);
    expect(taken[0]).toBe(0);
    expect(taken.filter((t) => t < 1000)).toHaveLength(5);
    expect(Math.max(...taken)).toBe(2800);
    expect(taken.every((t) => t >= 0 && t < 3000)).toBe(true);
    // Decoded from the file's first keyframe: nothing can be shown from the middle of a group.
    expect(part.reads).toContain(0);
    expect(w.frames.closed).toBe(w.frames.made);
  });
});

describe("frameClip: a picture that changes all at once (P281)", () => {
  it("reads every frame round a cut that neither the histogram nor the face shows, and measures stillness in time order", async () => {
    // The face stays at the middle; at 7.1 s the picture's two halves change places.
    const w = world({ a: fileOf(10, 5).source }, { swapAtUs: 7_100_000 });
    const framed = await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps);
    expect(framed).toMatchObject({ outcome: "ok", samples: 2 + 24 + 24 + 5 });
    expect(times(w).filter((t) => t > 7000 && t < 7200)).toEqual([7033, 7067, 7100, 7133, 7167]);
    // Given to the core in order of time, each sample's stillness is against the one before it: the first knows none,
    // the cut's own frame is wholly changed, every other is wholly still.
    const still = (t: number): number | undefined => w.built.find((sample) => sample.at === t)?.still;
    expect(w.built.map((sample) => sample.at)).toEqual([...w.built.map((sample) => sample.at)].sort((a, b) => a - b));
    expect(still(0)).toBe(0);
    expect(still(7100)).toBe(0);
    expect(w.built.filter((sample) => sample.at !== 0 && sample.at !== 7100).every((sample) => sample.still === 1)).toBe(true);
    // Without the cut, nothing is read twice.
    const calm = world({ a: fileOf(10, 5).source }, { swapAtUs: 99_000_000 });
    expect(await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, calm.deps)).toMatchObject({ outcome: "ok", samples: 2 + 24 + 24 });
  });
});

describe("frameClip: a face that jumps (P280a)", () => {
  /** Two cameras on one room: the picture does not change, the face is at 0.3 until 7.1 s and at 0.7 from then on. */
  const cutAt = (us: number) => (ptsUs: number): number => (ptsUs < us ? 0.3 : 0.7);
  const decodes = (w: World): string[] => w.log.filter((line) => line.startsWith("decode "));

  it("reads every frame between the two samples where the face jumped, and nothing more", async () => {
    const a = fileOf(10, 5);
    const w = world({ a: a.source }, { faceAt: cutAt(7_100_000) });
    const framed = await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps);
    expect(framed).toMatchObject({ outcome: "ok", samples: 2 + 24 + 24 + 5 });
    // Two keyframes, the two long groups, then the last group again up to the frame before 7.2 s (the file's samples 150 to 215).
    expect(decodes(w)).toEqual(["decode 1", "decode 1", "decode 150", "decode 150", "decode 66"]);
    // The five frames between 7.0 s and 7.2 s, each sampled: the jump is now between two neighbouring frames.
    expect(times(w).filter((t) => t > 7000 && t < 7200)).toEqual([7033, 7067, 7100, 7133, 7167]);
    const at = (t: number): number => {
      const face = w.built.find((sample) => sample.at === t)?.faces[0];
      return face === undefined ? Number.NaN : face.rect.x + face.rect.w / 2;
    };
    expect(at(7067)).toBeCloseTo(0.3);
    expect(at(7100)).toBeCloseTo(0.7);
    expect(w.frames.closed).toBe(w.frames.made);
  });

  it("a jump onto a keyframe sample is read too: the frames before the keyframe", async () => {
    // Keyframes every second; the cut is at 4.0 s exactly, in the same picture.
    const w = world({ a: fileOf(8, 1).source }, { faceAt: cutAt(4_000_000) });
    expect(await frameClip({ files: [whole("a", 8)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps)).toMatchObject({ outcome: "ok" });
    // The stretch from 3 s to 4 s (samples 90 to 119), then its frames after 3.8 s again.
    expect(decodes(w).filter((line) => line !== "decode 1")).toEqual(["decode 30", "decode 30"]);
    expect(times(w).filter((t) => t > 3800 && t < 4000)).toEqual([3833, 3867, 3900, 3933, 3967]);
  });

  it("with no room left in the budget the cut stays between the two samples and the answer is partial", async () => {
    // The keyframe pass takes 100 ms and each stretch 1,200 ms: at 2,500 ms a third stretch's worth no longer fits in 2,600.
    const w = world({ a: fileOf(10, 5).source }, { faceAt: cutAt(7_100_000), detectMs: 50 });
    const framed = await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 2600 }, w.deps);
    expect(framed).toMatchObject({ outcome: "partial", samples: 2 + 24 + 24 });
    expect(decodes(w)).toEqual(["decode 1", "decode 1", "decode 150", "decode 150"]);
    // With room, the same clip is whole.
    const roomy = world({ a: fileOf(10, 5).source }, { faceAt: cutAt(7_100_000), detectMs: 50 });
    expect(await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 2500 + 1200 }, roomy.deps)).toMatchObject({ outcome: "ok", samples: 2 + 24 + 24 + 5 });
  });

  it("at most two jumps of one stretch are read frame by frame", async () => {
    // Back and forth three times inside one group of pictures: at 6.1 s, 7.1 s and 8.1 s.
    const flips = (ptsUs: number): number => ([6_100_000, 7_100_000, 8_100_000].filter((us) => ptsUs >= us).length % 2 === 0 ? 0.3 : 0.7);
    const w = world({ a: fileOf(10, 5).source }, { faceAt: flips });
    expect(await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps)).toMatchObject({ outcome: "ok", samples: 2 + 24 + 24 + 5 + 5 });
    expect(decodes(w)).toEqual(["decode 1", "decode 1", "decode 150", "decode 150", "decode 36", "decode 66"]);
    expect(times(w).filter((t) => t > 8000 && t < 8200)).toEqual([]);
  });

  it("a decoder that fails while the frames are read again leaves what was sampled and the answer partial", async () => {
    // 2 keyframes and two stretches of 150 are decoded; the read around the jump fails on its tenth frame.
    const w = world({ a: fileOf(10, 5).source }, { faceAt: cutAt(7_100_000), failDecodeAt: 2 + 150 + 150 + 10 });
    const framed = await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps);
    expect(framed).toMatchObject({ outcome: "partial", samples: 2 + 24 + 24 });
    expect(w.frames.closed).toBe(w.frames.made);
  });

  it("a face that walks is never read frame by frame, and a cancel between a stretch and its jump ends the pass", async () => {
    const walking = (ptsUs: number): number => 0.2 + 0.06 * (ptsUs / 1_000_000);
    const w = world({ a: fileOf(10, 5).source }, { faceAt: walking });
    await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, w.deps);
    expect(decodes(w)).toEqual(["decode 1", "decode 1", "decode 150", "decode 150"]);
    // The pass asks whether it is cancelled before each keyframe (2), each stretch (2) and each read around a jump.
    const cancelled = world({ a: fileOf(10, 5).source }, { faceAt: cutAt(7_100_000), cancelAfter: 4 });
    expect(await frameClip({ files: [whole("a", 10)], clipInfo: CLIP, joins: [], budgetMs: 100_000 }, cancelled.deps)).toBe("cancelled");
    expect(cancelled.log).toContain("decoder closed");
  });
});

describe("frameClip: no path, quietly", () => {
  const run = (clipInfo: ClipInfo, files: FrameRead[], w: World) => frameClip({ files, clipInfo, joins: [], budgetMs: 10_000 }, w.deps);

  it("a decoder that fails on a keyframe gives none, with every frame closed", async () => {
    const w = world({ a: fileOf(6, 1).source }, { failDecodeAt: 3 });
    expect(await run(CLIP, [whole("a", 6)], w)).toEqual({ keys: [], outcome: "none", ms: 0, samples: 0 });
    expect(w.frames).toEqual({ made: 2, closed: 2 });
    expect(w.log[w.log.length - 1]).toBe("decoder closed");
  });

  it("a picture that cannot be scaled gives none, and its frame is closed all the same", async () => {
    const w = world({ a: fileOf(6, 1).source }, { pictureThrows: true });
    expect(await run(CLIP, [whole("a", 6)], w)).toMatchObject({ outcome: "none", keys: [] });
    expect(w.frames).toEqual({ made: 1, closed: 1 });
  });

  it("a rotated clip, another codec, no file, a file that cannot be opened or has no description: none, and nothing is decoded", async () => {
    const rotated = { ...CLIP, rotation: "r90" } as ClipInfo;
    const hevc = { ...CLIP, video_codec_string: "hvc1.1.6.L93.90" };
    const cases: [ClipInfo, FrameRead[], Record<string, FrameSource>][] = [
      [rotated, [whole("a", 6)], { a: fileOf(6, 1).source }],
      [hevc, [whole("a", 6)], { a: fileOf(6, 1).source }],
      [CLIP, [], { a: fileOf(6, 1).source }],
      [CLIP, [whole("missing", 6)], {}],
      [CLIP, [whole("a", 6)], { a: fileOf(6, 1, { description: false }).source }],
      [CLIP, [whole("a", 6)], { a: fileOf(6, 1, { failAt: 0 }).source }],
    ];
    for (const [clipInfo, files, sources] of cases) {
      const w = world(sources);
      expect(await run(clipInfo, files, w)).toMatchObject({ keys: [], outcome: "none" });
      expect(w.frames.made).toBe(0);
    }
  });

  it("a file that cannot be opened does not stop the files that can", async () => {
    const w = world({ b: fileOf(4, 1).source });
    const files: FrameRead[] = [whole("missing", 4), { ...whole("b", 4), at: 4000 }];
    expect(await run(CLIP, files, w)).toMatchObject({ outcome: "ok", samples: 4 });
    expect(times(w)).toEqual([4000, 5000, 6000, 7000]);
  });

  it("a cancelled job answers cancelled and closes what it opened", async () => {
    const a = fileOf(6, 1);
    const w = world({ a: a.source }, { cancelAfter: 2 });
    expect(await run(CLIP, [whole("a", 6)], w)).toBe("cancelled");
    expect(w.frames.closed).toBe(w.frames.made);
    expect(a.closed()).toBe(1);
    expect(w.built).toEqual([]);
  });
});

describe("pictureStats", () => {
  const picture = (fill: (x: number, y: number) => number, side = 16): Picture => {
    const rgba = new Uint8ClampedArray(side * side * 4);
    for (let y = 0; y < side; y += 1) {
      for (let x = 0; x < side; x += 1) {
        rgba.fill(fill(x, y), (y * side + x) * 4, (y * side + x) * 4 + 3);
      }
    }
    return { rgba, frame: { width: side, height: side, scale: 1, inW: side, inH: side } };
  };

  it("puts a picture of one grey in one bin, with no edge, and calls the first picture not still", () => {
    const stats = pictureStats(picture(() => 100), undefined);
    expect(stats.luma[6]).toBe(255);
    expect(stats.luma.reduce((sum, v) => sum + v, 0)).toBe(255);
    expect(stats.edges).toBe(0);
    expect(stats.still).toBe(0);
  });

  it("calls the same picture again wholly still, and a changed half half still", () => {
    const first = pictureStats(picture(() => 100), undefined);
    // P281: unchanged is the same value or one level off; "within 8 levels" (103, as this read until then) is a change.
    expect(pictureStats(picture(() => 101), first.grid).still).toBe(1);
    expect(pictureStats(picture(() => 102), first.grid).still).toBe(0);
    expect(pictureStats(picture((x) => (x < 8 ? 100 : 200)), first.grid).still).toBe(0.5);
  });

  it("P281: measures each sample's stillness against the sample before it in time, whatever order they were read in", () => {
    const grey = (v: number) => pictureStats(picture(() => v), undefined).grid;
    const half = pictureStats(picture((x) => (x < 8 ? 100 : 200)), undefined).grid;
    const at = (ms: number): FaceSample => ({ at: ms as FaceSample["at"], faces: [], luma: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], still: 0.123, edges: 0 });
    // Read as the pass reads: the keyframes at 0 and 2,000 first, then the pictures between them.
    const taken = [
      { sample: at(0), grid: grey(100) },
      { sample: at(2_000), grid: grey(200) },
      { sample: at(500), grid: grey(100) },
      { sample: at(1_000), grid: half },
    ];
    stillInOrder(taken);
    expect(taken.map((t) => t.sample.still)).toEqual([0, 0.5, 1, 0.5]);
    expect(stillSince(undefined, grey(100))).toBe(0);
    expect(stillSince(new Uint8Array(3), grey(100))).toBe(0);
  });

  it("counts edges where neighbouring pixels differ, and splits two greys between two bins", () => {
    // The statistics read every fourth pixel: bars four pixels wide alternate there.
    const bars = pictureStats(picture((x) => (Math.floor(x / 4) % 2 === 0 ? 20 : 220)), undefined);
    expect(bars.edges).toBeGreaterThan(0.5);
    expect(bars.luma[1]).toBeGreaterThan(100);
    expect(bars.luma[13]).toBeGreaterThan(100);
  });
});
