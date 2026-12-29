// V6.11 (v6.11implementation §6.1, §6.4; P569): the messages of the worker that
// makes a short with another room, and the two functions that run it. Its own
// small protocol and its own worker, as `asset-protocol.ts`': it holds a
// graphics device of its own, and whatever hangs or crashes there ends only the
// worker that was made for the one job. No picture, cutout or video is in any
// request: the worker asks our own address for the tool's file and nothing else.

import type { FrameKey, Rotation } from "../../gen/domain";
import bakeWorkerUrl from "./bake.worker.ts?worker&url";

export type Cutter = "best" | "fast";
/**
 * Where the person stands. s: px of the short per pixel of the recording. cx: the recording's column under the
 * short's middle. foot: the recording's row that rests on the short's bottom edge. Rows and columns are of the
 * recording as it is shown (upright).
 */
export type Place = { s: number; cx: number; foot: number; head?: Head };
/** The person's head, in rows of the recording: the top of the hair, the eyes, the mouth, and the face's height. */
export type Head = { top: number; eyes: number; mouth: number; face: number };
/** The old wall's light and colour: the middle value of the room, linear red, green, blue. */
export type Light = readonly [number, number, number];
/** `width`, `height`: as shown. */
export type BakePart = { path: string; codec: string; width: number; height: number; rotation: Rotation };
/** The tool's file, from `cutout.json`: the page reads it, since a worker may not import `config`. `fake`: test builds only. */
export type Tool = { url: string; bytes: number; sha256: string; fake?: true };

/** Microseconds in that part's own file. The page turns the short's times into them (covers and starts_at). */
export type PartSpan = { part: number; fromUs: number; toUs: number };

/**
 * A stored cut (§6.4). `width`, `height`: the recording as it is shown. `shift`: in pixels of the recording, one for
 * each frame of the matte; the drawing multiplies it by the place's `s` and by 0.8, and holds the result within 14 px.
 */
export type CutFiles = {
  cutter: Cutter;
  parts: { matte: string; fix: string; frames: number; width: number; height: number; shift: [number, number][] }[];
  bytes: number;
};
/**
 * The cutout's share in each cell (w × h, about 27 × 48, two hex digits a cell) at the 8 moments of D-1210, upright,
 * in the drawn file's shape. `atMs`: the moment on the clip's own clock.
 */
export type Grid = { w: number; h: number; at: { atMs: number; cells: string }[] };
export type TitleRecord = { on: boolean; path: string; spans: PartSpan[]; grid: Grid };
/**
 * Eight moments of the title's time on screen (D-1210). `atMs`: the same moment on the clip's own clock (what the cut map
 * takes, not the long video's time), a plain number that the worker copies into the grid.
 */
export type TitleAsk = { spans: PartSpan[]; moments: { part: number; timeUs: number; atMs: number }[] };
/** `none`: the title stays in front; never a failure of the bake. */
export type TitleMade = Omit<TitleRecord, "on"> | { none: "too_big" | "failed" };
/** `parts`: always the recordings; `paths`: the finished files, in their order. */
export type TitleFrom =
  | { room: "own"; parts: BakePart[]; cuts: number[][]; cutter: Cutter }
  | { room: "baked"; parts: BakePart[]; cut: CutFiles; place: Place; paths: string[] };

/** `area`: where its own light is measured (§7.3); shares of the picture. */
export type WallAsk = { picture: Blob; area: { x: number; y: number; w: number; h: number }[] };
/**
 * `textTop`: a share of the height; rows below it hold a recording's own captions. `keys`: the stored face path's keys
 * inside the short, each with its part and its time in that part's file; [] when none.
 */
