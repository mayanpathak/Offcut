// V6.3 (§12.3, D-514, INV-27): where the frame of a recording time is read
// from. The render session answers it: `to_source` through the clip's
// `Assembly` (the one door from recording time to source time), then
// `file_at` through its `SourceMedia`, in Rust. This file asks, and turns the
// scene's joins into what `video-source.ts` needs to start the decoder of
// the next run before a join. It computes no time itself.

import type { OutMs, TimeMs } from "../../gen/domain";
import type { SourcePos } from "../../wasm/load-render";
import { recorded } from "./preview-loop";

/** The file a frame is read from, and its time inside that file. */
export type FilePosition = { path: string; at: TimeMs };

/** What a position is asked of: the render session. */
export type PositionSession = {
  /** `null` before the session knows its media (`use_whole` or `use_short`). */
  source_position(tMs: TimeMs): FilePosition | null;
};

/** The position of recording time `t`. A session that does not know its media yet is the app's own fault. */
export function sourcePosition(session: PositionSession, t: TimeMs): FilePosition {
  const position = session.source_position(t);
  if (position === null) {
    throw new Error("the session's media is not set: openSession sets it");
  }
  return position;
}

/**
 * A join of the program (a cut or a stitch, D-514), as the recording sees
 * it: the run before it shows the recording up to `at`, the run after it
 * from `next`. A cut removes recording time (`next > at`); a stitch of a
 * short's parts does not (`next === at`), but the file or its time jumps.
 */
export type Join = { at: TimeMs; next: TimeMs };

/** What the joins are read from: the session's scene. */
export type JoinSession = {
  /** The program times where the scene's map joins two kept stretches (a cut). */
  joins(): Uint32Array | readonly number[];
  /** A short's joins on program time (a stitch). */
  join_points(): Uint32Array | readonly number[];
  source_at(tOut: OutMs): SourcePos | null;
};

/**
 * The scene's joins, cuts and stitches together, ascending, as the
 * recording sees them. A program time on both lists is one join. Empty
 * before a scene is set, and for a clip with neither.
 */
export function joinsOf(session: JoinSession): Join[] {
  const program = [...new Set([...session.joins(), ...session.join_points()])].sort((a, b) => a - b);
  const out: Join[] = [];
  for (const j of program) {
    // The program's last millisecond before the join shows the recording up
    // to `at`; the join's own instant shows `next`.
    const before = j > 0 ? session.source_at((j - 1) as OutMs) : null;
    const after = session.source_at(j as OutMs);
    if (before === null || after === null) {
      continue;
    }
    // V6.6b (P315, D-686): the start of an end card's hold is no join: the
    // recording does not go on, the last frame shown is shown again.
    if ("held" in after) {
      continue;
    }
    out.push({ at: (recorded(before) + 1) as TimeMs, next: recorded(after) });
  }
  return out;
}
