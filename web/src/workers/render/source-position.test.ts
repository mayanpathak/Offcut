// V6.3 (§12.3, P230): `source-position.ts` asks the session where a time is
// read from and turns the scene's joins into recording times. The session is
// faked here; its own answer (`to_source`, then `file_at`) is tested in Rust
// (`cuts_api.rs`) and on the real module (`render.worker.test.ts`).

import { describe, expect, it } from "vitest";

import type { OutMs, TimeMs } from "../../gen/domain";
import type { SourcePos } from "../../wasm/load-render";
import { type FilePosition, joinsOf, sourcePosition } from "./source-position";

const at = (ms: number) => ms as TimeMs;

describe("sourcePosition", () => {
  it("is the session's answer", () => {
    const position: FilePosition = { path: "clips/s1/parts/1.mp4", at: at(1_000) };
    expect(sourcePosition({ source_position: () => position }, at(0))).toEqual(position);
  });

  it("refuses a session that does not know its media", () => {
    expect(() => sourcePosition({ source_position: () => null }, at(0))).toThrow(/media is not set/);
  });
});

/** A program of `segments` (recording spans, in play order) with stitches at `stitches` (program time). */
function scene(segments: [number, number][], stitches: number[] = []) {
  const starts: number[] = [];
  let total = 0;
  for (const [from, to] of segments) {
    starts.push(total);
    total += to - from;
  }
  const sourceAt = (tOut: OutMs): SourcePos | null => {
    for (const [i, [from, to]] of segments.entries()) {
      const start = starts[i] ?? 0;
      if (tOut >= start && tOut < start + (to - from)) {
        return { at: at(from + tOut - start) };
      }
    }
    return null;
  };
  return {
    joins: () => new Uint32Array(starts.slice(1)),
    join_points: () => stitches,
    source_at: sourceAt,
  };
}

describe("joinsOf", () => {
  it("is empty without a cut or a stitch", () => {
    expect(joinsOf(scene([[0, 60_000]]))).toEqual([]);
  });

  it("gives each cut the recording time its run ends at and the one the next run starts at", () => {
    // Kept: 0-3 s and 8-9.5 s and 12-20 s of the recording.
    const joins = joinsOf(
      scene([
        [0, 3_000],
        [8_000, 9_500],
        [12_000, 20_000],
      ]),
    );
    expect(joins).toEqual([
      { at: 3_000, next: 8_000 },
      { at: 9_500, next: 12_000 },
    ]);
  });

  it("gives a stitch, where the recording runs on, the same time twice; a time on both lists is one join", () => {
    const joins = joinsOf({ ...scene([[0, 6_000]], [2_000, 4_000]), joins: () => [4_000] });
    expect(joins).toEqual([
      { at: 2_000, next: 2_000 },
      { at: 4_000, next: 4_000 },
    ]);
  });

  it("V6.6b (P315, D-686): a held end is no join; the cuts before it are kept", () => {
    // Kept 0-3 s and 8-10 s, then the end card holds the last millisecond for 2.5 s.
    const played = scene([
      [0, 3_000],
      [8_000, 10_000],
    ]);
    const held = {
      joins: () => new Uint32Array([3_000, 5_000]),
      join_points: () => [],
      source_at: (tOut: OutMs): SourcePos | null => (tOut >= 5_000 ? { held: at(9_999) } : played.source_at(tOut)),
    };
    expect(held.source_at(7_499 as OutMs)).toEqual({ held: 9_999 });
    expect(joinsOf(held)).toEqual([{ at: 3_000, next: 8_000 }]);
  });
});
