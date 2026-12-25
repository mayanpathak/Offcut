// V6.9 P437 (plan §8.3): every row of the table is a test; the sentences are made up.

import { describe, expect, it } from "vitest";

import type { WishLength } from "../gen/domain";
import { ASK_SUMMARY, PICK_MYSELF, readWish } from "./wish-text";

/** A video of 40 minutes. */
const VIDEO = 40 * 60_000;
const min = (m: number, s = 0): number => (m * 60 + s) * 1000;
const about = (seconds: number): WishLength => ({ kind: "about", seconds });

describe("readWish: what the card offers", () => {
  it("offers the hand picker (P447) and the summary short (P451: the founder would post 4 of 5)", () => {
    expect(ASK_SUMMARY).toBe(true);
    expect(PICK_MYSELF).toBe(true);
  });
});

describe("readWish: the count (row 1)", () => {
  it.each([
    ["5 shorts", 5],
    ["three clips", 3],
    ["one short", 1],
    ["10 shorts", 10],
  ])("%s", (text, count) => {
    const read = readWish(text, VIDEO);
    expect(read.changes).toEqual({ count });
    expect(read.labels).toEqual([{ key: "count", words: text, count, capped: false }]);
    expect(read.rest).toBe("");
  });

  it.each(["12 shorts", "twenty clips", "250 shorts"])("above 10 is 10, and the label says so: %s", (text) => {
    const read = readWish(text, VIDEO);
    expect(read.changes).toEqual({ count: 10 });
    expect(read.labels).toEqual([{ key: "count", words: text, count: 10, capped: true }]);
  });

  it("takes the words that ask with the count, and leaves the topic", () => {
    const read = readWish("Give me 4 shorts about the launch week", VIDEO);
    expect(read.changes).toEqual({ count: 4 });
    expect(read.labels[0]?.words).toBe("Give me 4 shorts");
    expect(read.rest).toBe("about the launch week");
  });

  it("reads no count of zero, and no number that counts something else", () => {
    expect(readWish("0 shorts", VIDEO).labels).toEqual([]);
    expect(readWish("the 3 mistakes I made", VIDEO)).toEqual({ changes: {}, rest: "the 3 mistakes I made", labels: [] });
  });
});

describe("readWish: an upper length (row 2)", () => {
  it.each<[string, WishLength, number]>([
    ["under 30 seconds", { kind: "under_30" }, 30],
    ["less than 45 s", about(37), 45],
    ["max 20 sec", about(16), 20],
    ["under a minute", { kind: "from_30_to_60" }, 60],
    ["at most 75 seconds", about(62), 75],
  ])("%s", (text, length, under) => {
    const read = readWish(text, VIDEO);
    expect(read.changes).toEqual({ length });
    expect(read.labels).toEqual([{ key: "length", words: text, length, under }]);
    expect(read.rest).toBe("");
  });

  it("an exact length's longest kept short does not pass the bound typed", () => {
    for (const bound of [18, 20, 29, 31, 45, 59, 61, 75, 89]) {
      const length = readWish(`under ${String(bound)} seconds`, VIDEO).changes.length;
      expect(length?.kind).toBe("about");
      if (length?.kind === "about") expect(length.seconds * 1.2).toBeLessThanOrEqual(bound);
    }
  });

  it("leaves a bound that asks nothing, or that nothing can meet, in the text", () => {
    expect(readWish("under 90 seconds", VIDEO)).toEqual({ changes: {}, rest: "under 90 seconds", labels: [] });
    expect(readWish("under 10 seconds", VIDEO).changes).toEqual({});
  });
});

