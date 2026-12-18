// V6.7 part T (P361, F3): the render worker's read of a clip's cut above its burnt-in subtitles: one
// number, of one version, in the range a pass gives; anything else is no cut, and the clip is shown whole.

import { describe, expect, it } from "vitest";

import { parsedTop, TEXT_FILE_VERSION } from "./text-top";

describe("parsedTop", () => {
  it("reads the cut a pass wrote, as `persistence/text-store.ts` writes it", () => {
    expect(TEXT_FILE_VERSION).toBe(1);
    expect(parsedTop('{"v":1,"top":0.9476}')).toBe(0.9476);
  });

  it("no file, another version, not a number, or out of range is no cut", () => {
    expect(parsedTop(undefined)).toBeUndefined();
    expect(parsedTop("not json")).toBeUndefined();
    expect(parsedTop('{"v":2,"top":0.9476}')).toBeUndefined();
    expect(parsedTop('{"v":1,"top":"0.9"}')).toBeUndefined();
    for (const top of [0.5, 0.869, 1, 1.2]) {
      expect(parsedTop(JSON.stringify({ v: 1, top }))).toBeUndefined();
    }
  });
});
