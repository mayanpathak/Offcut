import { describe, expect, it } from "vitest";

import { CAPTION_MS_PER_LETTER, CAPTION_WORD_MIN_MS } from "./captions-config";
import { captionWords } from "./captions-words";

const word = (text: string, start_ms: number, end_ms: number) => ({ text, start_ms, end_ms });

describe("the words of a caption track (D-806)", () => {
  it("ends a word at its fitted length, so that a pause after it is a pause again", () => {
    expect(captionWords([word("Right.", 1_000, 4_000), word("extraordinary", 4_000, 9_000)], 60_000)).toEqual([
      word("Right.", 1_000, 1_000 + 5 * CAPTION_MS_PER_LETTER),
      word("extraordinary", 4_000, 4_000 + 13 * CAPTION_MS_PER_LETTER),
    ]);
    expect(captionWords([word("I", 0, 900)], 60_000)).toEqual([word("I", 0, CAPTION_WORD_MIN_MS)]);
  });

  it("never ends a word past the helper's end, the next word's start or the file's end", () => {
    expect(captionWords([word("So,", 0, 100), word("then", 500, 1_500), word("now", 600, 700)], 650)).toEqual([
      word("So,", 0, 100),
      word("then", 500, 600),
      word("now", 600, 650),
    ]);
    // The helper raises a start to the one before it: two words may share one.
    expect(captionWords([word("a", 500, 500), word("b", 500, 700)], 1_000)).toEqual([word("a", 500, 500), word("b", 500, 700)]);
  });

  it("moves every time by the shift, not before the file's start", () => {
    expect(captionWords([word("one", 50, 200), word("two", 400, 600)], 60_000, -100)).toEqual([word("one", 0, 100), word("two", 300, 500)]);
    expect(captionWords([word("one", 50, 200)], 60_000, 30)).toEqual([word("one", 80, 230)]);
  });

  it("drops a word with no text and one past the file's end, and corrects nothing", () => {
    const words = [word("  teh ", 0, 100), word("  ", 100, 200), word("last", 900, 1_000), word("cut", 1_000, 1_100)];
    expect(captionWords(words, 1_000).map((kept) => kept.text)).toEqual(["teh", "last"]);
    expect(captionWords([], 1_000)).toEqual([]);
  });
});
