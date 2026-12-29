// V6.11 (P597; D-1197 to D-1199, D-1210, D-1211, §6.3): the person of the title's seconds, cut out for the title to stand
// behind: every picture that a preview may show there, in 16 grey levels, packed, each with its own time in the file that
// is drawn; and a coarse grid of eight of them, from which the scene finds the title's place. On the own room the cutter
// runs; for a new background the kept cutouts are read, through the place that the person was given. The recordings are
// only read.

import type { CoreApi } from "../../wasm/load-core";
import { fileRandomAccess } from "../media/file-random-access";
import type { OpfsSink } from "../render/opfs-sink";
import type { BakePart, Grid, PartSpan, TitleAsk, TitleFrom, TitleMade } from "./bake-protocol";
import { matteOf, own as ownCompose, taking } from "./compose-short";
import { cutFrames, watch } from "./cut-frames";
import { type From as CutFrom, inPairs, smallSize } from "./cut-short";
import { type OpenCutter, type Size, Trouble } from "./cutter";
import { BAKED, recordingUnder, type Window } from "./look-numbers";
import { everyPicture, framesTaken, openPart, type PartReader, type Taken, WAITING_MAX } from "./read-part";
import { blurred, INSIDE, LOOSE, openRepair } from "./repair";
import { packPlane, packPlanes, type PlaneFrame, unpackPlane, unpackPlanes } from "./runs";
import { hasJumped, type Room } from "./shift";

/** The kept cutouts' longest side, and the grid's (§6.3, §6.4). */
const LONG = 1280;
const GRID_LONG = 48;
/** Sixteen levels: under 8 of 255 is none, over 247 is all. */
export const LEVEL = 17;
/** A larger file is not made: it is read into memory whole (D-1197). */
export const MOST_BYTES = 24_000_000;
/** The softness of what the clean-up found to be inside, as the drawing has it. */
const INSIDE_BLUR = 2;

/** What the browser and the disk give, replaced in the test. */
export type From = Pick<CutFrom, "getFile" | "openSink" | "dropEmpty" | "sheet"> & {
  openPart: (core: CoreApi, file: Blob, part: BakePart, waiting: number, pick: (table: ArrayLike<number>) => Taken[]) => PartReader;
  /** A picture drawn into `box` of a black plane of `size`, its grey read. */
  greyIn: (size: Size) => (picture: VideoFrame, box: Box) => Promise<Uint8Array>;
};
type Box = { x: number; y: number; w: number; h: number };

function greyIn({ w, h }: Size): ReturnType<From["greyIn"]> {
  const canvas = new OffscreenCanvas(w, h);
  const draw = canvas.getContext("2d");
  if (draw === null) {
    throw new Trouble("failed", "no canvas");
  }
  draw.imageSmoothingQuality = "high";
  return async (picture, box) => {
    draw.fillStyle = "#000000";
    draw.fillRect(0, 0, w, h);
    draw.drawImage(picture, box.x, box.y, box.w, box.h);
    const read = new VideoFrame(canvas, { timestamp: 0 });
    try {
      const rgba = new Uint8Array(w * h * 4);
      await read.copyTo(rgba, { format: "RGBA" });
      return greyOf(rgba);
    } finally {
      read.close();
    }
  };
}

const own = (): From => {
  const { getFile, openSink, dropEmpty, sheet } = ownCompose();
  return { getFile, openSink, dropEmpty, sheet, greyIn, openPart: (core, file, part, waiting, pick) => openPart(core, file, part, undefined, waiting, pick) };
};

/** `rgba`'s first byte of each four. */
function greyOf(rgba: Uint8Array): Uint8Array {
  const grey = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < grey.length; i += 1) {
    grey[i] = rgba[i * 4] ?? 0;
  }
  return grey;
}

/** The recording's shape, at most 1280 long, even sides. */
export function titleSize(width: number, height: number): Size {
  const k = Math.min(1, LONG / Math.max(width, height));
  const even = (n: number): number => Math.max(2, 2 * Math.round((n * k) / 2));
  return { w: even(width), h: even(height) };
}

// ── One cutout ───────────────────────────────────────────────────────────────

type Small = { w: number; h: number; data: Uint8Array };

