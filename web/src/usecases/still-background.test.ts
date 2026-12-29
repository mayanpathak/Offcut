// The still picture's job (v6.11implementation §6.9, D-1173, D-1189, D-1215): what it is asked with, what it draws, and
// everything that ends it. The stores and the slider's sums are the real ones; the worker, the disk and the face read
// are stand-ins.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo, FrameKey } from "../gen/domain";
import type { WallRef } from "../persistence/room-files";
import type { BakeFailure, Look, LookAsk, Place, WallAsk } from "../workers/bake/bake-protocol";

type Wish = { wall: WallAsk; place: Place; resolve: (still: ImageBitmap) => void; reject: (why: Error) => void };
type Opened = { ask: LookAsk; signal: AbortSignal; answer: (look: Look | { failed: BakeFailure }) => void; loaded: (done: number, total: number) => void; wishes: Wish[] };
type Stood = {
  jobs: Opened[];
  calls: string[];
  record: unknown;
  keys: unknown[];
  textTop: number | undefined;
  room: unknown;
  cutGone: boolean;
  gone: Set<string>;
  read: Promise<void> | undefined;
  saved: string;
  save: unknown;
  outcome: string;
  found: number[];
  bytes: number;
};
const m = vi.hoisted<Stood>(() => ({ jobs: [], calls: [], record: undefined, keys: [], textTop: undefined, room: undefined, cutGone: false, gone: new Set(), read: undefined, saved: "saved", save: undefined, outcome: "ok", found: [], bytes: 1e9 }));
const { jobs } = m;

vi.mock("../workers/bake/bake-protocol", () => ({
  openLook: (ask: LookAsk, { signal, onProgress }: { signal: AbortSignal; onProgress: (p: unknown) => void }) => {
    const wishes: Wish[] = [];
    let answer: Opened["answer"] = () => undefined;
    const first = new Promise<Look | { failed: BakeFailure }>((resolve) => {
      answer = resolve;
    });
    signal.addEventListener("abort", () => {
      answer({ failed: "cancelled" });
      wishes.splice(0).forEach(({ reject }) => reject(new Error("cancelled")));
    });
    m.jobs.push({ ask, signal, answer, loaded: (done: number, total: number) => onProgress({ stage: "download", done, total }), wishes });
    return { first, again: (wall: WallAsk, place: Place) => new Promise<ImageBitmap>((resolve, reject) => wishes.push({ wall, place, resolve, reject })), close: vi.fn() };
  },
}));
vi.mock("./wall-intake", () => ({
  wallToDraw: (ref: WallRef) => Promise.resolve(m.gone.has(JSON.stringify(ref)) ? null : { picture: ref, area: [] }),
}));
vi.mock("./save-empty-room", () => ({
  saveEmptyRoom: (ask: unknown, { onProgress }: { onProgress: (p: unknown) => void }) => {
    m.save = ask;
    onProgress({ stage: "download", done: 1, total: 4 });
    return Promise.resolve(m.saved);
  },
}));
vi.mock("./frame-clip", async (original) => ({
  readsOf: (await original<typeof import("./frame-clip")>()).readsOf,
  holdReadForExport: () => void m.calls.push("hold"),
  readWholeForExport: () => {
    m.calls.push("whole");
    return m.read ?? Promise.resolve();
  },
}));
vi.mock("./review-update", () => ({ settled: () => Promise.resolve(void m.calls.push("settled")), undoFailedChange: () => Promise.resolve(void m.calls.push("scene again")) }));
vi.mock("./frame-unread", () => ({ unreadAsPartial: () => Promise.resolve(void m.calls.push("unread")) }));
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(void m.calls.push("pause")) }));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve(m.record) }));
vi.mock("../persistence/frame-store", () => ({ read: () => Promise.resolve({ keys: m.keys, outcome: m.outcome, found: m.found }) }));
vi.mock("../persistence/opfs", async (original) => ({ ...(await original<typeof import("../persistence/opfs")>()), size: () => Promise.resolve(m.bytes) }));
vi.mock("../persistence/room-files", () => ({
  readRoom: () => Promise.resolve(m.room),
  wholeCut: (room: { cuts?: Record<string, unknown> } | undefined, cutter: string) => Promise.resolve(m.cutGone ? undefined : room?.cuts?.[cutter]),
  withoutCut: (_: unknown, cutter: string) => m.calls.push(`cut ${cutter} dropped`),
  changeRoom: (_: unknown, change: (room: unknown) => unknown) => Promise.resolve(change(m.room) !== undefined),
}));
vi.mock("../workers/render/text-top", () => ({ readTop: () => Promise.resolve(m.textTop) }));

