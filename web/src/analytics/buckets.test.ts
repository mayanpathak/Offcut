// V6.4 (P266, D-592; the founder's B7 Q6): the Director's events carry rough
// values only, each a member of its generated enum, at the edges B7 agreed.

import { describe, expect, it } from "vitest";

import type { ShortSpec } from "../gen/domain";
import { longDurationBucket, msBucket, partsBucket, resolutionBucket, shortActionProps } from "./buckets";

describe("the buckets (B7 Q6)", () => {
  it("ms: under 5 s, 15 s, 30 s, 60 s, 120 s, then longer; each edge in the next bucket", () => {
    const cases: [number, string][] = [
      [0, "lt5s"],
      [4_999, "lt5s"],
      [5_000, "lt15s"],
      [14_999, "lt15s"],
      [15_000, "lt30s"],
      [30_000, "lt60s"],
      [60_000, "lt120s"],
      [119_999, "lt120s"],
      [120_000, "gte120s"],
      [3_600_000, "gte120s"],
    ];
    expect(cases.map(([ms]) => msBucket(ms))).toEqual(cases.map(([, bucket]) => bucket));
  });

  it("parts: one, two, three, then four and more (up to 8)", () => {
    expect([0, 1, 2, 3, 4, 8].map(partsBucket)).toEqual(["one", "one", "two", "three", "four_plus", "four_plus"]);
  });

  it("a long video's length: under 5, 15 and 30 minutes, then at most 45", () => {
    const min = 60_000;
    expect([91_000, 5 * min - 1, 5 * min, 15 * min, 30 * min - 1, 30 * min, 45 * min].map(longDurationBucket)).toEqual([
      "lt5m",
      "lt5m",
      "lt15m",
      "lt30m",
      "lt30m",
      "lte45m",
      "lte45m",
    ]);
  });

  it("size by the short side, either orientation", () => {
    expect([
      resolutionBucket(640, 360),
      resolutionBucket(1280, 720),
      resolutionBucket(1080, 1920),
      resolutionBucket(2560, 1440),
      resolutionBucket(3840, 2160),
      resolutionBucket(2160, 3840),
    ]).toEqual(["lt720", "p720", "p1080", "p1440", "p2160", "p2160"]);
  });
});

describe("short_action's props (TS §45.9)", () => {
  const SPEC = { style: "story", ranges: [{}, {}, {}], title: "Never sent", why: "Never sent either" } as unknown as ShortSpec;

  it("the action, the short's style and its parts: no title, no reason, no text", () => {
    const props = shortActionProps("part_deleted", SPEC);
    expect(props).toEqual({ action: "part_deleted", style: "story", parts_bucket: "three" });
    expect(JSON.stringify(props)).not.toContain("Never sent");
  });

  it("a row read back without its ranges still counts, as one part: analytics never throws (TS §11.3)", () => {
    expect(shortActionProps("kept", { style: "hook" } as unknown as ShortSpec)).toEqual({ action: "kept", style: "hook", parts_bucket: "one" });
  });
});
