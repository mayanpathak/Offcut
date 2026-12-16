// V6.5 (v6.5implementation D-630, §8; TE-37's "As measured"): the sampler. A
// clip's files to face samples, and from them to its `FramePath`'s keys.
//
// 1. Every file is opened in place with `getFile()`, never an access handle,
//    and the bytes of every keyframe it will decode are read first (D-628):
//    the render session holds a short's part files with exclusive handles,
//    and the pass must never wait on one or block one.
// 2. The keyframe pass: each chosen sync sample is decoded alone, scaled to
//    the detector's picture, read back and closed, then detected. At most one
//    per `KEY_STEP_MS`; the long test videos have one about every 5 s.
// 3. The refinement, inside `budgetMs`: the stretches between two keyframe
//    samples that ask for it are decoded forward and sampled `FACE_FPS` times
//    a second: where the face moved most first, then where it was lost or
//    found, then a long group of pictures. A move or a loss counts only
//    between two samples of one shot: a jump across a cut is not a move. A stretch is begun only if one
//    like the last would still end inside the budget; what is sampled when
//    the budget ends is what the path is built from (the outcome `partial`).
// 4. P280a (CP 1's questions 7 and 8), widened in P281: where a shot starts
//    between two samples of a refined stretch (the core's `cut_between`:
//    the histogram changed, the one face is somewhere else faster than a
//    person can get there, or the picture changed all at once), every frame
//    between those two samples is read, under the same budget rule, so the
//    path's cut is on the cut's own frame and a layout never changes late.
//
// A decoder gives out only a few frames at a time: every frame is scaled and
// closed inside the output callback, and none is ever held (TE-37).
//
// Times are the clip's recording time through the reads' regions. Any
// failure gives fewer samples or the outcome `none`: the clip is then framed
// as before V6.5. The pass never fails a job.

import type { ClipInfo, FaceBox, FaceSample, FrameKey } from "../../gen/domain";
import { VISION_LIMITS } from "../../gen/domain";
import type { FrameRead } from "../protocol";
import { cellMap, mapsFor } from "./cell-map";
import { type TextLine, textLines, textTop } from "./text-line";
import type { DetectFrame } from "./face-detect";

/** At most one keyframe sample per this long (D-630). */
export const KEY_STEP_MS = 1000;
/** A refined stretch is sampled this many times a second. */
export const FACE_FPS = 5;
/** Two neighbouring keyframe samples whose face moved more than this share of the width ask for refinement. */
export const REFINE_MOVE = 0.1;
/** A group of pictures longer than this asks for refinement, after every stretch that moved. */
export const LONG_GOP_MS = 4000;
/**
 * V6.6b (QT6, `every` only): a calm stretch whose two ends are one shot is looked at once every this long, not
 * `FACE_FPS` times a second: on the reference machine a 60 s clip read five times a second everywhere did not
 * end inside its budget (a look costs about 57 ms). A shot that comes and goes between two looks is still found
 * to the frame (step 4 reads the frames between two neighbours, which is why a look is never more than
 * `JUMP_FRAMES_MAX` frames after the one before). A calm stretch whose ends are two shots holds a cut for
 * certain and is read `FACE_FPS` times a second: finding its cut between two looks cost more than the looks saved.
 */
export const CALM_STEP_MS = 500;
/** `Stretch.rank` of a calm stretch whose two ends are one shot (V6.6b QT6, `every` only): read last, by looks. */
const RANK_LOOKS = 4;
/** A face the detector scores at least this is followed (`offcut-vision`'s `SURE_SCORE`). */
const SURE_SCORE = 0.6;
/** P280a: at most this many jumps of a stretch are read frame by frame (a group of pictures rarely holds two cuts). */
export const JUMPS_PER_STRETCH = 2;
/** P280a: two samples with more frames than this between them are not neighbours of a refined stretch, and are left alone. */
const JUMP_FRAMES_MAX = 16;
/** What a stretch is taken to cost before one has run (TE-37: about 1.45 s). */
const STRETCH_GUESS_MS = 1500;
/** The picture's pixels read for its statistics: every fourth, each way. */
const STAT_STEP = 4;
/**
 * A pixel whose luma moved less than this since the sample before is unchanged: the same value, or one
 * level off. P281 (TE-39): "within 8 levels" read a calm speaker (0.92) like a screen (0.97 to 0.99);
 * exactly unchanged, a screen recording reads 0.93 to 0.99 and a camera's picture 0.88 at most, and a
 * cut is a sample far below its neighbours.
 */
