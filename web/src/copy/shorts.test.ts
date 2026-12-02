// V6.4: the list's words as plan §13 drafts them (CP 3 approves them).

import { describe, expect, it } from "vitest";

import { shortsCopy } from "./shorts";

describe("shorts copy", () => {
  it("says what Start replaces with the day the shorts' source was made, as '26 Nov' (D-581)", () => {
    // Noon UTC: the same day in every time zone the test may run in.
    expect(shortsCopy.replace(8, Date.UTC(2026, 10, 26, 12))).toBe("This replaces your 8 shorts from 26 Nov.");
    expect(shortsCopy.replace(2, Date.UTC(2027, 0, 3, 12))).toBe("This replaces your 2 shorts from 3 Jan.");
  });

  it("says why there is no list, in the plan's words", () => {
    expect(shortsCopy.empty).toBe("No short could be made from this video. Try a video with more speech.");
  });
});
