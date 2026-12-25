// V6.9 (docs/v6.9/v6.9implementation.md D-908, §9; DC-61): the part of a
// millisecond the frame loops' rounding takes from an output frame's time.
//
// Output frame `n` is the program at `n × 1000 / 30` ms. The loops round that
// down to whole milliseconds (`t`), so 0, 1/3 or 2/3 of a millisecond is lost,
// a different part on each frame, and "the latest source frame at or before"
// then shows every third frame of a 30 fps recording twice and the next one
// never. `lateOf` gives the lost part back, in microseconds, and every place
// that asks the speaker's source for a frame hands it on as the second
// argument of `frameAt`, `frameAtBlocking` and `prefetch`: the two loops, a
// paused still, a thumbnail and a poster all ask alike. The B-roll feed passes
// nothing and keeps its own behaviour.

import { LIMITS, type OutMs } from "../../gen/domain";
import type { SourcePos } from "../../wasm/load-render";

const MICROS_PER_SEC = 1_000_000;
const MICROS_PER_MS = 1_000;

/**
 * What a held position (the end card) asks with on every frame of its hold:
 * the most a moving frame uses, so the held frame is never earlier than the
 * last moving one, and it is one frame for the whole hold.
 */
export const HELD_LATE_US = 666;

/**
 * The microseconds between program time `t` (whole milliseconds, as the loops
 * round it) and the exact time of the output frame it stands for: 0, 333 or
 * 666 for a moving position, `HELD_LATE_US` for a held one. A `t` that is no
 * output frame's time has lost nothing: 0.
 */
export function lateOf(pos: SourcePos, t: OutMs): number {
  if ("held" in pos) {
    return HELD_LATE_US;
  }
  const n = Math.ceil((t * LIMITS.OUTPUT_FPS) / MICROS_PER_MS);
  const late = Math.floor((n * MICROS_PER_SEC) / LIMITS.OUTPUT_FPS) - t * MICROS_PER_MS;
  return late >= 0 && late < MICROS_PER_MS ? late : 0;
}