const STILL_LUMA = 2;
/** A pixel whose luma differs this much from its right or lower neighbour is on an edge. */
const EDGE_LUMA = 32;

/** One video sample of a file, in decode order. */
export type VideoSample = { index: number; ptsUs: number; durationUs: number; key: boolean };

/** A clip's file, opened in place. */
export type FrameSource = {
  /** Every video sample in decode order; empty when the file's samples cannot be listed. */
  samples: readonly VideoSample[];
  /** The decoder's description (`avcC`). */
  description: Uint8Array | undefined;
  /** The bytes of sample `index`; throws when the file cannot be read. */
  read(index: number): Uint8Array;
  close(): void;
};

/** A decoded frame, as far as the sampler uses one. */
export type FrameLike = { timestamp: number; displayWidth: number; displayHeight: number; close(): void };

/** The decoder, as far as the sampler uses WebCodecs' `VideoDecoder`. */
export type DecoderLike = {
  configure(config: { codec: string; codedWidth: number; codedHeight: number; description?: Uint8Array }): void;
  decode(chunk: { type: "key" | "delta"; timestamp: number; data: Uint8Array }): void;
  flush(): Promise<void>;
  close(): void;
};

/** A frame scaled to the detector's picture and read back. */
export type Picture = { rgba: Uint8ClampedArray; frame: DetectFrame };

export type FrameDeps = {
  /** Opens the file at an OPFS path with `getFile()`. */
  open(path: string): Promise<FrameSource>;
  /** A new decoder; `output` is called with each decoded frame, `failed` when the decoder stops. */
  decoder(output: (frame: FrameLike) => void, failed: () => void): DecoderLike;
  /** The frame scaled and read back. The sampler closes the frame. */
  picture(frame: FrameLike): Picture;
  /** The faces of a picture, in shares of the frame. */
  detect(picture: Picture): Promise<FaceBox[]>;
  /** `build_frame_path` of the core; `maps` (P288a) the samples' cell maps end to end, or empty. */
  buildPath(samples: readonly FaceSample[], joins: readonly number[], clip: ClipInfo, maps: Uint8Array): FrameKey[];
  /** `same_shot` of the core: whether two samples' luma histograms are one shot's (D-634). */
  sameShot(a: FaceSample["luma"], b: FaceSample["luma"]): boolean;
  /** `cut_between` of the core (P280a, P281): whether a shot starts at `at`, the sample after `before`; `after` is the sample after `at`. */
  cutBetween(before: FaceSample, at: FaceSample, after: FaceSample | undefined): boolean;
  now(): number;
  cancelled(): boolean;
};

export type FrameClipParams = {
  files: readonly FrameRead[];
  clipInfo: ClipInfo;
  joins: readonly number[];
  budgetMs: number;
  /**
   * V6.6b (QT6; the vision worker's `frameClipLook` only): every stretch between two keyframe samples is read,
   * the calm ones last, and a region's head and tail whatever their length. Without it a stretch whose two ends
   * show the same face in the same place, no longer than `LONG_GOP_MS`, is never read: on the product a 3.4 s
   * shot of a podcast's other camera fell between two keyframes of the first and was drawn with the first's crop.
   */
  every?: true;
};
export type FrameClipResult = { keys: FrameKey[]; outcome: "ok" | "partial" | "none"; ms: number; samples: number };
/** V6.7 part T (P361, F3): under the look (`every`), the clip's cut above its burnt-in subtitles (`text-line.ts`), when it has one. */
export type FrameClipText = { textTop?: number };

const NONE = (ms: number): FrameClipResult => ({ keys: [], outcome: "none", ms, samples: 0 });

