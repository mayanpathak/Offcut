// V6.3 (§8 step 5, §13, P237): the cuts list's rows and words. The rows are
// every applied cut and every restored key the clip knows, in recording
// order; a cut neither applied nor restored has none. The total is the time
// the map removed. The tab and the clicks run in `cuts-list.spec.ts`.

import { describe, expect, it } from "vitest";

import { messages } from "../../copy/messages";
import type { CutKey, TimeMap } from "../../gen/domain";
import { knownCuts, programAt } from "../../state/clip-store";
import { cutRows, removedMs } from "./CutsList";

/** A cut as the clip store holds it. */
type AppliedCut = Parameters<typeof cutRows>[0][number];

const cut = (key: string, kind: AppliedCut["kind"], start: number, end: number) =>
  ({ key, kind, removed: { start, end } }) as AppliedCut;
const LEAD = cut("lead", "lead", 0, 1_000);
const GAP = cut("gap:4", "gap", 5_300, 9_700);
const LATE = cut("gap:9", "gap", 12_000, 12_700);
const FILLER = cut("words:20", "words", 14_000, 14_300);
const keys = (...k: CutKey[]) => k;
const map = (spans: [number, number][]) =>
  ({ segments: spans.map(([start, end]) => ({ kind: "source", src: { start, end } })) }) as unknown as TimeMap;

describe("the rows", () => {
  it("every applied cut, in recording order, each cut", () => {
    const rows = cutRows([GAP, LEAD], [LEAD, GAP, LATE], []);
    expect(rows.map((r) => [r.key, r.cut])).toEqual([
      ["lead", true],
      ["gap:4", true],
    ]);
  });

  it("a restored cut keeps its row, kept, where it was; a filler with the switch off has none", () => {
    const rows = cutRows([LEAD, LATE], [LEAD, GAP, LATE, FILLER], keys("gap:4"));
    expect(rows.map((r) => [r.key, r.cut])).toEqual([
      ["lead", true],
      ["gap:4", false],
      ["gap:9", true],
    ]);
  });

  it("a restored key the clip never knew, or one applied again, has no second row", () => {
    expect(cutRows([LEAD], [LEAD], keys("gap:77", "lead")).map((r) => r.key)).toEqual(["lead"]);
  });

  it("knownCuts keeps a cut once, the latest span winning", () => {
    const moved = cut("gap:4", "gap", 5_333, 9_700);
    expect(knownCuts([LEAD, GAP], [moved]).map((c) => [c.key, c.removed.start])).toEqual([
      ["lead", 0],
      ["gap:4", 5_333],
    ]);
  });
});

describe("times", () => {
  it("the total is what the map removed; a row's time is its join in the program", () => {
    const cutMap = map([
      [1_000, 5_300],
      [9_700, 20_000],
    ]);
    expect(removedMs(20_000, cutMap)).toBe(5_400);
    expect(removedMs(20_000, map([[0, 20_000]]))).toBe(0);
    // The pause's join plays at 4.3 s; a time the map removed plays at the join after it.
    expect(programAt(cutMap, GAP.removed.start)).toBe(4_300);
    expect(programAt(cutMap, 7_000)).toBe(4_300);
    expect(programAt(cutMap, 10_000)).toBe(4_600);
  });
});

describe("the words (drafts for CP 3)", () => {
  const copy = messages.cuts;
  it("the total says the seconds and the count, one cut or many", () => {
    expect(copy.total(6_400, 14)).toBe("−6.4 s · 14 cuts");
    expect(copy.total(1_000, 1)).toBe("−1.0 s · 1 cut");
    expect(copy.removed(700)).toBe("−0.7 s");
  });

  it("every kind has its name", () => {
    expect(Object.keys(copy.kind).sort()).toEqual(["gap", "lead", "trail", "words"]);
    expect(copy.kind.gap).toBe("Pause shortened");
  });
});

// V6.4 (D-587, P264): a short's removed part is an applied cut of kind
// "part"; the parts list shows it, so the cuts list has no row for it, nor
// for a kept cut inside it, and its count leaves it out.
describe("a short's removed parts (D-587)", () => {
  const PART = cut("part:1", "part", 5_000, 11_000);

  it("no row for a removed part, nor for a kept cut inside it", () => {
    const rows = cutRows([LEAD, PART, LATE], [LEAD, GAP, PART, LATE], keys("gap:4", "lead"));
    expect(rows.map((r) => [r.key, r.cut])).toEqual([
      ["lead", true],
      ["gap:9", true],
    ]);
    // Without the part, the kept pause has its row again.
    const back = cutRows([LEAD, LATE], [LEAD, GAP, PART, LATE], keys("gap:4"));
    expect(back.map((r) => [r.key, r.cut])).toEqual([
      ["lead", true],
      ["gap:4", false],
      ["gap:9", true],
    ]);
  });
});
