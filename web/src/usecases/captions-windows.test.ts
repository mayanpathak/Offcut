import { describe, expect, it, vi } from "vitest";

import type { CloudWord, TranscribeResponse } from "../gen/api";
import type { SourceWindowRecord } from "../persistence/schema";
import { mergeWindows, postProcess } from "../workers/asr/word-timestamps";
import { captionWords } from "./captions-words";
import { cutWindows, type PrefillDeps, prefillFromCaptions } from "./captions-windows";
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

describe("prefillFromCaptions (D-803, D-805)", () => {
  const MODEL = "youtube:auto";
  const track = (change: object = {}) => ({
    language: "en",
    kind: "auto",
    word_timed: true,
    words_count: FIXTURE.length,
    sentence_ends_per_100_words: 7,
    covers_ms: [960, 711_000],
    longest_gap_ms: 5_000,
    words: FIXTURE,
    lines: [],
    ...change,
  });
  const record = { sourceId: "source-1" as never, sourceHashPrefix: "hash", sourceInfo: { duration: FILE_MS } as never, levelP95: -20 };
  const COUNT = cutWindows([], FILE_MS).length;

  function setup() {
    const world = {
      on: true,
      meta: { format: 1, hashPrefix: "hash", bytes: 5, madeAt: 1, captions: "kept", language: "en" } as Awaited<ReturnType<PrefillDeps["folder"]["readMeta"]>>,
      captions: track() as unknown,
      /** Of each window's words, how many in a thousand the guard drops. */
      dropped: 0,
      stored: new Map<number, SourceWindowRecord>(),
      put: [] as number[],
      /** The level each window was judged against, in order. */
      judged: [] as number[],
      stop: new AbortController(),
      /** Called on entering a call with its window: a test stops the job there. */
      at: {} as { readWindow?: (k: number) => void; putWindow?: (k: number) => void },
    };
    const deps: PrefillDeps = {
      on: () => world.on,
      folder: {
        readMeta: () => Promise.resolve(world.meta),
        writeMeta: (meta) => Promise.resolve(void (world.meta = { format: 1, ...meta })),
        readCaptions: () => Promise.resolve(world.captions),
      },
      sources: {
        windows: () => Promise.resolve(new Map(world.stored)),
        putWindow: (_, k, window) => {
          world.at.putWindow?.(k);
          world.put.push(k);
          return Promise.resolve(void world.stored.set(k, window));
        },
        update: vi.fn(() => Promise.resolve(undefined)),
      },
      readWindow: (_, k) => {
        world.at.readWindow?.(k);
        return Promise.resolve(new Float32Array(16));
      },
      windowWords: ({ words, refLevel }) => {
        world.judged.push(refLevel);
        const spoken = words.slice(Math.ceil((words.length * world.dropped) / 1000));
        return Promise.resolve({ words: spoken.map((w) => ({ text: w.text, startMs: w.start_ms, endMs: w.end_ms, confidence: 1 })), lengthMs: 90_000 });
      },
    };
    return { world, deps, run: () => prefillFromCaptions(record, world.stop.signal, deps) };
  }

  it("writes every window once, all judged first, and a second run writes nothing more", async () => {
    const t = setup();
    t.world.at.putWindow = () => expect(t.world.judged).toHaveLength(COUNT);
    expect(await t.run()).toBe("used");
    expect(t.world.put).toEqual(Array.from({ length: COUNT }, (_, k) => k));
    expect([...t.world.stored.values()].every((window) => window.modelVersion === MODEL && window.words.length > 0)).toBe(true);
    expect(t.deps.sources.update).toHaveBeenCalledExactlyOnceWith("source-1", { windowsDone: COUNT, windowsTotal: COUNT });
    expect(t.world.meta?.captions).toBe("used");
    expect(new Set(t.world.judged)).toEqual(new Set([-20]));
    expect(await t.run()).toBe("used");
    expect(t.world.put).toHaveLength(COUNT);
  });

  it("completes a set that a reload cut short", async () => {
    const t = setup();
    t.world.stored.set(0, { words: [], lengthMs: 90_000, modelVersion: MODEL });
    t.world.stored.set(3, { words: [], lengthMs: 90_000, modelVersion: MODEL });
    expect(await t.run()).toBe("used");
    expect(t.world.put).toEqual(Array.from({ length: COUNT }, (_, k) => k).filter((k) => k !== 0 && k !== 3));
  });

  const cases: [string, string, string, (t: ReturnType<typeof setup>) => void][] = [
    ["the shortcut off", "none", "kept", (t) => (t.world.on = false)],
    ["another video in the folder", "none", "kept", (t) => t.world.meta && (t.world.meta.hashPrefix = "other")],
    ["no captions kept", "none", "none", (t) => t.world.meta && (t.world.meta.captions = "none")],
    ["a verdict from before a reload", "sparse", "sparse", (t) => t.world.meta && (t.world.meta.captions = "sparse")],
    ["a window the cloud transcribed", "none", "none", (t) => t.world.stored.set(0, { words: [], lengthMs: 1, modelVersion: "whisper" })],
    ["captions that are not the contract's", "none", "none", (t) => (t.world.captions = { language: "en" })],
    ["no captions file", "none", "none", (t) => (t.world.captions = undefined)],
    ["another language spoken", "not_english", "not_english", (t) => t.world.meta && (t.world.meta.language = "hi")],
    ["lines without word times", "line_timed", "line_timed", (t) => (t.world.captions = track({ word_timed: false, words: [], lines: FIXTURE }))],
    ["no punctuation", "no_punctuation", "no_punctuation", (t) => (t.world.captions = track({ sentence_ends_per_100_words: 0 }))],
    ["words over silence", "guard_dropped", "guard_dropped", (t) => (t.world.dropped = 100)],
  ];
  it.each(cases)("with %s: `%s`, and no window is written", async (_, verdict, noted, change) => {
    const t = setup();
    change(t);
    expect(await t.run()).toBe(verdict);
    expect(t.world.put).toEqual([]);
    expect(t.deps.sources.update).not.toHaveBeenCalled();
    expect(t.world.meta?.captions).toBe(noted);
  });

  it("with no meta at all: `none`", async () => {
    const t = setup();
    t.world.meta = undefined;
    expect(await t.run()).toBe("none");
    expect(t.world.put).toEqual([]);
  });

  const broken = (): never => {
    throw new Error("broken");
  };
  const faults: [string, (deps: PrefillDeps) => void][] = [
    ["readMeta", (deps) => (deps.folder.readMeta = broken)],
    ["readCaptions", (deps) => (deps.folder.readCaptions = broken)],
    ["windows", (deps) => (deps.sources.windows = () => Promise.reject(new Error("no database")))],
    ["readWindow", (deps) => (deps.readWindow = () => Promise.reject(new Error("no file")))],
    ["windowWords", (deps) => (deps.windowWords = () => Promise.reject(new Error("busy")))],
    ["putWindow", (deps) => (deps.sources.putWindow = () => Promise.reject(new Error("quota")))],
    ["update", (deps) => (deps.sources.update = () => Promise.reject(new Error("quota")))],
  ];
  it.each(faults)("an exception in %s is `none`", async (_, breakIt) => {
    const t = setup();
    breakIt(t.deps);
    expect(await t.run()).toBe("none");
  });

  it("a verdict that cannot be noted still stands", async () => {
    const t = setup();
    t.deps.folder.writeMeta = () => Promise.reject(new Error("quota"));
    expect(await t.run()).toBe("used");
    expect(t.world.put).toHaveLength(COUNT);
  });

  it("stopped in the middle, it writes nothing for a source that may be gone", async () => {
    const t = setup();
    t.world.at.readWindow = (k) => k === 4 && t.world.stop.abort();
    expect(await t.run()).toBe("none");
    expect(t.world.put).toEqual([]);
    expect(t.world.meta?.captions).toBe("kept");
    const late = setup();
    late.world.at.putWindow = () => late.world.stop.abort();
    expect(await late.run()).toBe("none");
    expect(late.world.put).toEqual([0]);
    late.world.stop = new AbortController();
    delete late.world.at.putWindow;
    expect(await late.run()).toBe("used");
    expect(late.world.put).toEqual(Array.from({ length: COUNT }, (_, k) => k));
  });
});