/** What the grid of a picture's luma says: its histogram, its edges, and how much of it held still. */
export function pictureStats(
  picture: Picture,
  before: Uint8Array | undefined,
): { luma: FaceSample["luma"]; still: number; edges: number; grid: Uint8Array } {
  const { rgba, frame } = picture;
  const cols = Math.max(1, Math.floor((frame.width * frame.scale) / STAT_STEP));
  const rows = Math.max(1, Math.floor((frame.height * frame.scale) / STAT_STEP));
  const grid = new Uint8Array(cols * rows);
  const counts = new Array<number>(VISION_LIMITS.LUMA_BINS).fill(0);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const p = (r * STAT_STEP * frame.inW + c * STAT_STEP) * 4;
      const luma = Math.round(0.299 * (rgba[p] ?? 0) + 0.587 * (rgba[p + 1] ?? 0) + 0.114 * (rgba[p + 2] ?? 0));
      grid[r * cols + c] = luma;
      const bin = Math.min(VISION_LIMITS.LUMA_BINS - 1, luma >> 4);
      counts[bin] = (counts[bin] ?? 0) + 1;
    }
  }
  let unchanged = 0;
  let edges = 0;
  for (let i = 0; i < grid.length; i += 1) {
    const here = grid[i] ?? 0;
    if (before?.length === grid.length && Math.abs(here - (before[i] ?? 0)) < STILL_LUMA) {
      unchanged += 1;
    }
    const right = (i + 1) % cols === 0 ? here : (grid[i + 1] ?? here);
    const below = grid[i + cols] ?? here;
    if (Math.abs(here - right) >= EDGE_LUMA || Math.abs(here - below) >= EDGE_LUMA) {
      edges += 1;
    }
  }
  const luma: FaceSample["luma"] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  counts.forEach((count, bin) => {
    luma[bin] = Math.round((255 * count) / grid.length);
  });
  return { luma, still: before?.length === grid.length ? unchanged / grid.length : 0, edges: edges / grid.length, grid };
}

/** The share of `grid` unchanged since `before`; 0 when there is nothing to measure it against. */
export function stillSince(before: Uint8Array | undefined, grid: Uint8Array): number {
  if (before?.length !== grid.length || grid.length === 0) {
    return 0;
  }
  let unchanged = 0;
  for (let i = 0; i < grid.length; i += 1) {
    if (Math.abs((grid[i] ?? 0) - (before[i] ?? 0)) < STILL_LUMA) {
      unchanged += 1;
    }
  }
  return unchanged / grid.length;
}

/**
 * P281: each sample's `still` against the sample before it in time. The pass reads keyframes first and
 * stretches after, so the picture measured before a sample is often not the one shown before it.
 */
export function stillInOrder(taken: readonly { sample: FaceSample; grid: Uint8Array }[]): void {
  const ordered = [...taken].sort((a, b) => a.sample.at - b.sample.at);
  ordered.forEach((one, i) => {
    one.sample.still = stillSince(ordered[i - 1]?.grid, one.grid);
  });
}

/** The sync samples of `source` shown inside `read`'s region, at most one per `KEY_STEP_MS`, in order of time. */
export function chooseKeys(source: FrameSource, read: FrameRead): VideoSample[] {
  const from = (read.fromMs - read.startsAt) * 1000;
  const to = (read.toMs - read.startsAt) * 1000;
  const keys = source.samples.filter((s) => s.key && s.ptsUs >= from && s.ptsUs < to).sort((a, b) => a.ptsUs - b.ptsUs);
  const chosen: VideoSample[] = [];
  let last = Number.NEGATIVE_INFINITY;
  for (const key of keys) {
    if (key.ptsUs - last >= KEY_STEP_MS * 1000) {
      chosen.push(key);
      last = key.ptsUs;
    }
  }
  return chosen;
}

/** The clip's recording time of a sample of `read`'s file shown at `ptsUs`. */
const clipTime = (read: FrameRead, ptsUs: number): number => Math.round(read.at + ptsUs / 1000 + read.startsAt - read.fromMs);

/**
 * The centre of the one sure face, as a share of the width. With none, or with more than one,
 * there is no face to follow: two people are not a move from one to the other.
 */
function sureCentre(faces: readonly FaceBox[]): number | undefined {
  const sure = faces.filter((f) => f.score >= SURE_SCORE);
  const face = sure[0];
  return face === undefined || sure.length > 1 ? undefined : face.rect.x + face.rect.w / 2;
}

type Keyed = { read: FrameRead; source: FrameSource; key: VideoSample; data: Uint8Array; centre?: number | undefined; luma?: FaceSample["luma"] };
/**
 * A stretch of one read to decode forward and sample: the file's samples `[startIndex, untilIndex)` in
 * decode order (from a keyframe), of which the frames shown in `[firstUs, untilUs)` are taken, one per step.
 */
type Stretch = { read: FrameRead; source: FrameSource; startIndex: number; untilIndex: number; firstUs: number; untilUs: number; rank: number; moved: number };

