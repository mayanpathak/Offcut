// V6.8 (QT2, D-886): what the stock search box starts with for a click on a
// word. The sentences are of our own making, in the form of the places where
// the box's old start found nothing that fits (quality tuning, round 1).

import { afterEach, describe, expect, it } from "vitest";

import { useClipStore } from "../state/clip-store";
import { wordAt } from "./replace-all";
import { startAround, startOf } from "./search-start";
import { SEARCH_CHARS } from "./stock";

/** The start for a click on the word in `[ ]`. */
function start(sentence: string): string {
  const words = sentence.split(" ");
  const clicked = words.findIndex((word) => word.startsWith("["));
  return startAround(words.map((word) => word.replace(/^\[|\]/gu, "")), clicked);
}

describe("a click on a word that says something", () => {
  it.each([
    ["so I put it in the corner of the [garage] in my house", "garage"],
    ["now it's a [wild] river, not a brook", "wild river"],
    ["now it's a wild [river], not a brook", "wild river"],
    ["we wait for [Green] Monday sales. Then we go", "Green Monday sales"],
    ["we wait for Green Monday [sales]. Then we go", "Green Monday sales"],
    ["with this Gamebox 7 [pad], which is", "Gamebox 7 pad"],
    ["all the red [cameras] live over here", "red cameras"],
    ["the [baker\u2019s] bread is \u201cfresh\u201d", "baker's bread"],
    ["old wooden fishing [boats] sail", "fishing boats sail"],
  ])("%s → %s", (sentence, words) => {
    expect(start(sentence)).toBe(words);
  });

  it("never reaches over a comma or a full stop, and is never longer than a search may be", () => {
    expect(start("apples, [pears], plums")).toBe("pears");
    expect(start("It rains. [Umbrellas] sell")).toBe("Umbrellas sell");
    const long = "a".repeat(SEARCH_CHARS - 3);
    expect(start(`${long} [${long}] mice`)).toBe(long);
    expect(start(`${long} [${long}] ox`)).toBe(`${long} ox`);
  });
});

describe("a click on a small word", () => {
  it.each([
    ["like we're spending too [much] on trains.", "trains"],
    ["the train was [so] very", "train"],
    ["[Now] I'll show you the kitchen", "show"],
  ])("%s → the nearest that says something: %s", (sentence, words) => {
    expect(start(sentence)).toBe(words);
  });

  it("with nothing near it gives no start: the box then has the sentence, as before", () => {
    expect(start("But [so] it was. The kitchen burned")).toBe("");
    expect(start("[\u2026]")).toBe("");
    expect(startAround([], 0)).toBe("");
  });
});

it.each([
  ["हम [शहर] में रहते हैं", "शहर"],
  // Its last vowel sign is part of it; the full stop is not.
  ["यह ठंडा [पानी]। है", "पानी"],
  ["हम [दिल्ली] में रहते हैं", "दिल्ली"],
  ["मेरा [office] में laptop है", "office"],
  ["मेरे [office] laptop में", "office laptop"],
])("a word of another script stands alone, as its small words are not known here: %s → %s", (sentence, words) => {
  expect(start(sentence)).toBe(words);
});

describe("in the open short", () => {
  const first = useClipStore.getState();
  afterEach(() => {
    useClipStore.setState(first, true);
  });

  it("the words are the captions' own: a changed one as it was changed, a hidden one not there", () => {
    const words = ["the", "read", "brick", "wall"].map((text) => ({ text }));
    useClipStore.setState({ transcript: { words }, edit: { ...first.edit, word_edits: { 1: "red", 2: "" } } } as unknown as Partial<typeof first>);
    expect(startOf(wordAt(1))).toBe("red");
    expect(startOf(wordAt(3))).toBe("wall");
    useClipStore.setState(first, true);
    expect(startOf(wordAt(1))).toBe("");
  });
});