describe("readWish: the length (row 3)", () => {
  it.each<[string, WishLength]>([
    ["30 to 60 seconds", { kind: "from_30_to_60" }],
    ["15-30 seconds", { kind: "under_30" }],
    ["between 60 and 90 seconds", { kind: "from_60_to_90" }],
    ["20 to 40 seconds", about(30)],
    ["about a minute", about(60)],
    ["45-second", about(45)],
    ["around 40 seconds", about(40)],
    ["half a minute", about(30)],
    ["25s", about(25)],
  ])("%s", (text, length) => {
    const read = readWish(text, VIDEO);
    expect(read.changes).toEqual({ length });
    expect(read.labels).toEqual([{ key: "length", words: text, length, under: null }]);
    expect(read.rest).toBe("");
  });

  it("keeps an exact length inside 15 to 90 seconds", () => {
    expect(readWish("5 seconds", VIDEO).changes.length).toEqual(about(15));
    expect(readWish("120 seconds", VIDEO).changes.length).toEqual(about(90));
  });

  it("reads the count across a length that stands inside it", () => {
    const read = readWish("five 45-second clips", VIDEO);
    expect(read.changes).toEqual({ length: about(45), count: 5 });
    expect(read.labels.map((label) => label.words)).toEqual(["45-second", "five clips"]);
    expect(read.rest).toBe("");
  });
});

describe("readWish: a part between two times (row 4)", () => {
  it.each([
    ["from 10:00 to 25:00", min(10), min(25)],
    ["between 1:05 and 1:20", min(1, 5), min(1, 20)],
    ["12:30-14:00", min(12, 30), min(14)],
  ])("%s", (text, fromMs, toMs) => {
    const read = readWish(text, VIDEO);
    expect(read.changes).toEqual({ part: { fromMs, toMs } });
    expect(read.labels).toEqual([{ key: "part", words: text, fromMs, toMs }]);
    expect(read.rest).toBe("");
  });

  it("reads hours", () => {
    const read = readWish("between 1:05:00 and 1:20:00", 2 * 3_600_000);
    expect(read.changes).toEqual({ part: { fromMs: min(65), toMs: min(80) } });
  });

  it("a part that runs past the video's end ends with the video", () => {
    expect(readWish("from 30:00 to 55:00", VIDEO).changes).toEqual({ part: { fromMs: min(30), toMs: VIDEO } });
  });

  it("a time past the video's end, a part turned round and a time that is none are left in the text", () => {
    for (const text of ["from 50:00 to 55:00", "after 45:00", "from 25:00 to 10:00", "from 10:75 to 12:00"]) {
      expect(readWish(text, VIDEO)).toEqual({ changes: {}, rest: text, labels: [] });
    }
  });
});

describe("readWish: a part by its place (row 5)", () => {
  it.each([
    ["first 10 minutes", 0, min(10)],
    ["last 15 minutes", min(25), VIDEO],
    ["first half", 0, min(20)],
    ["second half", min(20), VIDEO],
    ["after 30:00", min(30), VIDEO],
    ["before 12:00", 0, min(12)],
    ["in the first five minutes", 0, min(5)],
  ])("%s", (text, fromMs, toMs) => {
    const read = readWish(text, VIDEO);
    expect(read.changes).toEqual({ part: { fromMs, toMs } });
    expect(read.labels).toEqual([{ key: "part", words: text, fromMs, toMs }]);
    expect(read.rest).toBe("");
  });

  it("a part longer than the video is the whole video", () => {
    expect(readWish("last 90 minutes", VIDEO).changes).toEqual({ part: { fromMs: 0, toMs: VIDEO } });
  });

  it.each(["last 15 minutes", "first half", "second half", "after 30:00"])("needs the video's length: %s", (text) => {
    expect(readWish(text, 0)).toEqual({ changes: {}, rest: text, labels: [] });
  });

  it("what counts from the start is read before the length is known", () => {
    expect(readWish("first 10 minutes", 0).changes).toEqual({ part: { fromMs: 0, toMs: min(10) } });
    expect(readWish("before 12:00", 0).changes).toEqual({ part: { fromMs: 0, toMs: min(12) } });
    expect(readWish("from 10:00 to 25:00", 0).changes).toEqual({ part: { fromMs: min(10), toMs: min(25) } });
  });
});

describe("readWish: the summary (row 6)", () => {
  const ROWS = ["summary", "summarize", "recap", "the whole video in one short"];

  // P451: the summary is offered (`ASK_SUMMARY` is true), so the line is read for it when nothing else is said.
  it.each(ROWS)("while it is offered, as it is: %s", (text) => {
    for (const read of [readWish(text, VIDEO), readWish(text, VIDEO, { summary: true })]) {
      expect(read.changes).toEqual({ kind: "summary" });
      expect(read.labels).toEqual([{ key: "summary", words: text }]);
      expect(read.rest).toBe("");
    }
  });

  it.each(ROWS.slice(0, 3))("is the topic where it is not offered: %s", (text) => {
    expect(readWish(text, VIDEO, { summary: false })).toEqual({ changes: {}, rest: text, labels: [] });
  });

  it("reads no kind where it is not offered", () => {
    expect(readWish("the whole video in one short", VIDEO, { summary: false }).changes.kind).toBeUndefined();
  });
});