/**
 * The stretches that ask for refinement: the most movement first, then a face lost or found, then a long
 * group of pictures. A read's region does not end, or begin, at a keyframe: the frames after its last
 * keyframe sample, and those before its first, are a long group of pictures too when they last longer
 * than `LONG_GOP_MS` (P279: with a keyframe every 5 s, the last seconds of a clip had no sample at all).
 */
function stretchesOf(keyed: readonly Keyed[], sameShot: FrameDeps["sameShot"], every = false): Stretch[] {
  const out: Stretch[] = [];
  const step = 1_000_000 / FACE_FPS;
  // V6.6b (QT6, `every`): a head or a tail longer than one step is read; without it, one longer than `LONG_GOP_MS`.
  const endMin = every ? step : LONG_GOP_MS * 1000;
  keyed.forEach((from, i) => {
    const { read, source } = from;
    const before = keyed[i - 1];
    const to = keyed[i + 1];
    const regionFrom = (read.fromMs - read.startsAt) * 1000;
    const regionTo = (read.toMs - read.startsAt) * 1000;
    if (before?.read !== read && from.key.ptsUs - regionFrom > endMin) {
      // The head: decoded from the keyframe before the region, sampled from the region's start.
      const start = source.samples.findLast((s) => s.key && s.ptsUs <= regionFrom);
      if (start !== undefined) {
        out.push({ read, source, startIndex: start.index, untilIndex: from.key.index, firstUs: regionFrom, untilUs: from.key.ptsUs, rank: 2, moved: 0 });
      }
    }
    if (to?.read !== read) {
      // The tail: the group of pictures of the last keyframe sample, up to the region's end.
      if (regionTo - from.key.ptsUs > endMin) {
        const next = source.samples.findIndex((s, at) => at > from.key.index && s.key);
        out.push({
          read,
          source,
          startIndex: from.key.index,
          untilIndex: next === -1 ? source.samples.length : next,
          firstUs: from.key.ptsUs + step,
          untilUs: regionTo,
          rank: 2,
          moved: 0,
        });
      }
      return;
    }
    // Across a cut the face does not move and is not lost: the shot changed.
    const oneShot = from.luma !== undefined && to.luma !== undefined && sameShot(from.luma, to.luma);
    const moved = oneShot && from.centre !== undefined && to.centre !== undefined ? Math.abs(from.centre - to.centre) : 0;
    const lost = oneShot && (from.centre === undefined) !== (to.centre === undefined);
    const long = to.key.ptsUs - from.key.ptsUs > LONG_GOP_MS * 1000;
    const calm = moved <= REFINE_MOVE && !lost && !long;
    const rank = moved > REFINE_MOVE ? 0 : lost ? 1 : long ? 2 : every && oneShot ? RANK_LOOKS : 3;
    // V6.6b (QT6, `every`): a calm stretch is read too, after every other; and the ones read by looks that follow
    // one another are read as one, up to `LONG_GOP_MS` (a decoder set up once a second costs more than its looks).
    const run = out.at(-1);
    if (rank === RANK_LOOKS && run?.rank === RANK_LOOKS && run.read === read && run.untilIndex === from.key.index && to.key.ptsUs - (run.firstUs - step) <= LONG_GOP_MS * 1000) {
      run.untilIndex = to.key.index;
      run.untilUs = to.key.ptsUs;
    } else if (!calm || every) {
      out.push({ read, source, startIndex: from.key.index, untilIndex: to.key.index, firstUs: from.key.ptsUs + step, untilUs: to.key.ptsUs, rank, moved });
    }
  });
  return out.sort((a, b) => a.rank - b.rank || b.moved - a.moved || a.read.at - b.read.at || a.firstUs - b.firstUs);
}

/**
 * The pass over one clip (plan §6 `frameClip`). `"cancelled"` when the job
 * was cancelled; otherwise the keys, the outcome, the time taken and the
 * number of samples.
 */
