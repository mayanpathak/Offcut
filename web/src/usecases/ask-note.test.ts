// V6.9 P441 (plan §12 "The list of shorts", D-930, D-939): the note's lines from its numbers. Every case of the
// prompt: fewer found; none, with and without a topic; left out for length; left out as already there; the AI
// could not be reached; too large; after "I will pick them myself"; and the reasons nothing was sent.

import { describe, expect, it } from "vitest";

import type { AskNote } from "../state/more-store";
import { noteLines } from "./ask-note";

const note = (patch: Partial<AskNote>): AskNote => ({ asked: 8, got: 8, leftOutLength: 0, leftOutHave: 0, topic: null, why: "answered", ...patch });

describe("noteLines (P441)", () => {
  it("says nothing when everything asked for came back", () => {
    expect(noteLines(note({}))).toEqual([]);
    expect(noteLines(note({ asked: 3, got: 3, topic: "pricing" }))).toEqual([]);
    // More than asked cannot come back; it would not be a complaint either.
    expect(noteLines(note({ asked: 3, got: 4 }))).toEqual([]);
  });

  it("fewer found: how many of how many, with the topic when there is one", () => {
    expect(noteLines(note({ asked: 10, got: 4, topic: "pricing" }))).toEqual([{ key: "fewer", asked: 10, got: 4, topic: "pricing" }]);
    expect(noteLines(note({ asked: 8, got: 1 }))).toEqual([{ key: "fewer", asked: 8, got: 1, topic: null }]);
  });

  it("none, with and without a topic", () => {
    expect(noteLines(note({ got: 0, topic: "sailing" }))).toEqual([{ key: "none", topic: "sailing" }]);
    expect(noteLines(note({ got: 0 }))).toEqual([{ key: "none", topic: null }]);
  });

  it("left out for length and as already there, after the first line, each with its count", () => {
    expect(noteLines(note({ asked: 8, got: 5, leftOutLength: 2 }))).toEqual([
      { key: "fewer", asked: 8, got: 5, topic: null },
      { key: "left_length", count: 2 },
    ]);
    expect(noteLines(note({ asked: 8, got: 5, leftOutHave: 1 }))).toEqual([
      { key: "fewer", asked: 8, got: 5, topic: null },
      { key: "left_have", count: 1 },
    ]);
    expect(noteLines(note({ asked: 8, got: 0, leftOutLength: 3, leftOutHave: 2, topic: "pricing" }))).toEqual([
      { key: "none", topic: "pricing" },
      { key: "left_length", count: 3 },
      { key: "left_have", count: 2 },
    ]);
  });

  it("what was left out is not a complaint when everything asked for came back", () => {
    expect(noteLines(note({ asked: 3, got: 3, leftOutLength: 2, leftOutHave: 1 }))).toEqual([]);
  });

  it.each(["unreachable", "too_large", "limit", "off", "signed_out", "offline"] as const)("not answered (%s): the one reason, and no number", (why) => {
    expect(noteLines(note({ got: 0, topic: "pricing", leftOutLength: 4, why }))).toEqual([{ key: why }]);
  });

  it("after 'I will pick them myself': what to do next", () => {
    expect(noteLines(note({ asked: 0, got: 0, why: "picking" }))).toEqual([{ key: "picking" }]);
  });

  it("P444: the rules' batch says only that the list has these moments, and nothing when it added some", () => {
    expect(noteLines(note({ asked: 0, got: 0, rules: true }))).toEqual([{ key: "have" }]);
    expect(noteLines(note({ asked: 3, got: 3, rules: true }))).toEqual([]);
  });
});