const { setPanel, useBackgroundStore } = await import("../state/background-store");
const { useClipStore } = await import("../state/clip-store");
const { usePreviewStore } = await import("../state/preview-store");
const { useExportStore } = await import("../state/export-store");
const s = await import("./still-background");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("c1");
const INFO = { display_width: 1920, display_height: 1080, rotation: "r0", video_codec_string: "avc1", duration: 9000 } as unknown as ClipInfo;
const SHELF: WallRef = { kind: "ready", name: "shelf" };
const BRIGHT: WallRef = { kind: "ready", name: "bright" };
const OWN: WallRef = { kind: "own", sha16: "0011223344556677" };
const PLACE: Place = { s: 1.25, cx: 960, foot: 1080 };

/** How often each picture was let go. */
const gone = new Map<ImageBitmap, number>();
const picture = (): ImageBitmap => {
  const made = { close: () => void gone.set(made, (gone.get(made) ?? 0) + 1) } as unknown as ImageBitmap;
  return made;
};
const look = (still = picture(), place = PLACE): Look => ({ still, place, light: [0.1, 0.1, 0.1], facts: [], cutMs: 50, composeMs: 5, frames: 300 });
const panel = () => useBackgroundStore.getState().panel;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 30; i += 1) {
    await Promise.resolve();
  }
};
/** A still on the page, its job open. */
async function shown(wall = SHELF): Promise<Opened> {
  void s.showStill(wall, "best");
  await settle();
  const job = jobs.at(-1) as Opened;
  job.answer(look());
  await settle();
  return job;
}

beforeEach(() => {
  vi.useFakeTimers();
  jobs.length = 0;
  Object.assign(m, { calls: [], record: { clipInfo: INFO }, keys: [], textTop: undefined, room: undefined, cutGone: false, read: undefined, saved: "saved", save: undefined, outcome: "ok", found: [], bytes: 1e9 });
  m.gone.clear();
  useBackgroundStore.setState({ panel: null, paces: {} });
  useClipStore.setState({ clipId: CLIP, clipInfo: INFO });
  usePreviewStore.setState({ status: "paused" });
  useExportStore.setState({ status: "idle" });
});
afterEach(() => {
  s.closeStill();
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});