export async function frameClip(p: FrameClipParams, deps: FrameDeps): Promise<(FrameClipResult & FrameClipText) | "cancelled"> {
  const started = deps.now();
  const took = (): number => Math.round(deps.now() - started);
  const { clipInfo } = p;
  // H.264 without a rotation only (§8); anything else keeps today's framing.
  if (p.files.length === 0 || clipInfo.rotation !== "r0" || !clipInfo.video_codec_string.startsWith("avc1.")) {
    return NONE(took());
  }

  const sources: FrameSource[] = [];
  const closeAll = (): void => {
    for (const source of sources) {
      source.close();
    }
  };
  let failed = false;
  const pictures: { ptsUs: number; picture: Picture }[] = [];
  let want: (ptsUs: number) => boolean = () => true;
  const decoder = deps.decoder(
    (frame) => {
      // Scaled and closed here, at once: a held frame stops the decoder.
      try {
        if (want(frame.timestamp)) {
          pictures.push({ ptsUs: frame.timestamp, picture: deps.picture(frame) });
        }
      } catch {
        failed = true;
      } finally {
        frame.close();
      }
    },
    () => {
      failed = true;
    },
  );

  try {
    // 1. Every file opened with getFile(), and every chosen keyframe's bytes read, before any decode.
    const opened = new Map<string, FrameSource>();
    const keyed: Keyed[] = [];
    for (const read of p.files) {
      let source = opened.get(read.path);
      if (source === undefined) {
        try {
          source = await deps.open(read.path);
        } catch {
          continue;
        }
        opened.set(read.path, source);
        sources.push(source);
      }
      if (source.description === undefined) {
        continue;
      }
      for (const key of chooseKeys(source, read)) {
        try {
          keyed.push({ read, source, key, data: source.read(key.index) });
        } catch {
          break;
        }
      }
    }
    if (keyed.length === 0) {
      return NONE(took());
    }

    // 2. The keyframe pass: each keyframe decoded alone, scaled, read back, detected.
    const samples: FaceSample[] = [];
    /** Every sample with the read it came from and its time in that read's file (P280a's neighbours). */
    const taken: { read: FrameRead; ptsUs: number; sample: FaceSample; grid: Uint8Array; map: Uint8Array; cols: number }[] = [];
    let grid: Uint8Array | undefined;
    let configured: FrameSource | undefined;
    const configure = (source: FrameSource): void => {
      if (configured !== source && source.description !== undefined) {
        decoder.configure({
          codec: clipInfo.video_codec_string,
          codedWidth: clipInfo.display_width,
          codedHeight: clipInfo.display_height,
          description: source.description,
        });
        configured = source;
      }
    };
    // V6.7 part T (P361, F3): the lower band's lines of letters, under the look only.
    const lettered: TextLine[][] = [];
    const sample = async (read: FrameRead, ptsUs: number, picture: Picture): Promise<FaceSample> => {
      if (p.every === true) {
        lettered.push(textLines(picture));
      }
      const stats = pictureStats(picture, grid);
      grid = stats.grid;
      const faces = await deps.detect(picture);
      const face: FaceSample = { at: clipTime(read, ptsUs) as FaceSample["at"], faces, luma: stats.luma, still: stats.still, edges: stats.edges };
      samples.push(face);
      const cols = Math.max(1, Math.floor((picture.frame.width * picture.frame.scale) / STAT_STEP));
      const map = cellMap(picture.rgba, picture.frame.inW, STAT_STEP, stats.grid, cols, EDGE_LUMA);
      taken.push({ read, ptsUs, sample: face, grid: stats.grid, map, cols });
      return face;
    };
    for (const k of keyed) {
      if (deps.cancelled()) {
        return "cancelled";
      }
      configure(k.source);
      pictures.length = 0;
      want = () => true;
      decoder.decode({ type: "key", timestamp: k.key.ptsUs, data: k.data });
      await decoder.flush();
      if (failed) {
        return NONE(took());
      }
      const got = pictures[0];
      if (got !== undefined) {
        const face = await sample(k.read, got.ptsUs, got.picture);
        k.centre = sureCentre(face.faces);
        k.luma = face.luma;
      }
    }

    // 3. The refinement, inside the budget.
    let outcome: "ok" | "partial" = "ok";
    let lastStretchMs = STRETCH_GUESS_MS;
    const step = 1_000_000 / FACE_FPS;
    for (const stretch of stretchesOf(keyed, (a, b) => deps.sameShot(a, b), p.every === true)) {
      if (deps.cancelled()) {
        return "cancelled";
      }
      if (samples.length >= VISION_LIMITS.MAX_FACE_SAMPLES || deps.now() - started + lastStretchMs > p.budgetMs) {
        outcome = "partial";
        break;
      }
      const began = deps.now();
      const chunks: { type: "key" | "delta"; timestamp: number; data: Uint8Array }[] = [];
      try {
        for (const s of stretch.source.samples.slice(stretch.startIndex, stretch.untilIndex)) {
          chunks.push({ type: s.key ? "key" : "delta", timestamp: s.ptsUs, data: stretch.source.read(s.index) });
        }
      } catch {
        // A read that fails ends the refinement, never the pass.
        outcome = "partial";
        break;
      }
      configure(stretch.source);
      pictures.length = 0;
      // V6.6b (QT6, `every`): a calm stretch of one shot is looked at every `CALM_STEP_MS`, a look at most `JUMP_FRAMES_MAX`
      // frames after the one before; it may hold keyframes already sampled (`stretchesOf`), which are not sampled again.
      const calm = stretch.rank === RANK_LOOKS;
      const everyUs = calm ? Math.min(CALM_STEP_MS * 1000, JUMP_FRAMES_MAX * (stretch.source.samples[stretch.startIndex]?.durationUs ?? step)) : step;
      const had = new Set(calm ? taken.filter((t) => t.read === stretch.read).map((t) => t.ptsUs) : []);
      let next = stretch.firstUs - step + everyUs;
      want = (ptsUs) => {
        if (ptsUs >= next && ptsUs < stretch.untilUs) {
          next = ptsUs + everyUs;
          return !had.has(ptsUs);
        }
        return false;
      };
      for (const chunk of chunks) {
        decoder.decode(chunk);
      }
      await decoder.flush();
      if (failed) {
        outcome = "partial";
        break;
      }
      for (const got of [...pictures]) {
        // P280a: a pass that is no longer wanted ends between two detections, not after a whole stretch.
        if (deps.cancelled()) {
          return "cancelled";
        }
        await sample(stretch.read, got.ptsUs, got.picture);
      }
      lastStretchMs = deps.now() - began;

      // 4. P280a, P281: a shot that starts between two neighbours of this stretch: every frame between them.
      const near = taken
        .filter((t) => t.read === stretch.read && t.ptsUs >= stretch.firstUs - step && t.ptsUs <= stretch.untilUs)
        .sort((a, b) => a.ptsUs - b.ptsUs);
      // The rule reads each neighbour's stillness against the one before it in time.
      near.forEach((one, i) => {
        if (i > 0) {
          one.sample.still = stillSince(near[i - 1]?.grid, one.grid);
        }
      });
      let jumps = 0;
      for (let i = 0; i + 1 < near.length && jumps < JUMPS_PER_STRETCH; i += 1) {
        const a = near[i];
        const b = near[i + 1];
        if (a === undefined || b === undefined || !deps.cutBetween(a.sample, b.sample, near[i + 2]?.sample)) {
          continue;
        }
        const between = chunks.filter((chunk) => chunk.timestamp > a.ptsUs && chunk.timestamp < b.ptsUs).length;
        if (between === 0 || between > JUMP_FRAMES_MAX) {
          continue;
        }
        if (deps.cancelled()) {
          return "cancelled";
        }
        if (deps.now() - started + lastStretchMs > p.budgetMs) {
          // No room to read them: the cut stays between the two samples, and the path is not whole.
          outcome = "partial";
          break;
        }
        jumps += 1;
        // Decode order: everything up to the last frame shown before `b` (its references come before it).
        const last = chunks.reduce((at, chunk, index) => (chunk.timestamp < b.ptsUs ? index : at), -1);
        pictures.length = 0;
        want = (ptsUs) => ptsUs > a.ptsUs && ptsUs < b.ptsUs;
        for (const chunk of chunks.slice(0, last + 1)) {
          decoder.decode(chunk);
        }
        await decoder.flush();
        if (failed) {
          break;
        }
        for (const got of [...pictures]) {
          await sample(stretch.read, got.ptsUs, got.picture);
        }
      }
      if (failed) {
        outcome = "partial";
        break;
      }
    }

    if (deps.cancelled()) {
      return "cancelled";
    }
    samples.sort((a, b) => a.at - b.at);
    stillInOrder(taken);
    const keys = deps.buildPath(samples, p.joins, clipInfo, mapsFor(samples, taken, STILL_LUMA));
    const done = keys.length === 0 ? { ...NONE(took()), samples: samples.length } : { keys, outcome, ms: took(), samples: samples.length };
    const top = p.every === true ? textTop(lettered) : undefined;
    return top === undefined ? done : { ...done, textTop: top };
  } catch {
    // The decoder, the detector or the core failed: no path, and the clip is as before.
    return NONE(took());
  } finally {
    try {
      decoder.close();
    } catch {
      // A decoder that failed is closed already.
      failed = true;
    }
    closeAll();
  }
}
