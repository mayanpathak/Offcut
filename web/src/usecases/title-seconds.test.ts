// V6.11 (P597; D-1199, D-1210): the title's seconds and its eight moments, on three clocks that must never be mixed.

import { describe, expect, it } from "vitest";

import type { Segment, TimeMap } from "../gen/domain";
import type { ShortMedia } from "../workers/protocol";
import { TITLE_MS, titleSeconds } from "./title-seconds";

/** Parts of a long video: each `[start, end]` in its milliseconds; each file begins `lead` before its part and holds a second behind it. */
const media = (lead: number, ...parts: [number, number][]): ShortMedia =>
  ({
    assembly: { source_duration: 3_600_000, parts: parts.map(([start, end]) => ({ src: { start, end }, role: "whole" })) },
    partFiles: parts.map(([start, end], n) => ({ covers: { start: start - lead, end: end + 1_000 }, starts_at: start - lead, path: `p${String(n)}` })),
  }) as unknown as ShortMedia;
const map = (...segments: [number, number][]): TimeMap => ({ segments: segments.map(([start, end]) => ({ kind: "source", src: { start, end } }) as unknown as Segment) });
const ask = (timeMap: TimeMap, m: ShortMedia, o: { shownMs?: number; marginMs?: number } = {}) => titleSeconds({ timeMap, media: m, shownMs: 2_000, marginMs: 500, ...o });

describe("the title's seconds", () => {
  it("are the first two of an uncut short, half a second more behind, in its file's own time", () => {
    const got = ask(map([0, 30_000]), media(1_200, [600_000, 630_000]));
    expect(got?.spans).toEqual([{ part: 0, fromUs: 1_200_000, toUs: 3_700_000 }]);
    expect(got?.moments).toHaveLength(8);
    expect(got?.moments[0]).toEqual({ part: 0, atMs: 125, timeUs: 1_325_000 });
    expect(got?.moments[7]).toEqual({ part: 0, atMs: 1_875, timeUs: 3_075_000 });
  });

  it("follow the cuts: what was trimmed before and inside the title is not among the moments", () => {
    // The first 5 s are gone, and 10 s after the first of the title's two.
    const got = ask(map([5_000, 6_000], [16_000, 40_000]), media(0, [0, 60_000]));
    expect(got?.spans).toEqual([
      { part: 0, fromUs: 4_500_000, toUs: 6_500_000 },
      { part: 0, fromUs: 15_500_000, toUs: 17_500_000 },
    ]);
    expect(got?.moments.map(({ atMs }) => atMs)).toEqual([5_125, 5_375, 5_625, 5_875, 16_125, 16_375, 16_625, 16_875]);
    expect(got?.moments.every(({ atMs, timeUs }) => timeUs === atMs * 1000)).toBe(true);
  });

  it("are one span where two of them touch", () => {
    expect(ask(map([0, 1_000], [1_600, 9_000]), media(0, [0, 60_000]))?.spans).toEqual([{ part: 0, fromUs: 0, toUs: 3_100_000 }]);
  });

  it("lie in two files over a stitch, each moment in the file it is shown from and on the clip's clock", () => {
    // The first part is 1.2 s long; the second comes from earlier in the long video.
    const got = ask(map([0, 20_000]), media(700, [900_000, 901_200], [300_000, 318_800]));
    expect(got?.spans).toEqual([
      { part: 0, fromUs: 700_000, toUs: 1_900_000 },
      { part: 1, fromUs: 700_000, toUs: 2_000_000 },
    ]);
    expect(got?.moments.map(({ part }) => part)).toEqual([0, 0, 0, 0, 0, 1, 1, 1]);
    expect(got?.moments[4]).toEqual({ part: 0, atMs: 1_125, timeUs: 1_825_000 });
    expect(got?.moments[5]).toEqual({ part: 1, atMs: 1_375, timeUs: 875_000 });
  });

  it("end with a short that is over before its title, and hold the picture of an end card", () => {
    const held = { segments: [...map([0, 1_000]).segments, { kind: "hold", at: 1_000, dur: 600 } as unknown as Segment] };
    const got = ask(held, media(0, [0, 1_000]), { shownMs: 1_600 });
    expect(got?.spans).toEqual([{ part: 0, fromUs: 0, toUs: 1_000_000 }]);
    expect(got?.moments.map(({ atMs }) => atMs)).toEqual([100, 300, 500, 700, 900, 1_000, 1_000, 1_000]);
  });

  it("are none without a title, and where no file holds a part", () => {
    expect(ask(map([0, 9_000]), media(0, [0, 9_000]), { shownMs: 0 })).toBeNull();
    const broken = media(0, [0, 9_000]);
    expect(ask(map([0, 9_000]), { ...broken, partFiles: [] })).toBeNull();
  });
});

it("the title is on screen as long as the scene says", async () => {
  // `web/` has no Node types, so `node:fs` is loaded by name (as `helper-hosts.test.ts` does).
  const name = "node:fs";
  const { readFileSync } = (await import(name)) as { readFileSync: (path: URL, encoding: string) => string };
  const scene = readFileSync(new URL("../../../crates/offcut-scene/src/events/hook_title.rs", import.meta.url), "utf8");
  expect(scene).toContain(`pub const HOOK_DUR_MS: u32 = ${String(TITLE_MS / 1000)}_000;`);
});