export type LookAsk = {
  tool: Tool;
  parts: BakePart[];
  spans: PartSpan[];
  keys: { part: number; atUs: number; key: FrameKey }[];
  textTop?: number;
  cutter: Cutter;
  cut?: CutFiles;
  wall: WallAsk;
  place?: Place;
};
/** `cuts`: for each part, the camera's cuts, in microseconds of its file. The job "cut" is step 1 alone: test builds only. */
export type BakeAsk =
  | ({ job: "look" } & LookAsk)
  | { job: "apply"; tool: Tool; parts: BakePart[]; cuts: number[][]; cutter: Cutter; cut?: CutFiles; wall: WallAsk; place: Place; light?: Light; title?: TitleAsk; intoCut: string; into: string }
  | { job: "cut"; tool: Tool; parts: BakePart[]; cuts: number[][]; cutter: Cutter; intoCut: string }
  | { job: "emptyRoom"; tool: Tool; parts: BakePart[]; spans: PartSpan[]; cutter: Cutter; cut?: CutFiles }
  | { job: "title"; tool: Tool; from: TitleFrom; ask: TitleAsk; into: string };

export type Fact = "two_people" | "head_cut" | "nobody" | "far" | "desk" | "camera_moves" | "camera_changes" | "blurry";
/** `cutMs`: 0 with a stored cut. Both are a frame's. */
export type Look = { still: ImageBitmap; place: Place; light: Light; facts: Fact[]; cutMs: number; composeMs: number; frames: number };
/** The worker never sees `covers` or `starts_at`: the page makes `partFiles` and `clipInfo` (§6.5). */
export type BakeResult =
  | { job: "apply"; cut: CutFiles; paths: string[]; sizes: number[]; codec: string; bytes: number; light: Light; title?: TitleMade }
  | { job: "cut"; cut: CutFiles }
  | { job: "emptyRoom"; png: Blob }
  | { job: "title"; title: TitleMade };
export type BakeFailure = "no_gpu" | "weights" | "gpu_lost" | "too_slow" | "decode" | "encode" | "no_room" | "cancelled" | "failed";
export type BakeProgress = { stage: "download" | "cut" | "compose" | "title"; done: number; total: number };
export type BakeAnswer =
  | ({ type: "progress" } & BakeProgress)
  /** The cut of every part is whole; the drawing starts (D-1209). */
  | { type: "cut"; cut: CutFiles }
  | { type: "done"; result: BakeResult }
  /** The job "look": its first answer, then one for each `again`. */
  | { type: "look"; look: Look }
  | { type: "still"; still: ImageBitmap }
  | { type: "failed"; why: BakeFailure };
/**
 * Page to worker. The drawing starts after `cutKept`: the page has written the cut down, or could not (then the bake
 * goes on, and the cut is deleted at its end). `again` without a wall: the one it has.
 */
export type BakeSay = { type: "ask"; ask: BakeAsk } | { type: "cutKept"; kept: boolean } | { type: "again"; wall?: WallAsk; place: Place } | { type: "cancel" };

/** After a cancel the worker lets go of the graphics device and its files; it is ended anyway when that takes longer. */
export const CANCEL_WAIT_MS = 5_000;

export const makeBakeWorker = (): Worker => new Worker(bakeWorkerUrl, { type: "module" });

