// V6.9 P446 (plan §8.4, §14.1's row for the picker; D-931, D-933): the picker's search and arithmetic, pure.
// Made-up sentences; no worker, no store.

import { describe, expect, it } from "vitest";

import type { Word } from "../gen/domain";
import { clockText, findWords, markWord, PICK_LIMITS, pickLength, pickRefusal, plainWord, searchable, sentenceOf, shownSeconds, titleNumberSaid, wordAt } from "./find-words";

/** Words 400 ms long, 100 ms apart, from `startMs`. */
function spoken(text: string, startMs = 0): Word[] {
  return text.split(" ").map((word, index) => ({ text: word, start_ms: startMs + index * 500, end_ms: startMs + index * 500 + 400, confidence: 1 }) as unknown as Word);
}

const TALK = spoken("So the plan, in short: don't Wait. Wait for the Money and the plan works");
// Words: So 0, the 1, plan 2, in 3, short 4, don't 5, Wait. 6, Wait 7, for 8, the 9, Money 10, and 11, the 12, plan 13, works 14.

describe("plainWord", () => {
  it("keeps letters and digits only, in lower case", () => {
    expect(plainWord("Don't!")).toBe("dont");
    expect(plainWord("$10,000")).toBe("10000");
    expect(plainWord("—")).toBe("");
    expect(plainWord("Ünïcode")).toBe("ünïcode");
  });
});

describe("findWords", () => {
  it("finds a word in any case, with or without its marks", () => {
    expect(findWords(TALK, "wait")).toEqual([
      { first: 6, last: 6 },
      { first: 7, last: 7 },
    ]);
    expect(findWords(TALK, "WAIT.")).toEqual(findWords(TALK, "wait"));
    expect(findWords(TALK, "dont")).toEqual([{ first: 5, last: 5 }]);
    expect(findWords(TALK, "don't")).toEqual([{ first: 5, last: 5 }]);
    expect(findWords(TALK, "plan")).toEqual([
      { first: 2, last: 2 },
      { first: 13, last: 13 },
    ]);
  });

  it("needs two letters or digits", () => {
    expect(findWords(TALK, "")).toEqual([]);
    expect(findWords(TALK, "s")).toEqual([]);
    expect(findWords(TALK, " ! ")).toEqual([]);
    expect(findWords(TALK, "s!")).toEqual([]);
    expect(findWords(TALK, "so")).toEqual([{ first: 0, last: 0 }]);
  });

  it("the word still being typed is found by its beginning; the words before it are whole", () => {
    expect(findWords(TALK, "mo")).toEqual([{ first: 10, last: 10 }]);
    expect(findWords(TALK, "the mo")).toEqual([{ first: 9, last: 10 }]);
    // "th" is not a whole word here, so "th money" is nowhere.
    expect(findWords(TALK, "th money")).toEqual([]);
    // Not the middle of a word.
    expect(findWords(TALK, "oney")).toEqual([]);
  });

  it("a phrase is words in a row, also over a sentence edge and over a mark", () => {
    // "don't Wait." ends a sentence and "Wait for" starts the next: the phrase crosses the edge.
    expect(findWords(TALK, "wait wait for")).toEqual([{ first: 6, last: 8 }]);
    expect(findWords(TALK, "plan in short")).toEqual([{ first: 2, last: 4 }]);
    expect(findWords(TALK, "plan short")).toEqual([]);
  });

  it("a word that is only a mark does not part a phrase", () => {
    const marked = spoken("the plan — works here");
    expect(findWords(marked, "plan works")).toEqual([{ first: 1, last: 3 }]);
  });

  it("says nothing for words that are not there", () => {
    expect(findWords(TALK, "zebra")).toEqual([]);
    expect(findWords([], "plan")).toEqual([]);
  });

  it("stops at 200 places, the first ones", () => {
    const long = spoken(Array.from({ length: 500 }, (_, i) => (i % 2 === 0 ? "again" : "and")).join(" "));
    const places = findWords(long, "again");
    expect(places).toHaveLength(PICK_LIMITS.FIND_MAX_PLACES);
    expect(places[0]).toEqual({ first: 0, last: 0 });
    expect(places.at(-1)).toEqual({ first: 398, last: 398 });
  });

  it("reads a transcript's words once and answers the same again", () => {
    expect(findWords(TALK, "money")).toEqual(findWords(TALK, "money"));
    expect(findWords(TALK, "works")).toEqual([{ first: 14, last: 14 }]);
  });
});

describe("pickLength and pickRefusal", () => {
  it("the length is the last word's end less the first word's start", () => {
    expect(pickLength(TALK, 2, 6)).toBe(6 * 500 + 400 - 2 * 500);
    expect(pickLength(TALK, 3, 3)).toBe(400);
    expect(pickLength(TALK, 6, 2)).toBe(0);
    expect(pickLength(TALK, 2, 99)).toBe(0);
  });

  it("refuses under 5 words, under 15 s and over 90 s, by the word times", () => {
    const talk = spoken(Array.from({ length: 400 }, () => "word").join(" "));
    // Word n starts at n * 500 and ends 400 later.
    expect(pickRefusal(talk, 0, 3)).toBe("too_few_words");
    expect(pickRefusal(talk, 0, 28)).toBe("too_short"); // 14.4 s
    expect(pickRefusal(talk, 0, 29)).toBe("too_short"); // 14.9 s
    expect(pickRefusal(talk, 0, 30)).toBeUndefined(); // 15.4 s
    expect(pickRefusal(talk, 0, 179)).toBeUndefined(); // 89.9 s
    expect(pickRefusal(talk, 0, 180)).toBe("too_long"); // 90.4 s
    expect(pickRefusal(talk, 5, 2)).toBe("outside");
    expect(pickRefusal(talk, 0, 400)).toBe("outside");
  });

  it("exactly 15 s and exactly 90 s are a short", () => {
    const edge = (endMs: number): Word[] => [...spoken("a b c d"), { text: "e", start_ms: endMs - 400, end_ms: endMs, confidence: 1 } as unknown as Word];
    expect(pickRefusal(edge(15_000), 0, 4)).toBeUndefined();
    expect(pickRefusal(edge(14_999), 0, 4)).toBe("too_short");
    expect(pickRefusal(edge(90_000), 0, 4)).toBeUndefined();
    expect(pickRefusal(edge(90_001), 0, 4)).toBe("too_long");
  });
});