describe("readWish: the topic text (row 7)", () => {
  it.each(["about the pricing change", "on hiring my first engineer", "where I talk about the failed launch", "the funniest moments with my co-host"])(
    "a sentence with nothing readable is all topic: %s",
    (text) => {
      expect(readWish(text, VIDEO)).toEqual({ changes: {}, rest: text, labels: [] });
    },
  );

  it("is sent as written, without its outer spaces", () => {
    expect(readWish("  where I  explain  churn ", VIDEO).rest).toBe("where I  explain  churn");
    expect(readWish("", VIDEO)).toEqual({ changes: {}, rest: "", labels: [] });
  });

  it("keeps the topic's words when the rest was read", () => {
    const read = readWish("3 shorts under 30 seconds from 10:00 to 25:00 about the pricing change", VIDEO);
    expect(read.changes).toEqual({ count: 3, length: { kind: "under_30" }, part: { fromMs: min(10), toMs: min(25) } });
    expect(read.labels.map((label) => label.key)).toEqual(["part", "length", "count"]);
    expect(read.rest).toBe("about the pricing change");
  });

  it("leaves no comma or 'and' hanging where a label stood", () => {
    expect(readWish("about the pricing change, 5 shorts, under 30 seconds", VIDEO).rest).toBe("about the pricing change");
    expect(readWish("first half and 2 clips on onboarding", VIDEO).rest).toBe("on onboarding");
  });
});

describe("readWish: more than one thing in a sentence", () => {
  it("two readable parts of a wish in one sentence", () => {
    const read = readWish("two clips from the second half", VIDEO);
    expect(read.changes).toEqual({ count: 2, part: { fromMs: min(20), toMs: VIDEO } });
    expect(read.rest).toBe("");
  });

  it("two parts of the video: the first is read, the second stays in the text", () => {
    const read = readWish("from 2:00 to 6:00 and from 20:00 to 30:00", VIDEO);
    expect(read.changes).toEqual({ part: { fromMs: min(2), toMs: min(6) } });
    expect(read.labels).toHaveLength(1);
    expect(read.rest).toBe("from 20:00 to 30:00");
  });

  it("two counts: the first is read, the second stays in the text", () => {
    const read = readWish("3 shorts or 6 shorts", VIDEO);
    expect(read.changes).toEqual({ count: 3 });
    expect(read.rest).toBe("or 6 shorts");
  });
});

describe("readWish: a kind left in the text", () => {
  it("a kind that is skipped is not read, and its words are the topic's", () => {
    const read = readWish("5 shorts under 30 seconds about the move", VIDEO, { skip: ["count"] });
    expect(read.changes).toEqual({ length: { kind: "under_30" } });
    expect(read.rest).toBe("5 shorts about the move");
  });
});

// P439: what the card asks of the parser.
const { holdsBack, partFloorMs, readClock, shownLabels, wishRest } = await import("./wish-text");
const { newDraft } = await import("../state/wish-store");
const tell = (change: Partial<ReturnType<typeof newDraft>> = {}): ReturnType<typeof newDraft> => ({ ...newDraft(), way: "tell", ...change });

describe("readClock: a time typed in a box", () => {
  it.each([
    ["12:30", min(12, 30)],
    ["1:05:00", min(65)],
    ["90:00", min(90)],
    ["7", min(7)],
    [" 0:45 ", 45_000],
  ])("%s", (text, ms) => {
    expect(readClock(text)).toBe(ms);
  });

  it.each(["", "abc", "12:", "12:3", "10:75", "1:2:3", "-5"])("is none: %s", (text) => {
    expect(readClock(text)).toBeNull();
  });
});

