// V6.11 (D-1171, D-1184, D-1213, §6.1; P571): one part's pictures through the
// cutter, one after the other. The decoder does not wait for the model and the
// model does not wait inside the decoder: pictures wait in `openPart`, at most
// three, and after every second one the graphics chip is waited for, so that it
// is never more than two behind. A cancel ends it within one picture, and work
// that stands still for 30 seconds ends as `failed`.

import type { OpenCutter, Size } from "./cutter";
import { Trouble } from "./cutter";
import type { PartFrame, PartReader } from "./read-part";

/** Six ticks of five seconds with nothing finished (D-1213): ticks, so that a computer that slept does not count. */
export const TICK_MS = 5_000;
export const TICKS_MAX = 6;
/** A cut is told in whole milliseconds: this much before it is at it. */
const CUT_NEAR_US = 1_500;

/** Ends work that was cancelled or that stands still. */
export type Watch = {
  /** `work`, or a `Trouble` as soon as the job is cancelled or has stood still too long. */
  within: <T>(work: Promise<T>) => Promise<T>;
  /** Something was finished. */
  moved: () => void;
  end: () => void;
};

export function watch(signal: AbortSignal): Watch {
  let ticks = 0;
  let stop: (why: Trouble) => void = () => undefined;
  const stopped = new Promise<never>((_, reject) => {
    stop = reject;
  });
  // It may end while nobody waits.
  stopped.catch(() => undefined);
  const cancel = (): void => stop(new Trouble("cancelled"));
  const timer = setInterval(() => {
    ticks += 1;
    if (ticks >= TICKS_MAX) {
      stop(new Trouble("failed", "stood still"));
    }
  }, TICK_MS);
  if (signal.aborted) {
    cancel();
  }
  signal.addEventListener("abort", cancel, { once: true });
  return {
    within: (work) => Promise.race([stopped, work]),
    moved: () => {
      ticks = 0;
    },
    end: () => {
      clearInterval(timer);
      signal.removeEventListener("abort", cancel);
    },
  };
}

/**
 * The cutter, whose file may still have to be loaded (P608). Every piece of it counts as something finished, so a slow
 * line is waited for as long as it brings anything; a line that brings nothing for 30 seconds ends as `weights`, whose
 * words name the connection.
 */
export async function loadCutter({ within, moved }: Pick<Watch, "within" | "moved">, load: LoadCutter): Promise<OpenCutter> {
  try {
    return await within(load(moved));
  } catch (thrown) {
    throw thrown instanceof Trouble && thrown.why === "failed" ? new Trouble("weights", thrown.message) : thrown;
  }
}
/** Makes the cutter; `onBytes` is called for every piece of its file that has come. */
export type LoadCutter = (onBytes: () => void) => Promise<OpenCutter>;

/** One picture and its cutout. Both are closed or drawn over after `onCut`: what is kept is copied there. */
export type CutFrame = PartFrame & { cutout: OffscreenCanvas; isNewScene: boolean };

/**
 * Every picture of `part` through `cutter`. `cuts`: the camera's cuts, in microseconds of the part's file. `hasJumped`
 * may find one that nobody told of; it is asked before the picture is cut. Answers how many pictures there were. Throws
 * a `Trouble`; the part and the cutter are the caller's to close.
 */
export async function cutFrames(
  part: PartReader,
  cutter: OpenCutter,
  o: {
    size: Size;
    cuts: readonly number[];
    signal: AbortSignal;
    hasJumped?: (picture: PartFrame) => boolean;
    onCut: (cut: CutFrame) => void | Promise<void>;
  },
): Promise<number> {
  const cuts = [...o.cuts].sort((a, b) => a - b);
  const { within, moved, end } = watch(o.signal);
  let done = 0;
  // A part does not follow the one before it.
  cutter.reset();
  try {
    for (;;) {
      const picture = await within(part.next());
      if (picture === undefined) {
        return done;
      }
      try {
        let isNewScene = done === 0;
        while (cuts[0] !== undefined && cuts[0] - CUT_NEAR_US <= picture.atUs) {
          cuts.shift();
          isNewScene = true;
        }
        if (o.hasJumped?.(picture) === true) {
          isNewScene = true;
        }
        if (isNewScene && done > 0) {
          cutter.reset();
        }
        const cutout = await within(cutter.cut(picture.frame, o.size));
        await within(Promise.resolve(o.onCut({ ...picture, cutout, isNewScene })));
      } finally {
        picture.frame.close();
      }
      done += 1;
      if (done % 2 === 0) {
        await within(cutter.settled());
      }
      moved();
    }
  } finally {
    end();
  }
}
