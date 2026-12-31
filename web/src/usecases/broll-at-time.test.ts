// App (docs/app D-1022; P497): which word a tap on "B-roll" means, wherever the video stands, and that every tap has an
// answer. The time map and the words are real; the preview and today's `brollHere` are stand-ins.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TimeMap, Transcript } from "../gen/domain";
import { useBrollStore } from "../state/broll-store";
import { useClipStore } from "../state/clip-store";
import { usePreviewStore } from "../state/preview-store";

const m = vi.hoisted(() => ({ paused: 0, stopsAt: undefined as number | undefined, asked: [] as number[], refused: null as string | null, opens: true }));
vi.mock("./control-preview", () => ({
  pause: () => {
    m.paused += 1;
    // As the real one: where the sound stopped is a little later than where the store stood.
    if (m.stopsAt !== undefined) usePreviewStore.setState({ status: "paused", position: m.stopsAt as never });
    return Promise.resolve();
  },
}));
vi.mock("./edit-broll", () => ({
  brollHere: (word: number) => {
    m.asked.push(word);
    if (m.refused === null && m.opens) useBrollStore.setState({ picking: { words: "x" } as never });
    return Promise.resolve(m.refused);
  },
}));

const { brollAtWatch, cutWords, wordAtWatch } = await import("./broll-at-time");

/** Ten words of 400 ms with 100 ms of silence after each: word `i` begins at `i * 500 + 1,000`. */
const words = Array.from({ length: 10 }, (_, i) => ({ text: `w${String(i)}`, start_ms: 1_000 + i * 500, end_ms: 1_400 + i * 500, confidence: 1 }));
const transcript = { words, sentences: [], numbers: [], model_version: "t" } as unknown as Transcript;
const source = (start: number, end: number) => ({ kind: "source", src: { start, end } });
const hold = (dur: number) => ({ kind: "hold", at: 0, dur });
const map = (...segments: object[]): TimeMap => ({ segments }) as unknown as TimeMap;
const WHOLE = map(source(0, 6_500));

function video(timeMap: TimeMap, position: number | undefined, status = "paused"): void {
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", transcript, timeMap }, true);
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: status as never, position: position as never }, true);
}
beforeEach(() => {
  Object.assign(m, { paused: 0, stopsAt: undefined, asked: [], refused: null, opens: true });
  useBrollStore.setState({ ...useBrollStore.getInitialState() }, true);
});

describe("the word being watched", () => {
  it.each([
    ["in a word", WHOLE, 2_100, 2],
    ["as a word begins", WHOLE, 2_000, 2],
    ["in the gap after it", WHOLE, 2_450, 2],
    ["before the first word", WHOLE, 200, 0],
    ["never played yet", WHOLE, undefined, 0],
    ["at the very end", WHOLE, 6_500, 9],
    // 1,900 to 3,900 is cut away: words 2 to 5. Word 6 begins at 4,000, in the program at 2,000.
    ["just before a cut", map(source(0, 1_900), source(3_900, 6_500)), 1_850, 1],
    ["at the join: the cut words are nobody's", map(source(0, 1_900), source(3_900, 6_500)), 1_950, 1],
    ["after a cut", map(source(0, 1_900), source(3_900, 6_500)), 2_000, 6],
    ["with its first words cut", map(source(2_400, 6_500)), 0, 3],
    // The picture stands still for a second within word 2: the words after it come a second later.
    ["in a hold", map(source(0, 2_200), hold(1_000), source(2_200, 6_500)), 2_900, 2],
    ["after a hold", map(source(0, 2_200), hold(1_000), source(2_200, 6_500)), 3_500, 3],
    ["just before the end card", map(source(0, 6_500), hold(2_000)), 6_400, 9],
  ] as const)("%s", async (_, timeMap, position, word) => {
    video(timeMap, position);
    expect(await wordAtWatch()).toBe(word);
  });

  it("none on the end card, from its first moment", async () => {
    const withCard = map(source(0, 6_500), hold(2_000));
    for (const position of [6_500, 7_000, 8_500]) {
      video(withCard, position);
      expect(await wordAtWatch()).toBeNull();
    }
  });
  it("stops a video that plays first, and takes the place where it stopped", async () => {
    video(WHOLE, 2_100, "playing");
    m.stopsAt = 2_600;
    expect(await wordAtWatch()).toBe(3);
    expect(m.paused).toBe(1);
  });
  it("a word half cut away is still said", () => {
    expect([...cutWords(map(source(0, 1_600), source(2_100, 6_500)), transcript)]).toEqual([]);
    expect([...cutWords(map(source(0, 1_500), source(2_400, 6_500)), transcript)]).toEqual([1, 2]);
  });
});

describe("a tap on B-roll always has an answer", () => {
  it("the picker opens for that word", async () => {
    video(WHOLE, 2_100);
    expect(await brollAtWatch()).toBe("opened");
    expect(m.asked).toEqual([2]);
  });
  it("a hidden word is a moment like any other", async () => {
    video(WHOLE, 2_100);
    useClipStore.setState({ edit: { ...useClipStore.getState().edit, word_edits: { 2: "" } } as never });
    await brollAtWatch();
    expect(m.asked).toEqual([2]);
  });
  it("on the end card: no word", async () => {
    video(map(source(0, 6_500), hold(2_000)), 7_000);
    expect([await brollAtWatch(), m.asked]).toEqual(["no_word", []]);
  });
  it("why nothing may stand there", async () => {
    video(WHOLE, 200);
    m.refused = "too_early";
    expect(await brollAtWatch()).toBe("too_early");
  });
  it("nobody can say now: `brollHere` answers nothing and opens nothing", async () => {
    video(WHOLE, 2_100);
    m.opens = false;
    expect(await brollAtWatch()).toBe("busy");
  });
  it("the picker is open already, or an export runs: nothing is asked, the video is left alone", async () => {
    video(WHOLE, 2_100);
    useBrollStore.setState({ picking: { words: "x" } as never });
    expect(await brollAtWatch()).toBe("busy");
    useBrollStore.setState({ picking: null });
    video(WHOLE, 2_100, "locked");
    expect([await brollAtWatch(), m.asked, m.paused]).toEqual(["busy", [], 0]);
  });
});