describe("holdsBack: what the card does not let through (plan §8.1)", () => {
  it("lets a wish with nothing chosen through, and every other way", () => {
    expect(holdsBack(tell(), VIDEO)).toBeNull();
    expect(holdsBack({ ...newDraft(), count: 99 }, VIDEO)).toBeNull();
    expect(holdsBack({ ...newDraft(), way: "pick" }, VIDEO)).toBeNull();
  });

  it("a part too short: under 60 seconds", () => {
    expect(holdsBack(tell({ part: { fromMs: min(10), toMs: min(10, 59) } }), VIDEO)).toBe("part");
    expect(holdsBack(tell({ part: { fromMs: min(10), toMs: min(11) } }), VIDEO)).toBeNull();
  });

  it("a part too short: shorter than the exact length asked", () => {
    const part = { fromMs: min(10), toMs: min(11, 10) };
    expect(partFloorMs(about(75))).toBe(75_000);
    expect(partFloorMs({ kind: "from_60_to_90" })).toBe(60_000);
    expect(partFloorMs(null)).toBe(60_000);
    expect(holdsBack(tell({ part, length: about(75) }), VIDEO)).toBe("part");
    expect(holdsBack(tell({ part, length: about(70) }), VIDEO)).toBeNull();
  });

  it("a part turned round, and a part that the video's end cuts under a minute", () => {
    expect(holdsBack(tell({ part: { fromMs: min(20), toMs: min(10) } }), VIDEO)).toBe("part");
    expect(holdsBack(tell({ part: { fromMs: VIDEO - 30_000, toMs: VIDEO + min(5) } }), VIDEO)).toBe("part");
  });

  it("a count out of range", () => {
    for (const count of [0, 11, -1, 2.5, Number.NaN]) {
      expect(holdsBack(tell({ count }), VIDEO)).toBe("count");
    }
    expect(holdsBack(tell({ count: 1 }), VIDEO)).toBeNull();
    expect(holdsBack(tell({ count: 10 }), VIDEO)).toBeNull();
  });

  it("a text too long: the topic over 120 characters, the line over 300", () => {
    expect(holdsBack(tell({ topic: "a".repeat(120) }), VIDEO)).toBeNull();
    expect(holdsBack(tell({ topic: "a".repeat(121) }), VIDEO)).toBe("topic");
    expect(holdsBack(tell({ text: "a".repeat(300) }), VIDEO)).toBeNull();
    expect(holdsBack(tell({ text: "a".repeat(301) }), VIDEO)).toBe("text");
  });
});

describe("shownLabels and wishRest: the line beside the controls", () => {
  const typed = (text: string, change: Partial<ReturnType<typeof newDraft>> = {}): ReturnType<typeof newDraft> => tell({ text, ...readWish(text, VIDEO).changes, ...change });

  it("shows what the line was read as", () => {
    const draft = typed("12 shorts under 45 seconds from 10:00 to 25:00 about the launch");
    expect(shownLabels(draft, VIDEO)).toEqual([
      { key: "part", words: "from 10:00 to 25:00", fromMs: min(10), toMs: min(25) },
      { key: "length", words: "under 45 seconds", length: about(37), under: 45 },
      { key: "count", words: "12 shorts", count: 10, capped: true },
    ]);
    expect(wishRest(draft, VIDEO)).toBe("about the launch");
  });

  it("a control changed after the typing is what the label says", () => {
    const draft = typed("12 shorts under 45 seconds", { count: 3, length: { kind: "from_30_to_60" } });
    expect(shownLabels(draft, VIDEO)).toEqual([
      { key: "length", words: "under 45 seconds", length: { kind: "from_30_to_60" }, under: null },
      { key: "count", words: "12 shorts", count: 3, capped: false },
    ]);
  });

  it("a kind the controls put back to nothing has no label", () => {
    const draft = typed("under 30 seconds in the first half", { length: null, part: null });
    expect(shownLabels(draft, VIDEO)).toEqual([]);
  });

  it("a label taken away gives its words back to the topic text", () => {
    const draft = typed("5 shorts about the move", { unread: ["count"], count: 8 });
    expect(shownLabels(draft, VIDEO)).toEqual([]);
    expect(wishRest(draft, VIDEO)).toBe("5 shorts about the move");
  });
});