describe("wordAt", () => {
  const talk = spoken("one two three four", 10_000); // starts 10.0, 10.5, 11.0, 11.5; ends 400 ms later
  const END = 60_000;

  it("a typed start snaps to the nearer word start", () => {
    expect(wordAt(talk, 10_000, "from", END)).toBe(0);
    expect(wordAt(talk, 10_200, "from", END)).toBe(0);
    expect(wordAt(talk, 10_300, "from", END)).toBe(1);
    expect(wordAt(talk, 11_260, "from", END)).toBe(3);
    // As near to both: the earlier.
    expect(wordAt(talk, 10_250, "from", END)).toBe(0);
  });

  it("a typed end snaps to the nearer word end", () => {
    expect(wordAt(talk, 10_400, "to", END)).toBe(0);
    expect(wordAt(talk, 10_700, "to", END)).toBe(1);
    expect(wordAt(talk, 11_800, "to", END)).toBe(3);
  });

  it("before the first word and after the last one it is the first and the last", () => {
    expect(wordAt(talk, 0, "from", END)).toBe(0);
    expect(wordAt(talk, 0, "to", END)).toBe(0);
    expect(wordAt(talk, 59_000, "from", END)).toBe(3);
    expect(wordAt(talk, 60_000, "to", END)).toBe(3);
  });

  it("a time outside the video is no place", () => {
    expect(wordAt(talk, 60_001, "to", END)).toBeUndefined();
    expect(wordAt(talk, -1, "from", END)).toBeUndefined();
    expect(wordAt(talk, Number.NaN, "from", END)).toBeUndefined();
    expect(wordAt([], 1_000, "from", END)).toBeUndefined();
  });
});

describe("sentenceOf and clockText", () => {
  it("finds the sentence a word is in", () => {
    const starts = [0, 7, 12];
    expect(sentenceOf(starts, 0)).toBe(0);
    expect(sentenceOf(starts, 6)).toBe(0);
    expect(sentenceOf(starts, 7)).toBe(1);
    expect(sentenceOf(starts, 11)).toBe(1);
    expect(sentenceOf(starts, 12)).toBe(2);
    expect(sentenceOf(starts, 500)).toBe(2);
  });

  it("writes a time as the picker reads one", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(247_900)).toBe("4:07");
    expect(clockText(3_729_000)).toBe("1:02:09");
  });
});

describe("markWord, searchable and shownSeconds", () => {
  it("the first click is the first word, the second the last, in either order; a third starts again", () => {
    const one = markWord({ first: null, last: null }, 40);
    expect(one).toEqual({ first: 40, last: null });
    expect(markWord(one, 70)).toEqual({ first: 40, last: 70 });
    expect(markWord(one, 12)).toEqual({ first: 12, last: 40 });
    expect(markWord(one, 40)).toEqual({ first: 40, last: 40 });
    expect(markWord({ first: 40, last: 70 }, 55)).toEqual({ first: 55, last: null });
  });

  it("a last word from a typed time keeps its place when the click is before it", () => {
    expect(markWord({ first: null, last: 70 }, 40)).toEqual({ first: 40, last: 70 });
    expect(markWord({ first: null, last: 70 }, 90)).toEqual({ first: 90, last: null });
  });

  it("a search is asked from two letters or digits", () => {
    expect(searchable("a")).toBe(false);
    expect(searchable(" a! ")).toBe(false);
    expect(searchable("a1")).toBe(true);
    expect(searchable("to be")).toBe(true);
  });

  it("the seconds shown never stand on the wrong side of a limit", () => {
    expect(shownSeconds(14_600)).toBe(14);
    expect(shownSeconds(15_000)).toBe(15);
    expect(shownSeconds(42_400)).toBe(42);
    expect(shownSeconds(42_600)).toBe(43);
    expect(shownSeconds(90_000)).toBe(90);
    expect(shownSeconds(90_400)).toBe(91);
  });
});

describe("titleNumberSaid (P447)", () => {
  const said = spoken("we made $10,000 in 30 days and then 5 more");
  //                    0  1    2       3  4  5    6   7    8 9

  it("a title without a number is always fine", () => {
    expect(titleNumberSaid(said, 0, 9, "How we did it")).toBe(true);
    expect(titleNumberSaid(said, 0, 9, "")).toBe(true);
  });

  it("every run of digits must be a run of digits of a picked word", () => {
    expect(titleNumberSaid(said, 0, 9, "10,000 in 30 days")).toBe(true);
    expect(titleNumberSaid(said, 0, 9, "10000 in 30 days")).toBe(false);
    expect(titleNumberSaid(said, 0, 9, "The 7 rules")).toBe(false);
    expect(titleNumberSaid(said, 0, 9, "30 days, 5 more, 99 problems")).toBe(false);
  });

  it("a number said outside the pick is not said in the short", () => {
    expect(titleNumberSaid(said, 0, 3, "30 days")).toBe(false);
    expect(titleNumberSaid(said, 3, 5, "30 days")).toBe(true);
  });
});
