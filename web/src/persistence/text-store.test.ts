// V6.7 part T (P361, F3): a clip's cut above its burnt-in subtitles, as the look's pass leaves it and as
// it is written: `{ v: 1, top }`, the shape `workers/render/text-top.ts` reads.

import { describe, expect, it } from "vitest";

import { TEXT_FILE_VERSION, textOf, topOf } from "./text-store";

describe("textOf", () => {
  it("writes one number, of the version the render worker reads", () => {
    expect(TEXT_FILE_VERSION).toBe(1);
    expect(textOf(0.9476)).toBe('{"v":1,"top":0.9476}');
  });
});

describe("topOf", () => {
  it("the look's pass answer carries the cut; the base pass's has none", () => {
    expect(topOf({ keys: [], outcome: "ok", found: [], textTop: 0.9476 })).toBe(0.9476);
    expect(topOf({ keys: [], outcome: "ok", found: [] })).toBeUndefined();
    expect(topOf({ textTop: "0.9" })).toBeUndefined();
  });
});
