import { describe, expect, it } from "vitest";

import engine from "../../../crates/offcut-types/src/one_video.rs?raw";
import { LIMITS } from "../gen/domain";
import { ONE_VIDEO_MAX_MS, ONE_VIDEO_MAX_NARROW_MS } from "./one-video";

describe("one video's limits (D-1016)", () => {
  it("are never above the engine's, and above a short's", () => {
    const found = /pub const ONE_VIDEO_MAX: DurMs = DurMs::new\(([\d_]+)\);/.exec(engine)?.[1];
    const most = Number(found?.replaceAll("_", ""));
    expect(most).toBeGreaterThan(LIMITS.MAX_SHORT_DURATION);
    expect(ONE_VIDEO_MAX_MS).toBeLessThanOrEqual(most);
    expect(ONE_VIDEO_MAX_NARROW_MS).toBeLessThan(ONE_VIDEO_MAX_MS);
    expect(ONE_VIDEO_MAX_NARROW_MS).toBeGreaterThan(LIMITS.MAX_SHORT_DURATION);
  });
});
