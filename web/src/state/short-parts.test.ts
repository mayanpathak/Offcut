// V6.4 (D-587, P264): a short's parts as the parts list reads them: each
// part's span of the recording, the rows (role, first words with the word
// edits, length, removed), the removed parts as `buildTimeMap` takes them.

import { describe, expect, it } from "vitest";

import type { Assembly, EditState, Transcript } from "../gen/domain";
import { useClipStore } from "./clip-store";
import { PART_WORDS, insideRemoved, partRows, partSpans, removedOf, removedPartsOf } from "./short-parts";

const ASSEMBLY = {
  source_duration: 600_000,
  parts: [
    { src: { start: 10_000, end: 14_400 }, role: "hook" },
    { src: { start: 100_000, end: 107_000 }, role: "body" },
    { src: { start: 300_000, end: 300_700 }, role: "cta" },
  ],
} as unknown as Assembly;

/** Words every 400 ms from 100 ms: part 0 holds 11, part 1 holds 18, part 2 one. */
function transcript(): Transcript {
  const words = Array.from({ length: 30 }, (_, i) => ({ text: `w${String(i)}`, start_ms: 100 + i * 400, end_ms: 400 + i * 400, confidence: 1 }));
  return { words, sentences: [], numbers: [], model_version: "t" } as unknown as Transcript;
}

const edit = (o: Partial<EditState> = {}): EditState => ({ ...useClipStore.getInitialState().edit, ...o });

describe("a short's parts (D-587)", () => {
  it("each part's span is the parts end to end, as Assembly::joins places them", () => {
    expect(partSpans(ASSEMBLY)).toEqual([
      { start: 0, end: 4_400 },
      { start: 4_400, end: 11_400 },
      { start: 11_400, end: 12_100 },
    ]);
  });

  it("a row: role, the first words with the word edits (a hidden word left out), length, removed", () => {
    const rows = partRows(ASSEMBLY, transcript(), edit({ word_edits: { 1: "Edited", 2: "" } as EditState["word_edits"], part_removals: [1] }));
    expect(rows.map((r) => [r.index, r.role, r.seconds, r.removed])).toEqual([
      [0, "hook", 4, false],
      [1, "body", 7, true],
      [2, "cta", 1, false],
    ]);
    expect(rows[0]?.words).toBe("w0 Edited w3 w4 w5 w6…");
    expect(rows[0]?.words.split(" ")).toHaveLength(PART_WORDS);
    expect(rows[2]?.words).toBe("w29");
  });

  it("the removed parts are those the assembly has, ascending, each once", () => {
    expect(removedOf(edit({ part_removals: [2, 9, 0, 2] }), ASSEMBLY)).toEqual([0, 2]);
    expect(removedPartsOf(edit({ part_removals: [2, 0] }), ASSEMBLY)).toEqual({ removedParts: { assembly: ASSEMBLY, parts: [0, 2] } });
    expect(removedPartsOf(edit(), ASSEMBLY)).toEqual({});
    expect(removedPartsOf(edit({ part_removals: [5] }), ASSEMBLY)).toEqual({});
    // A dropped clip has no assembly: nothing.
    expect(removedPartsOf(edit({ part_removals: [0] }), undefined)).toEqual({});
  });

  it("a span inside a removed part is inside; one crossing its edge is not", () => {
    const parts = [{ start: 4_400, end: 11_400 }];
    expect(insideRemoved({ start: 5_000, end: 6_000 }, parts)).toBe(true);
    expect(insideRemoved({ start: 4_000, end: 4_800 }, parts)).toBe(false);
    expect(insideRemoved({ start: 1_000, end: 2_000 }, [])).toBe(false);
  });
});
