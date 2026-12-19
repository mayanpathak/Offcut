import { describe, expect, it } from "vitest";

import type { CaptionTrack } from "../net/helper-types";
import { guardVerdict, judgeCaptions } from "./judge-captions";

const MINUTES = 10;
const LENGTH_MS = MINUTES * 60_000;

/** `perMinute` words a minute from the start to `untilMs`, with a full stop every tenth. */
function track(change: Partial<CaptionTrack> = {}, perMinute = 120, untilMs = LENGTH_MS): CaptionTrack {
  const step = 60_000 / perMinute;
  const words = Array.from({ length: Math.floor(untilMs / step) }, (_, n) => ({ text: n % 10 === 9 ? "end." : "word", start_ms: n * step, end_ms: (n + 1) * step }));
  return {
    language: "en",
    kind: "auto",
    word_timed: true,
    words_count: words.length,
    sentence_ends_per_100_words: 10,
    covers_ms: [0, untilMs],
    longest_gap_ms: step,
    words,
    lines: [],
    ...change,
  };
}

describe("the judge (D-804)", () => {
  it("passes a track timed by word, with punctuation, over the whole file", () => {
    expect(judgeCaptions(track(), "en", LENGTH_MS)).toBeUndefined();
    expect(judgeCaptions(track({ language: "en-US" }), "en-GB", LENGTH_MS)).toBeUndefined();
    // YouTube does not always say what is spoken; the helper serves the original language's track only.
    expect(judgeCaptions(track(), null, LENGTH_MS)).toBeUndefined();
  });

  it("names the first rule that fails", () => {
    expect(judgeCaptions(undefined, "en", LENGTH_MS)).toBe("none");
    expect(judgeCaptions(track({ language: "hi" }), "en", LENGTH_MS)).toBe("not_english");
    expect(judgeCaptions(track(), "hi", LENGTH_MS)).toBe("not_english");
    expect(judgeCaptions(track({ word_timed: false, words: [], lines: track().words }), "en", LENGTH_MS)).toBe("line_timed");
    expect(judgeCaptions(track({}, 1), "en", LENGTH_MS)).toBe("sparse");
    expect(judgeCaptions(track({ words: [] }), "en", LENGTH_MS)).toBe("sparse");
    expect(judgeCaptions(track({}, 120, LENGTH_MS / 2), "en", LENGTH_MS)).toBe("short_cover");
    expect(judgeCaptions(track({ sentence_ends_per_100_words: 0 }), "en", LENGTH_MS)).toBe("no_punctuation");
    // Both the language and the punctuation are wrong: the language comes first.
    expect(judgeCaptions(track({ language: "hi", sentence_ends_per_100_words: 0 }), "en", LENGTH_MS)).toBe("not_english");
  });

  it("judges the part of the track that the file holds", () => {
    const long = track({}, 120, LENGTH_MS);
    expect(judgeCaptions(long, "en", LENGTH_MS / 2)).toBeUndefined();
    const lateOnly = track({ words: long.words.filter((word) => word.start_ms > LENGTH_MS / 2) });
    expect(judgeCaptions(lateOnly, "en", LENGTH_MS / 2)).toBe("sparse");
  });
});

describe("the silence guard's share (D-805)", () => {
  it("allows 60 words in a thousand", () => {
    expect(guardVerdict(1_000, 1_000)).toBe("used");
    expect(guardVerdict(1_000, 940)).toBe("used");
    expect(guardVerdict(1_000, 939)).toBe("guard_dropped");
    expect(guardVerdict(0, 0)).toBe("guard_dropped");
  });
});
