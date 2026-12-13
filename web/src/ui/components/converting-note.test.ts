// V6.6b (QT30, known issue 4): the converting line's numbers, and its words.

import { describe, expect, it } from "vitest";

import { convertCopy } from "../../copy/look";
import { convertProgress, ESTIMATE_AFTER_MS } from "./ConvertingNote";

describe("convertProgress", () => {
  it("is the share of frames done, rounded down, with no time left before 5 s", () => {
    expect(convertProgress({ done: 41, total: 120, startedAt: 0, at: ESTIMATE_AFTER_MS - 1 })).toEqual({ percent: 34, left: undefined });
    expect(convertProgress({ done: 0, total: 0, startedAt: 0, at: 0 })).toEqual({ percent: 0, left: undefined });
  });

  it("estimates the time left from the rate so far, once 5 s have run", () => {
    // 30 of 120 frames in 10 s: 90 left at 3 a second is 30 s.
    expect(convertProgress({ done: 30, total: 120, startedAt: 1_000, at: 11_000 })).toEqual({ percent: 25, left: 30 });
    expect(convertProgress({ done: 0, total: 120, startedAt: 0, at: 60_000 }).left).toBeUndefined();
  });

  it("says it in the words written for it, the refusal in the founder's (N2-Q1)", () => {
    expect(convertCopy.converting(34)).toBe("Converting your video so Offcut can edit it… 34%");
    expect(convertCopy.left(30)).toBe("Less than a minute left.");
    expect(convertCopy.left(150)).toBe("About 3 min left.");
    const refusal = convertCopy.unconvertible("AV1");
    expect(`${refusal.body} ${refusal.action}`).toBe(
      'This video is AV1, common in YouTube downloads. Your browser can\'t convert it. Download it as H.264 (for example yt-dlp -S "vcodec:h264,acodec:aac" <link>) and drop it again.',
    );
  });
});