/** One job in a worker made for it and ended after it. Rejects never. */
export function runBake(
  ask: Exclude<BakeAsk, { job: "look" }>,
  o: { signal: AbortSignal; onProgress?: (progress: BakeProgress) => void; onCut?: (cut: CutFiles) => Promise<boolean>; make?: () => Worker },
): Promise<BakeResult | { failed: BakeFailure }> {
  const { signal, onProgress, onCut, make = makeBakeWorker } = o;
  if (signal.aborted) {
    return Promise.resolve({ failed: "cancelled" });
  }
  return new Promise((resolve) => {
    const worker = make();
    const send = (say: BakeSay): void => worker.postMessage(say);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ended = false;
    const end = (result: BakeResult | { failed: BakeFailure }): void => {
      ended = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      worker.terminate();
      resolve(signal.aborted ? { failed: "cancelled" } : result);
    };
    const cancel = (): void => {
      send({ type: "cancel" });
      timer = setTimeout(() => end({ failed: "cancelled" }), CANCEL_WAIT_MS);
    };
    const keep = async (cut: CutFiles): Promise<void> => {
      const kept = await (onCut?.(cut) ?? Promise.resolve(false)).catch(() => false);
      if (!ended) {
        send({ type: "cutKept", kept });
      }
    };
    worker.onmessage = ({ data }: MessageEvent<BakeAnswer>) => {
      if (data.type === "progress") {
        if (!signal.aborted) {
          onProgress?.({ stage: data.stage, done: data.done, total: data.total });
        }
      } else if (data.type === "cut") {
        void keep(data.cut);
      } else if (data.type === "done") {
        end(data.result);
      } else if (data.type === "failed") {
        end({ failed: data.why });
      }
    };
    worker.onerror = () => end({ failed: "failed" });
    signal.addEventListener("abort", cancel, { once: true });
    send({ type: "ask", ask });
  });
}

/** A look that stays open: its worker keeps the samples, so that another wall or place is one more drawing. */
export type OpenLook = {
  /** Rejects never. */
  first: Promise<Look | { failed: BakeFailure }>;
  /** One more still, in the order asked. Rejects when the look has failed or is closed. */
  again: (wall: WallAsk, place: Place) => Promise<ImageBitmap>;
  close: () => void;
};

/** `onProgress`: the tool's bytes while it loads, before the first look. */
export function openLook(ask: LookAsk, { signal, onProgress, make = makeBakeWorker }: { signal: AbortSignal; onProgress?: (progress: BakeProgress) => void; make?: () => Worker }): OpenLook {
  const worker = make();
  const waiting: { resolve: (still: ImageBitmap) => void; reject: (why: Error) => void }[] = [];
  let answer: (look: Look | { failed: BakeFailure }) => void = () => undefined;
  const first = new Promise<Look | { failed: BakeFailure }>((resolve) => {
    answer = resolve;
  });
  let over: BakeFailure | undefined;
  /** The wall that the worker has: it reads a picture again only when it is another one. */
  let { wall: sent } = ask;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const end = (why: BakeFailure): void => {
    clearTimeout(timer);
    signal.removeEventListener("abort", close);
    worker.terminate();
    over ??= why;
    answer({ failed: over });
    waiting.splice(0).forEach(({ reject }) => reject(new Error(over)));
  };
  // The worker lets go of its graphics device and answers; only then is it ended.
  const close = (): void => {
    if (over === undefined) {
      over = "cancelled";
      worker.postMessage({ type: "cancel" } satisfies BakeSay);
      timer = setTimeout(() => end("cancelled"), CANCEL_WAIT_MS);
    }
  };
  worker.onmessage = ({ data }: MessageEvent<BakeAnswer>) => {
    if (data.type === "progress") {
      if (over === undefined) {
        onProgress?.({ stage: data.stage, done: data.done, total: data.total });
      }
    } else if (data.type === "look") {
      answer(data.look);
    } else if (data.type === "still") {
      waiting.shift()?.resolve(data.still);
    } else if (data.type === "failed") {
      end(data.why);
    }
  };
  worker.onerror = () => end("failed");
  if (signal.aborted) {
    end("cancelled");
  } else {
    signal.addEventListener("abort", close, { once: true });
    worker.postMessage({ type: "ask", ask: { job: "look", ...ask } } satisfies BakeSay);
  }
  return {
    first,
    again: (wall, place) =>
      over === undefined
        ? new Promise((resolve, reject) => {
            waiting.push({ resolve, reject });
            worker.postMessage({ type: "again", place, ...(wall === sent ? {} : { wall }) } satisfies BakeSay);
            sent = wall;
          })
        : Promise.reject(new Error(over)),
    close,
  };
}
