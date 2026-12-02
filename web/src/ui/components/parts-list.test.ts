// V6.4 (D-587, §12, §13; P264): a row of the parts list, as words: the role
// and length, the first words (or "Removed"), the button, and why the last
// part kept cannot be removed. The clicks run through edit-parts.test.ts.

import { describe, expect, it } from "vitest";

import { shortsCopy } from "../../copy/shorts";
import type { PartRow } from "../../state/short-parts";
import { partView } from "./PartsList";

const row = (o: Partial<PartRow> = {}): PartRow => ({
  index: 0,
  role: "hook",
  span: { start: 0, end: 7_000 },
  words: "Last year, I almost quit making…",
  seconds: 7,
  removed: false,
  ...o,
});

describe("a part's row (§12)", () => {
  it("a kept part: role and length, its first words, Remove part", () => {
    expect(partView(row(), 3)).toEqual({ label: "Hook · 7 s", detail: "Last year, I almost quit making…", action: "Remove part" });
  });

  it("a removed part: Removed, Restore part", () => {
    expect(partView(row({ role: "payoff", removed: true }), 2)).toEqual({ label: "Payoff · 7 s", detail: "Removed", action: "Restore part" });
  });

  it("the last part kept says why it cannot be removed", () => {
    expect(partView(row(), 1).disabledReason).toBe("A short keeps at least one part.");
    expect(partView(row({ removed: true }), 1)).not.toHaveProperty("disabledReason");
  });

  it("every role has its word, and the hint counts the parts that play", () => {
    expect(Object.keys(shortsCopy.parts.role).sort()).toEqual(["body", "cta", "hook", "payoff", "setup", "whole"]);
    expect(shortsCopy.parts.playing(2, 3)).toBe("2 of 3 playing");
  });
});