const FAR = INSIDE_BLUR * 3;
/** A bell's weights from its middle outwards; both sides together are one. */
const BELL = ((): Float32Array => {
  const bell = Float32Array.from({ length: FAR + 1 }, (_, i) => Math.exp(-(i * i) / (2 * INSIDE_BLUR * INSIDE_BLUR)));
  const whole = bell.reduce((sum, weight, i) => sum + (i === 0 ? weight : 2 * weight), 0);
  return bell.map((weight) => weight / whole);
})();

/** `count` lines of `long` values, `step` apart, the lines `next` apart, each softened with its ends repeated outwards. */
function softened(from: Float32Array, step: number, long: number, count: number, next: number): Float32Array {
  const to = new Float32Array(from.length);
  const line = new Float32Array(long + 2 * FAR);
  for (let n = 0; n < count; n += 1) {
    const begin = n * next;
    let sum = 0;
    for (let i = 0; i < long; i += 1) {
      const value = from[begin + i * step] ?? 0;
      line[i + FAR] = value;
      sum += value;
    }
    // Most lines hold nobody.
    if (sum === 0) {
      continue;
    }
    line.fill(line[FAR] ?? 0, 0, FAR);
    line.fill(line[long + FAR - 1] ?? 0, long + FAR);
    for (let i = 0; i < long; i += 1) {
      let soft = (BELL[0] ?? 0) * (line[i + FAR] ?? 0);
      for (let d = 1; d <= FAR; d += 1) {
        soft += (BELL[d] ?? 0) * ((line[i + FAR - d] ?? 0) + (line[i + FAR + d] ?? 0));
      }
      to[begin + i * step] = soft;
    }
  }
  return to;
}

/** 1 where `plane` holds what `is` says, else 0. */
function where({ data }: Small, is: (value: number) => boolean): Float32Array {
  const of = new Float32Array(data.length);
  for (let i = 0; i < of.length; i += 1) {
    of[i] = is(data[i] ?? 0) ? 1 : 0;
  }
  return of;
}

/** Between which two of `long` small pixels each of `count` pixels lies, and how far; the pixel's middle is at `start + (i + 0.5) * step`, a share of the whole. */
function between(count: number, start: number, step: number, long: number): { low: Int32Array; share: Float32Array; isIn: Uint8Array } {
  const [low, share, isIn] = [new Int32Array(count), new Float32Array(count), new Uint8Array(count)];
  for (let i = 0; i < count; i += 1) {
    const at = start + (i + 0.5) * step;
    const there = Math.min(Math.max(at * long - 0.5, 0), long - 1);
    low[i] = Math.floor(there);
    share[i] = there - Math.floor(there);
    isIn[i] = at >= 0 && at <= 1 ? 1 : 0;
  }
  return { low, share, isIn };
}

/**
 * The cutout as it is kept, in levels of 0 to 15: `grey` where it is near the person, or what the clean-up found to be
 * inside, whichever is more, as the drawing has it (`look.wgsl.ts`, `cutout`). `under`: the shares of the recording that lie
 * under `size`; what lies outside the recording is nobody.
 */
export function joined(grey: Uint8Array, { w, h }: Size, plane: Small, under: { x: number; y: number; stepX: number; stepY: number } = { x: 0, y: 0, stepX: 1 / w, stepY: 1 / h }): Uint8Array {
  const near = where(plane, (value) => value !== LOOSE);
  const inside = softened(softened(where(plane, (value) => value === INSIDE), 1, plane.w, plane.h, plane.w), plane.w, plane.h, plane.w, 1);
  const columns = between(w, under.x, under.stepX, plane.w);
  const rows = between(h, under.y, under.stepY, plane.h);
  const out = new Uint8Array(w * h);
  const [nearLine, insideLine] = [new Float32Array(plane.w), new Float32Array(plane.w)];
  for (let y = 0; y < h; y += 1) {
    if (rows.isIn[y] === 0) {
      continue;
    }
    const top = (rows.low[y] ?? 0) * plane.w;
    const next = Math.min((rows.low[y] ?? 0) + 1, plane.h - 1) * plane.w;
    const down = rows.share[y] ?? 0;
    for (let i = 0; i < plane.w; i += 1) {
      nearLine[i] = (near[top + i] ?? 0) * (1 - down) + (near[next + i] ?? 0) * down;
      insideLine[i] = (inside[top + i] ?? 0) * (1 - down) + (inside[next + i] ?? 0) * down;
    }
    for (let x = 0; x < w; x += 1) {
      if (columns.isIn[x] === 0) {
        continue;
      }
      const left = columns.low[x] ?? 0;
      const right = Math.min(left + 1, plane.w - 1);
      const across = columns.share[x] ?? 0;
      const seen = ((grey[y * w + x] ?? 0) / 255) * ((nearLine[left] ?? 0) * (1 - across) + (nearLine[right] ?? 0) * across);
      const solid = (insideLine[left] ?? 0) * (1 - across) + (insideLine[right] ?? 0) * across;
      out[y * w + x] = Math.floor(((seen > solid ? seen : solid) * 255) / LEVEL + 0.5);
    }
  }
  return out;
}

