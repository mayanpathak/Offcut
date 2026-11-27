// V6.4 (P266, D-591, D-595, F-12 A): the gate's line on the month's long
// video, in plan §13's words, one per state; none on Creator or unread.

import { describe, expect, it } from "vitest";

import { allowanceText } from "./AllowanceLine";

describe("allowanceText (§13's shorts.gate.*)", () => {
  it("each state in its words", () => {
    expect(allowanceText({ kind: "free", left: 1 })).toBe("Free: 1 long video a month (1 left)");
    expect(allowanceText({ kind: "free", left: 0 })).toBe("Free: 1 long video a month (0 left)");
    expect(allowanceText({ kind: "counted" })).toBe("This video is already counted this month.");
    expect(allowanceText({ kind: "none" })).toBe("You have used this month's long video.");
    expect(allowanceText({ kind: "switch_off" })).toBe("Your shorts will be picked without AI: the AI switch is off.");
  });

  it("Creator, not read yet, or unreadable: no line", () => {
    expect(allowanceText(null)).toBeNull();
  });
});
