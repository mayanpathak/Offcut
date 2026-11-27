// V6.3 (D-542, P236): "What we changed" gains the cuts' line from
// `copy/cuts.ts` when the map removed time; a summary with no cut shows the
// rows it showed before.

import { describe, expect, it } from "vitest";

import type { ChangeSummary } from "../../gen/domain";
import { summaryRows } from "./ChangeSummary";

describe("What we changed (D-542)", () => {
  const base = { voice_cleaned: true, captions_emphasized: 0, visual_moments: 0 } as unknown as ChangeSummary;

  it("adds the cuts' line only when the map removed time", () => {
    expect(summaryRows(base)).toEqual(["Voice cleaned"]);
    expect(summaryRows({ ...base, pauses_shortened: 0, time_removed: 0 } as ChangeSummary)).toEqual(["Voice cleaned"]);
    expect(summaryRows({ ...base, pauses_shortened: 3, time_removed: 6_400 } as ChangeSummary)).toEqual([
      "Voice cleaned",
      "Shortened 3 pauses, 6.4 s removed",
    ]);
  });

  it("says one pause, and only the time when no pause was shortened", () => {
    expect(summaryRows({ ...base, pauses_shortened: 1, time_removed: 1_000 } as ChangeSummary)[1]).toBe(
      "Shortened 1 pause, 1.0 s removed",
    );
    expect(summaryRows({ ...base, pauses_shortened: 0, time_removed: 1_200 } as ChangeSummary)[1]).toBe("1.2 s removed");
  });
});

// V6.4 (D-587, §12, P264): with a short's parts removed, the cuts' row counts
// them; without, it is V6.3's row.
describe("What we changed counts removed parts (D-587)", () => {
  const base = { voice_cleaned: false, captions_emphasized: 0, visual_moments: 0 } as unknown as ChangeSummary;

  it("names the parts, then the pauses, then all the time removed", () => {
    const cut = { ...base, pauses_shortened: 2, time_removed: 18_300 } as ChangeSummary;
    expect(summaryRows(cut, 1)).toEqual(["Removed 1 part, shortened 2 pauses: 18.3 s in all"]);
    expect(summaryRows({ ...cut, pauses_shortened: 0 }, 2)).toEqual(["Removed 2 parts: 18.3 s in all"]);
    expect(summaryRows(cut, 0)).toEqual(["Shortened 2 pauses, 18.3 s removed"]);
    expect(summaryRows(cut)).toEqual(["Shortened 2 pauses, 18.3 s removed"]);
  });
});