describe("the still", () => {
  it("the preview paused, the face read whole by an export's three calls, the tool, the cut, the picture", async () => {
    let read: () => void = () => undefined;
    m.read = new Promise((resolve) => {
      read = resolve;
    });
    void s.showStill(SHELF, "best");
    await settle();
    expect(m.calls).toEqual(["pause", "hold", "unread", "settled", "whole"]);
    expect(panel()?.step).toBe("reading");
    expect(jobs).toEqual([]);
    read();
    await settle();
    const [job] = jobs as [Opened];
    expect(job.ask).toMatchObject({ cutter: "best", wall: { picture: SHELF }, spans: [{ part: 0, fromUs: 0, toUs: 9_000_000 }], keys: [] });
    expect(job.ask.tool.url).toMatch(/^\//);
    expect(job.ask).not.toHaveProperty("place");
    expect(panel()?.step).toBe("cutting");
    job.loaded(4, 10);
    expect(panel()?.step).toEqual({ percent: 40 });
    job.loaded(10, 10);
    expect(panel()?.step).toBe("cutting");
    const still = picture();
    job.answer(look(still));
    await settle();
    expect(panel()).toMatchObject({ step: undefined, place: PLACE, auto: PLACE, still: { picture: still, wall: SHELF, cutter: "best", cutMs: 50, frames: 300 } });
    // The picture stands where the panel says: nothing more is drawn.
    expect(job.wishes).toEqual([]);
  });

  it("keys and seconds of two parts lie at the right place of each file; the captions of the recording and a kept cut go along", async () => {
    const part = (start: number, end: number) => ({ src: { start, end }, role: "body" });
    // The first part is played from the second file.
    m.record = {
      clipInfo: INFO,
      short: {
        assembly: { source_duration: 90_000, parts: [part(40_000, 43_000), part(10_000, 12_000)] },
        partFiles: [
          { path: "a", covers: { start: 9_000, end: 13_000 }, starts_at: 8_500 },
          { path: "b", covers: { start: 39_000, end: 44_000 }, starts_at: 39_000 },
        ],
      },
    };
    const key = (at: number) => ({ at, cx: 0.5, cut: false, layout: { kind: "single" }, zone: null }) as unknown as FrameKey;
    m.keys = [key(0), key(2_999), key(3_000), key(5_000)];
    m.textTop = 0.8;
    m.room = { v: 1, cuts: { best: { cutter: "best" } } };
    void s.showStill(OWN, "best");
    await settle();
    expect(jobs[0]?.ask).toMatchObject({
      parts: [{ path: "a" }, { path: "b" }],
      spans: [
        { part: 1, fromUs: 1_000_000, toUs: 4_000_000 },
        { part: 0, fromUs: 1_500_000, toUs: 3_500_000 },
      ],
      textTop: 0.8,
      cut: { cutter: "best" },
    });
    // The key at the very end belongs to no picture.
    expect(jobs[0]?.ask.keys.map(({ part: n, atUs }) => [n, atUs])).toEqual([
      [1, 1_000_000],
      [1, 3_999_000],
      [0, 1_500_000],
    ]);
  });

  it("a reason is said, and the job is over; the wall that is gone, a record that is gone", async () => {
    void s.showStill(SHELF, "best");
    await settle();
    jobs[0]?.answer({ failed: "no_gpu" });
    await settle();
    expect(panel()).toMatchObject({ problem: "no_gpu", step: undefined });
    m.gone.add(JSON.stringify(OWN));
    await s.showStill(OWN, "best");
    expect(panel()?.problem).toBe("wall");
    m.record = undefined;
    await s.showStill(SHELF, "best");
    expect(panel()?.problem).toBe("failed");
    expect(jobs).toHaveLength(1);
  });
});

describe("a change of the short beside it (P595)", () => {
  /** "Show me", held where the face is read whole. */
  async function reading(): Promise<() => void> {
    let read: () => void = () => undefined;
    m.read = new Promise((resolve) => {
      read = resolve;
    });
    void s.showStill(SHELF, "best");
    await settle();
    return () => read();
  }
  const edited = (): void => useClipStore.setState({ edit: { ...useClipStore.getState().edit } });

  it("made while the face is read whole: the scene is set once more, from what the short holds; without one it is not", async () => {
    const read = await reading();
    // The last change is waited for before the read.
    expect(m.calls.indexOf("settled")).toBeLessThan(m.calls.indexOf("whole"));
    edited();
    read();
    await settle();
    expect(m.calls).toContain("scene again");
    expect(jobs).toHaveLength(1);
    s.closeStill();
    m.calls = [];
    m.read = undefined;
    void s.showStill(SHELF, "best");
    await settle();
    expect(m.calls).not.toContain("scene again");
  });

  it("an export has begun meanwhile: its scene is left alone", async () => {
    const read = await reading();
    edited();
    usePreviewStore.setState({ status: "locked" });
    read();
    await settle();
    expect(m.calls).not.toContain("scene again");
  });
});

describe("refused, and what may look weak (P588)", () => {
  const key = (at: number, kind: string) => ({ at, cx: 0.5, cut: true, layout: { kind }, zone: null }) as unknown as FrameKey;
  const refused = async (): Promise<string | undefined> => {
    s.closeStill();
    useBackgroundStore.setState({ panel: null });
    void s.showStill(SHELF, "best");
    await settle();
    return panel()?.refused;
  };

  it("two pictures, or a screen shown whole with no face in it: before the tool is loaded", async () => {
    m.keys = [key(0, "single"), key(4_000, "split")];
    expect(await refused()).toBe("split");
    expect(panel()).toMatchObject({ step: undefined, refused: "split" });
    m.keys = [key(0, "single"), key(4_000, "fit"), key(6_000, "single")];
    m.found = [500, 3_900, 6_000];
    expect(await refused()).toBe("split");
    expect(jobs).toEqual([]);
    // The panel says it as soon as it is opened.
    useBackgroundStore.setState({ panel: null });
    await s.refuseEarly(CLIP);
    expect(panel()?.refused).toBe("split");
  });

  it("a doubt refuses nobody: a face in the stretch shown whole, a face read not finished, a plain crop", async () => {
    m.keys = [key(0, "single"), key(4_000, "fit")];
    m.found = [500, 8_000];
    expect(await refused()).toBeUndefined();
    m.found = [500];
    m.outcome = "partial";
    expect(await refused()).toBeUndefined();
    m.outcome = "ok";
    m.keys = [key(0, "single")];
    m.found = [];
    expect(await refused()).toBeUndefined();
    await s.refuseEarly(CLIP);
    expect(panel()?.refused).toBeUndefined();
    expect(jobs).toHaveLength(3);
  });

  it("what the first picture shows: it is let go, the job is over, and no wall, cutter or slider loads the tool again; another short asks anew", async () => {
    for (const [facts, why] of [[["far", "head_cut", "two_people"], "two_people"], [["head_cut"], "head_cut"], [["nobody"], "nobody"]] as const) {
      useBackgroundStore.setState({ panel: null });
      jobs.length = 0;
      m.found = [500, 1_000];
      void s.showStill(SHELF, "best");
      await settle();
      const seen = picture();
      jobs[0]?.answer({ ...look(seen), facts: [...facts] });
      await settle();
      expect(panel()).toMatchObject({ refused: why, step: undefined });
      expect(panel()?.still).toBeUndefined();
      expect(gone.get(seen)).toBe(1);
      expect(jobs[0]?.signal.aborted).toBe(true);
      s.chooseWall(BRIGHT);
      await s.showStill(BRIGHT, "fast");
      s.moveStill({ ...PLACE, cx: 900 });
      await settle();
      expect(jobs).toHaveLength(1);
    }
    useClipStore.setState({ clipId: clipOf("c2") });
    void s.showStill(SHELF, "best");
    await settle();
    expect(jobs).toHaveLength(2);
    expect(panel()?.refused).toBeUndefined();
  });

  it("two patches and no face in the whole short but a stray find: nobody; a face read not finished says nothing about that", async () => {
    m.keys = [key(0, "single")];
    m.found = [0];
    const why = async (outcome: string): Promise<string | undefined> => {
      m.outcome = outcome;
      jobs.length = 0;
      await refused();
      jobs[0]?.answer({ ...look(), facts: ["two_people"] });
      await settle();
      return panel()?.refused;
    };
    expect(await why("none")).toBe("nobody");
    expect(await why("partial")).toBe("two_people");
    m.found = [0, 500];
    expect(await why("ok")).toBe("two_people");
  });

  it("who has seen themselves in a new room, or has made one, is not refused afterwards", async () => {
    const job = await shown();
    s.closeStill();
    void s.showStill(SHELF, "fast");
    await settle();
    expect(jobs.at(-1)).not.toBe(job);
    jobs.at(-1)?.answer({ ...look(), facts: ["two_people"] });
    await settle();
    expect(panel()).toMatchObject({ still: { cutter: "fast", facts: ["two_people"] } });
    expect(panel()?.refused).toBeUndefined();
    s.closeStill();
    m.keys = [key(0, "split")];
    for (const room of [{ v: 1, background: {} }, { v: 1, cuts: { fast: { cutter: "fast" } } }]) {
      m.room = room;
      expect(await refused()).toBeUndefined();
      await s.refuseEarly(CLIP);
      expect(panel()?.refused).toBeUndefined();
    }
  });

  it("a recording of few bits is added to the facts: a clip by its record, a short by its own files", async () => {
    const small = { ...INFO, display_width: 854, display_height: 480 } as unknown as ClipInfo;
    const facts = async (): Promise<unknown> => {
      s.closeStill();
      useBackgroundStore.setState({ panel: null });
      jobs.length = 0;
      void s.showStill(SHELF, "best");
      await settle();
      jobs[0]?.answer({ ...look(), facts: ["far"] });
      await settle();
      return panel()?.still?.facts;
    };
    m.record = { clipInfo: small, sourceBytes: 400_000 };
    expect(await facts()).toEqual(["far", "blurry"]);
    m.record = { clipInfo: small, sourceBytes: 4_000_000 };
    expect(await facts()).toEqual(["far"]);
    const partFiles = [{ path: "a", covers: { start: 9_000, end: 18_000 }, starts_at: 9_000 }];
    m.record = { clipInfo: small, sourceBytes: 1e9, short: { assembly: { source_duration: 90_000, parts: [{ src: { start: 9_000, end: 18_000 }, role: "body" }] }, partFiles } };
    m.bytes = 400_000;
    expect(await facts()).toEqual(["far", "blurry"]);
  });
});

describe("a kept cut (P587)", () => {
  let n = 0;
  beforeEach(() => {
    // Another file for each test: what was doubted once is remembered.
    n += 1;
    m.room = { v: 1, cuts: { best: { cutter: "best", parts: [{ matte: `m${String(n)}` }] } } };
  });

  it("its files are gone: it leaves the record, and the tool is asked", async () => {
    m.cutGone = true;
    void s.showStill(SHELF, "best");
    await settle();
    expect(jobs[0]?.ask).not.toHaveProperty("cut");
    expect(m.calls).toContain("cut best dropped");
  });

  it.each<[BakeFailure, boolean]>([["decode", true], ["failed", false], ["gpu_lost", false]])("the still with it ends with %s: it leaves the record %s, so that the next one does without", async (why, isDropped) => {
    void s.showStill(SHELF, "best");
    await settle();
    expect(jobs[0]?.ask.cut).toBeDefined();
    jobs[0]?.answer({ failed: why });
    await settle();
    expect(panel()?.problem).toBe(why);
    expect(m.calls.includes("cut best dropped")).toBe(isDropped);
  });

  it("something failed: the cut may be blameless and is tried once more; the second time it goes (P595)", async () => {
    for (const times of [0, 1, 1]) {
      void s.showStill(SHELF, "best");
      await settle();
      jobs.at(-1)?.answer({ failed: "failed" });
      await settle();
      expect(m.calls.filter((call) => call === "cut best dropped")).toHaveLength(times);
    }
  });

  it("with the place of a room that is there: the automatic one is asked for first, then this one is drawn", async () => {
    const mine = { ...PLACE, cx: 990 };
    setPanel(CLIP, { place: mine });
    void s.showStill(SHELF, "best");
    await settle();
    expect(jobs[0]?.ask).not.toHaveProperty("place");
    jobs[0]?.answer(look());
    await settle();
    expect(panel()).toMatchObject({ place: mine, auto: PLACE });
    expect(jobs[0]?.wishes.map(({ place }) => place)).toEqual([mine]);
  });
});

describe("the sliders", () => {
  it("moved ten times while one is drawn: one more drawing, of the last wish; the old pictures are let go", async () => {
    const job = await shown();
    const first = panel()?.still?.picture as ImageBitmap;
    for (let i = 1; i <= 10; i += 1) {
      s.moveStill({ ...PLACE, cx: 960 + i });
    }
    expect(panel()?.place?.cx).toBe(970);
    expect(job.wishes.map(({ place }) => place.cx)).toEqual([961]);
    const [one, two] = [picture(), picture()];
    job.wishes[0]?.resolve(one);
    await settle();
    expect(gone.get(first)).toBe(1);
    expect(job.wishes.map(({ place }) => place.cx)).toEqual([961, 970]);
    job.wishes[1]?.resolve(two);
    await settle();
    expect(panel()?.still?.picture).toBe(two);
    expect([gone.get(one), gone.get(two)]).toEqual([1, undefined]);
    expect(job.wishes).toHaveLength(2);
    // The same place again draws nothing.
    s.moveStill({ ...PLACE, cx: 970 });
    await settle();
    expect(job.wishes).toHaveLength(2);
    expect(jobs).toHaveLength(1);
  });

  it("another wall is one more drawing; the same wall is the same object, so that it is not read again", async () => {
    const job = await shown();
    s.chooseWall(BRIGHT);
    await settle();
    s.moveStill({ ...PLACE, cx: 900 });
    job.wishes[0]?.resolve(picture());
    await settle();
    expect(job.wishes.map(({ wall }) => wall.picture)).toEqual([BRIGHT, BRIGHT]);
    expect(job.wishes[1]?.wall).toBe(job.wishes[0]?.wall);
    expect(panel()?.still?.wall).toEqual(BRIGHT);
    expect(jobs).toHaveLength(1);
  });

  it("the other way was chosen: a slider and a wall draw with the tool that is there, and the choice stays (P595)", async () => {
    const job = await shown();
    setPanel(CLIP, { cutter: "fast" });
    s.moveStill({ ...PLACE, cx: 900 });
    await settle();
    s.chooseWall(BRIGHT);
    job.wishes[0]?.resolve(picture());
    await settle();
    expect(jobs).toHaveLength(1);
    expect(job.wishes).toHaveLength(2);
    expect(panel()).toMatchObject({ cutter: "fast", still: { cutter: "best" } });
    // Closed: it starts again with the same tool.
    s.closeStill();
    s.moveStill({ ...PLACE, cx: 880 });
    await settle();
    expect(jobs.map(({ ask }) => ask.cutter)).toEqual(["best", "best"]);
    expect(panel()?.cutter).toBe("fast");
  });

  it("without a still a wall is only chosen; chosen while the first picture is made, it is drawn after it", async () => {
    s.chooseWall(BRIGHT);
    await settle();
    expect(jobs).toEqual([]);
    expect(panel()?.wall).toEqual(BRIGHT);
    void s.showStill(BRIGHT, "best");
    await settle();
    s.chooseWall(OWN);
    jobs[0]?.answer(look());
    await settle();
    expect(jobs[0]?.wishes.map(({ wall }) => wall.picture)).toEqual([OWN]);
  });

  it("a wall that was removed: none is chosen, and no slider moves", async () => {
    await shown(OWN);
    s.forgetWall("ffffffffffffffff");
    expect(panel()?.wall).toEqual(OWN);
    s.forgetWall(OWN.kind === "own" ? OWN.sha16 : "");
    expect(panel()?.wall).toBeNull();
    s.moveStill({ ...PLACE, cx: 900 });
    expect(panel()?.place).toEqual(PLACE);
  });

  it("numbers there and back: a slider changes its own side only, and nothing beside the recording is ever shown", () => {
    const wide = INFO;
    expect(s.slidersOf({ s: 1, cx: 960, foot: 1080 }, wide)).toEqual({ size: 0, side: 50, bottom: 0 });
    const larger = s.placeWith(PLACE, wide, { size: 100 });
    expect(larger).toEqual({ s: 2, cx: 960, foot: 1080 });
    // To the right the person goes right: the recording's left side comes in.
    expect(s.placeWith(PLACE, wide, { side: 100 }).cx).toBeCloseTo(432);
    expect(s.placeWith(PLACE, wide, { side: 0 }).cx).toBeCloseTo(1488);
    expect(s.placeWith(PLACE, wide, { bottom: 50 })).toEqual({ s: 1.25, cx: 960, foot: 702 });
    // At the edge, made smaller: held inside.
    expect(s.placeWith({ s: 2, cx: 1650, foot: 1080 }, wide, { size: 0 })).toEqual({ s: 1, cx: 1380, foot: 1080 });
    const tall = { display_width: 1080, display_height: 1920 } as ClipInfo;
    expect(s.movesAside({ s: 1, cx: 540, foot: 1920 }, tall)).toBe(false);
    expect(s.slidersOf({ s: 1, cx: 540, foot: 1920 }, tall)).toEqual({ size: 0, side: 50, bottom: 0 });
    expect(s.movesAside({ s: 1.2, cx: 540, foot: 1920 }, tall)).toBe(true);
    for (const n of [0, 13, 50, 87, 100]) {
      expect(s.slidersOf(s.placeWith(PLACE, wide, { size: n, side: n, bottom: n }), wide)).toMatchObject({ size: n, bottom: n });
    }
  });
});

describe("what ends the job", () => {
  it.each<[string, () => void]>([
    ["play", () => usePreviewStore.setState({ status: "playing" })],
    ["the lock of an export", () => usePreviewStore.setState({ status: "locked" })],
    ["an export", () => useExportStore.setState({ status: "gating" })],
    ["another short", () => useClipStore.setState({ clipId: clipOf("c2") })],
    ["the panel goes, or Apply", () => s.closeStill()],
    ["five minutes of rest", () => void vi.advanceTimersByTime(s.REST_MS)],
  ])("%s: the worker is let go, the still stays; a slider moved then starts it again, and says so", async (_, happens) => {
    const job = await shown();
    const { still } = panel() ?? {};
    happens();
    expect(job.signal.aborted).toBe(true);
    expect(panel()?.still).toBe(still);
    await settle();
    expect(panel()?.problem).toBeUndefined();
    useClipStore.setState({ clipId: CLIP });
    usePreviewStore.setState({ status: "paused" });
    useExportStore.setState({ status: "idle" });
    s.moveStill({ ...PLACE, cx: 900 });
    s.moveStill({ ...PLACE, cx: 800 });
    expect(panel()?.step).toBe("reading");
    await settle();
    expect(panel()?.step).toBe("cutting");
    expect(jobs).toHaveLength(2);
    expect(jobs[1]?.ask.place?.cx).toBe(800);
    // The tool is on the computer already: no second "Loading the tool…".
    jobs[1]?.loaded(1, 10);
    expect(panel()?.step).toBe("cutting");
    jobs[1]?.answer(look(picture(), { ...PLACE, cx: 800 }));
    await settle();
    // The automatic place is still the first one.
    expect(panel()).toMatchObject({ auto: PLACE, place: { cx: 800 }, step: undefined });
    expect(jobs[1]?.wishes).toEqual([]);
  });

  it("a slider moved puts the rest off", async () => {
    const job = await shown();
    vi.advanceTimersByTime(s.REST_MS - 1);
    s.moveStill({ ...PLACE, cx: 900 });
    job.wishes[0]?.resolve(picture());
    await settle();
    vi.advanceTimersByTime(s.REST_MS - 1);
    expect(job.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(job.signal.aborted).toBe(true);
  });

  it("closed while it is on its way: the face read hears it, nothing is asked of the worker, a late picture is let go", async () => {
    m.read = new Promise(() => undefined);
    void s.showStill(SHELF, "best");
    await settle();
    s.closeStill();
    await settle();
    expect(jobs).toEqual([]);
    expect(panel()?.step).toBeUndefined();
    m.read = undefined;
    void s.showStill(SHELF, "best");
    await settle();
    const late = picture();
    jobs[0]?.answer(look(late));
    s.closeStill();
    await settle();
    expect(gone.get(late)).toBe(1);
    expect(panel()?.still).toBeUndefined();
  });

  it("the graphics device lost while a slider moves: it is said, and the still stays", async () => {
    const job = await shown();
    s.moveStill({ ...PLACE, cx: 900 });
    job.wishes[0]?.reject(new Error("gpu_lost"));
    await settle();
    expect(panel()).toMatchObject({ problem: "gpu_lost", place: { cx: 900 } });
    expect(panel()?.still).toBeDefined();
  });
});

describe("the empty room", () => {
  it("the still's job goes first; how far it is; the same seconds of the recording", async () => {
    const job = await shown();
    const steps: unknown[] = [];
    const stop = useBackgroundStore.subscribe(({ panel: now }) => steps.push(now?.saving));
    await s.saveRoom();
    stop();
    expect(job.signal.aborted).toBe(true);
    expect(m.save).toMatchObject({ cutter: "best", spans: [{ part: 0, fromUs: 0, toUs: 9_000_000 }] });
    expect(steps).toContainEqual({ percent: 25 });
    expect(panel()?.saving).toBeUndefined();
    expect(panel()?.saveProblem).toBeUndefined();
    m.saved = "decode";
    await s.saveRoom();
    expect(panel()?.saveProblem).toBe("decode");
  });
});