/** The person's share in each cell of a grid 48 long, two hex digits each, by rows. */
export function cellsOf(levels: Uint8Array, { w, h }: Size): { w: number; h: number; cells: string } {
  const k = GRID_LONG / Math.max(w, h);
  const grid = { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  const sums = new Float64Array(grid.w * grid.h);
  const counts = new Uint32Array(grid.w * grid.h);
  const column = Int32Array.from({ length: w }, (_, x) => Math.floor((x * grid.w) / w));
  for (let y = 0; y < h; y += 1) {
    const row = Math.floor((y * grid.h) / h) * grid.w;
    for (let x = 0; x < w; x += 1) {
      const cell = row + (column[x] ?? 0);
      sums[cell] = (sums[cell] ?? 0) + (levels[y * w + x] ?? 0) * LEVEL;
      counts[cell] = (counts[cell] ?? 0) + 1;
    }
  }
  return { ...grid, cells: Array.from(sums, (sum, i) => Math.round(sum / (counts[i] ?? 1)).toString(16).padStart(2, "0")).join("") };
}

// ── The title's seconds ──────────────────────────────────────────────────────

/** Every picture of `file`'s table, by `pick`. */
function picturesOf(core: CoreApi, file: Blob, pick: (table: ArrayLike<number>) => Taken[]): Taken[] {
  const demuxer = core.openDemuxerReader(fileRandomAccess(file));
  if ("rejected" in demuxer) {
    throw new Trouble("decode", demuxer.rejected);
  }
  try {
    return pick(demuxer.videoSampleTable());
  } finally {
    demuxer.free();
  }
}

/** Those that are on screen inside `span`, by the time they have in the file that is drawn. */
const inSpan = (all: readonly Taken[], { fromUs, toUs }: PartSpan): Taken[] => all.filter(({ writeUs, lengthUs }) => writeUs + lengthUs > fromUs && writeUs < toUs);

/** The finished cutouts, in the order they came; it says when they are too many. */
type Kept = { frames: PlaneFrame[]; add: (part: number, timeUs: number, levels: Uint8Array) => void };
class TooBig extends Error {}

function keeper(most: number): Kept {
  const frames: PlaneFrame[] = [];
  const known = new Set<string>();
  let bytes = 0;
  return {
    frames,
    add: (part, timeUs, levels) => {
      const name = `${String(part)} ${String(timeUs)}`;
      if (known.has(name)) {
        return;
      }
      known.add(name);
      const data = packPlane(levels);
      bytes += data.length;
      if (bytes > most) {
        throw new TooBig();
      }
      frames.push({ part, timeUs, data });
    },
  };
}

type Work = { core: CoreApi; signal: AbortSignal; from: From; kept: Kept; moved: (count: number) => void };

/** One stretch of the recording through the cutter, every picture of it, with the clean-up of a whole cut (§7.2). */
async function cutSpan({ core, signal, from, kept, moved }: Work, cutter: OpenCutter, o: { n: number; part: BakePart; file: Blob; pictures: readonly Taken[]; cuts: readonly number[] }): Promise<void> {
  const { n, part, file, pictures } = o;
  const size = titleSize(part.width, part.height);
  const small = smallSize(part.width, part.height);
  const times: number[] = [];
  /** The cutouts that wait for their repair plane, packed. */
  const waiting: Uint8Array[] = [];
  const grey = new Uint8Array(size.w * size.h);
  let done = 0;
  const repair = openRepair(small.w, small.h, (plane) => {
    if (unpackPlane(waiting[done] ?? new Uint8Array(0), grey)) {
      kept.add(n, times[done] ?? 0, joined(grey, size, { ...small, data: plane }));
    }
    waiting[done] = new Uint8Array(0);
    done += 1;
  });
  const [large, little] = [from.sheet(size), from.sheet(small)];
  let now: Uint32Array = new Uint32Array(0);
  let near: Room["near"] | undefined;
  let given: { picture: Uint32Array; atUs: number }[] = [];
  const readGiven = async (): Promise<void> => {
    if (given.length === 0) {
      return;
    }
    const [cutouts, smalls] = [await large.read(), await little.read()];
    for (const [i, { picture, atUs }] of given.entries()) {
      times.push(atUs);
      waiting.push(packPlane(greyOf(cutouts[i] ?? new Uint8Array(0))));
      near = repair.push(greyOf(smalls[i] ?? new Uint8Array(0)), picture);
    }
    moved(given.length);
    given = [];
  };
  const first = pictures[0]?.atUs ?? 0;
  const reading = inPairs(from.openPart(core, file, part, WAITING_MAX - 1, () => [...pictures]), from.sheet(small));
  try {
    await cutFrames(reading, cutter, {
      size,
      cuts: o.cuts.filter((at) => at > first),
      signal,
      hasJumped: () => {
        const before = now;
        now = blurred(reading.small(), small.w, small.h);
        return near !== undefined && hasJumped({ w: small.w, h: small.h, picture: before, near }, now);
      },
      // A reader's first picture has the time 0, wherever it was opened: the picture's own is meant here.
      onCut: async ({ frame, cutout }) => {
        const place = given.length === 0 ? 0 : 1;
        large.put(place, cutout);
        little.put(place, cutout);
        given.push({ picture: now, atUs: frame.timestamp });
        if (given.length === 2) {
          await readGiven();
        }
      },
    });
    await readGiven();
  } finally {
    reading.close();
  }
  repair.end();
}

/** One stretch out of the kept cutouts, as it lies in the finished picture: no model (D-1204). */
async function readSpan({ core, signal, from, kept, moved }: Work, size: Size, { cut, place }: Extract<TitleFrom, { room: "baked" }>, o: { n: number; part: BakePart; pictures: readonly Taken[] }): Promise<void> {
  const { n, part, pictures } = o;
  const { within, moved: alive, end } = watch(signal);
  const under: Window = recordingUnder(place, { w: size.w, h: size.h, scale: size.h / BAKED.h });
  const box = { x: -under.x / under.step, y: -under.y / under.step, w: part.width / under.step, h: part.height / under.step };
  const shares = { x: under.x / part.width, y: under.y / part.height, stepX: under.step / part.width, stepY: under.step / part.height };
  let reading: PartReader | undefined;
  try {
    const { matte = "", fix = "" } = cut.parts[n] ?? {};
    const [file, planes] = [await within(from.getFile(matte)), unpackPlanes(new Uint8Array(await within((await from.getFile(fix)).arrayBuffer())))];
    if (planes === null) {
      throw new Trouble("failed", "the repair planes cannot be read");
    }
    const { width: w, height: h } = planes;
    const planeAt = new Map(planes.frames.map(({ timeUs, data }) => [timeUs, data]));
    /** D-1211: the finished file has the step's time, the kept cutout the picture's own. */
    const writtenAt = new Map(pictures.map(({ atUs, writeUs }) => [atUs, writeUs]));
    const grey = from.greyIn(size);
    const data = new Uint8Array(w * h);
    reading = from.openPart(core, file, matteOf(core, file, matte, part), WAITING_MAX, (table) => everyPicture(table).filter(({ atUs }) => writtenAt.has(atUs)));
    for (;;) {
      const next = await taking(within, reading.next());
      if (next === undefined) {
        break;
      }
      try {
        const { timestamp } = next.frame;
        const plane = planeAt.get(timestamp);
        const writeUs = writtenAt.get(timestamp);
        if (plane === undefined || writeUs === undefined || !unpackPlane(plane, data)) {
          throw new Trouble("failed", `no repair plane at ${String(timestamp)}`);
        }
        kept.add(n, writeUs, joined(await within(grey(next.frame, box)), size, { w, h, data }, shares));
      } finally {
        next.frame.close();
      }
      alive();
      moved(1);
    }
  } finally {
    reading?.close();
    end();
  }
}

/** The grid at the moments whose picture came: the last one that began by then, in the same file. `atMs` is only handed on (D-1210). */
export function gridOf(moments: TitleAsk["moments"], frames: readonly PlaneFrame[], size: Size): Grid | null {
  const levels = new Uint8Array(size.w * size.h);
  const at: Grid["at"] = [];
  let sides = { w: 0, h: 0 };
  for (const { part, timeUs, atMs } of moments) {
    const same = frames.filter((frame) => frame.part === part);
    const shown = same.reduce<PlaneFrame | undefined>((best, one) => (one.timeUs <= timeUs + 1_000 && (best === undefined || one.timeUs > best.timeUs) ? one : best), undefined) ?? same[0];
    if (shown !== undefined && unpackPlane(shown.data, levels)) {
      const { w, h, cells } = cellsOf(levels, size);
      sides = { w, h };
      at.push({ atMs, cells });
    }
  }
  return at.length === 0 ? null : { ...sides, at };
}

export const titleFile = (into: string): string => `${into}/title-${crypto.randomUUID().slice(0, 8)}.bin`;

/** The title's cutouts and their grid, whole. Throws a `Trouble`, or what the disk said, and then leaves no file of its own. */
export async function titleCut(
  { from: room, ask, into }: { from: TitleFrom; ask: TitleAsk; into: string },
  o: { signal: AbortSignal; core: () => Promise<CoreApi>; /** Asked for only on the own room. */ cutter: () => Promise<OpenCutter>; onProgress: (done: number, total: number) => void; most?: number; from?: From },
): Promise<TitleMade> {
  const { signal, onProgress, most = MOST_BYTES, from = own() } = o;
  const core = await o.core();
  const kept = keeper(most);
  let cutter: OpenCutter | undefined;
  let sink: Pick<OpfsSink, "writeAt" | "close" | "abort"> | undefined;
  try {
    const { parts } = room;
    const pick = room.room === "own" ? everyPicture : framesTaken;
    const spans = [];
    for (const span of ask.spans) {
      const part = parts[span.part];
      if (part === undefined) {
        throw new Trouble("failed", `no part ${String(span.part)}`);
      }
      const file = await from.getFile(part.path);
      spans.push({ n: span.part, part, file, pictures: inSpan(picturesOf(core, file, pick), span) });
    }
    const some = spans.filter(({ pictures }) => pictures.length > 0);
    const [first] = some;
    if (first === undefined) {
      throw new Trouble("decode", "no picture");
    }
    const total = some.reduce((sum, { pictures }) => sum + pictures.length, 0);
    let done = 0;
    onProgress(0, total);
    const work: Work = { core, signal, from, kept, moved: (count) => onProgress((done += count), total) };
    const size = room.room === "own" ? titleSize(first.part.width, first.part.height) : titleSize(BAKED.w, BAKED.h);
    for (const one of some) {
      if (room.room === "own") {
        cutter ??= await o.cutter();
        await cutSpan(work, cutter, { ...one, cuts: room.cuts[one.n] ?? [] });
      } else {
        await readSpan(work, size, room, one);
      }
    }
    cutter?.close();
    cutter = undefined;
    const grid = gridOf(ask.moments, kept.frames, size);
    if (grid === null) {
      throw new Trouble("failed", "no moment");
    }
    if (signal.aborted) {
      throw new Trouble("cancelled");
    }
    const files = room.room === "own" ? parts.map(({ path }) => path) : room.paths;
    const path = titleFile(into);
    sink = await from.openSink(path);
    sink.writeAt(0 as Parameters<OpfsSink["writeAt"]>[0], packPlanes({ width: size.w, height: size.h, files, frames: kept.frames }));
    await sink.close();
    return { path, spans: ask.spans, grid };
  } catch (thrown) {
    await sink?.abort().catch(() => undefined);
    await from.dropEmpty(into).catch(() => undefined);
    if (thrown instanceof TooBig) {
      return { none: "too_big" };
    }
    throw thrown;
  } finally {
    cutter?.close();
  }
}
