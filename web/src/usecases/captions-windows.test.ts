import { describe, expect, it } from "vitest";

import type { CloudWord, TranscribeResponse } from "../gen/api";
import { mergeWindows, postProcess } from "../workers/asr/word-timestamps";
import { captionWords } from "./captions-words";
import { cutWindows } from "./captions-windows";
import { windowOffsetMs } from "./transcribe-source";

const word = (text: string, start_ms: number, end_ms: number): CloudWord => ({ text, start_ms, end_ms });

// The fake transcription of `long_12min.mp4` (tests-e2e/helpers/long-windows.ts): nine loops of the reference clip.
const answers: Record<string, TranscribeResponse> = import.meta.glob("../../tests-e2e/fixtures/cloud/speech_60s_portrait.json", { eager: true, import: "default" });
const LOOP = Object.values(answers).flatMap((answer) => answer.words.slice(0, -2));
const LOOP_MS = 79_517;
const FILE_MS = 720_000;
const FIXTURE = Array.from({ length: 9 }, (_, n) => LOOP.map((w) => word(w.text, n * LOOP_MS + 960 + w.start_ms, n * LOOP_MS + 960 + w.end_ms))).flat();

/** What today's merge makes of the windows, as `buildMasterTranscript` calls it. */
function merged(words: readonly CloudWord[], durationMs: number): CloudWord[] {
  const windows = cutWindows(words, durationMs).map((window, k) => ({
    offsetMs: windowOffsetMs(k),
    lengthMs: Math.min(90_000, durationMs - windowOffsetMs(k)),
    words: window.map((w) => ({ text: w.text, startMs: w.start_ms as never, endMs: w.end_ms as never, confidence: 1 as never })),
  }));
  return postProcess(mergeWindows(windows), durationMs as never).map((w) => word(w.text, w.startMs, w.endMs));
}

describe("the seams (D-803, plan A)", () => {
  it("gives today's merge every word exactly once, in order, at its time", () => {
    const words = captionWords(FIXTURE, FILE_MS);
    expect(words.length).toBeGreaterThan(1_000);
    expect(merged(words, FILE_MS)).toEqual(words);
  });

  it("holds wherever a seam falls: in a word, in a run of one word, after a pause", () => {
    // As YouTube's own: each word ends where the next starts. 170 ms a word puts a word on every seam at another place.
    const run = (text: (n: number) => string, untilMs: number) =>
      captionWords(Array.from({ length: Math.floor(untilMs / 170) }, (_, n) => word(text(n), n * 170, (n + 1) * 170)), untilMs);
    for (const words of [run((n) => `w${String(n)}`, 400_000), run(() => "very", 400_000)]) {
      expect(merged(words, 400_000)).toEqual(words);
    }
    const sparse = captionWords([word("a", 79_999, 80_200), word("b", 84_900, 85_100), word("b", 85_100, 85_300), word("c", 89_990, 90_400), word("d", 90_000, 90_100)], 100_000);
    expect(merged(sparse, 100_000)).toEqual(sparse);
  });
});

describe("cutWindows", () => {
  it("puts a word of the overlap in both windows, with times from each window's start", () => {
    const windows = cutWindows([word("one", 1_000, 1_200), word("both", 80_000, 80_300), word("two", 90_000, 90_200)], 120_000);
    expect(windows).toEqual([
      [word("one", 1_000, 1_200), word("both", 80_000, 80_300)],
      [word("both", 0, 300), word("two", 10_000, 10_200)],
    ]);
  });

  it("ends a word with its window, and the last window with the file", () => {
    expect(cutWindows([word("late", 89_900, 90_100), word("last", 99_900, 100_100)], 100_000)).toEqual([
      [word("late", 89_900, 90_000)],
      [word("late", 9_900, 10_100), word("last", 19_900, 20_000)],
    ]);
  });

  it("gives a file shorter than one window one window, and a silent stretch an empty one", () => {
    expect(cutWindows([word("only", 10, 200)], 30_000)).toEqual([[word("only", 10, 200)]]);
    expect(cutWindows([], 250_000)).toEqual([[], [], []]);
  });
});
