// The title behind the person, by its one switch (v6.11implementation D-1199, D-1203 to D-1205, §6.9; P601): when its
// cutouts are made and when not, for which room, what the record holds after every ending, and Free's one still. The
// record's own code is the real one, over a store and folders in memory; the worker, the frame that closes the short and
// the drawing are stand-ins.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo, PartFile, TimeMap } from "../gen/domain";
import type { BackgroundRecord, RoomRecord } from "../persistence/room-files";
import type { BakeAsk, BakeFailure, CutFiles, TitleMade, TitleRecord } from "../workers/bake/bake-protocol";

type Ask = Extract<BakeAsk, { job: "title" }>;
type Stood = { row: unknown; files: Map<string, number>; bakes: Ask[]; made: TitleMade | { failed: BakeFailure }; held: "busy" | "cancelled" | undefined; opened: string; stage: string; did: string[]; state: string; still: unknown; writes: boolean; yetToCome: string[] };
const m = vi.hoisted<Stood>(() => ({ row: undefined, files: new Map(), bakes: [], made: { failed: "failed" }, held: undefined, opened: "open", stage: "", did: [], state: "behind", still: "too_close", writes: true, yetToCome: [] }));

vi.mock("../config/features", async (original) => {
  const real = await original<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, new_background: true, words_behind: true } };
});
vi.mock("../persistence/db", () => ({
  openDb: () =>
    Promise.resolve({
      get: () => Promise.resolve(structuredClone(m.row)),
      transaction: () => ({ store: { get: () => Promise.resolve(m.writes ? structuredClone(m.row) : undefined), put: (value: unknown) => Promise.resolve(void (m.row = structuredClone(value))) }, done: Promise.resolve() }),
    }),
}));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve(structuredClone((m.row as { value: unknown } | undefined)?.value)) }));
vi.mock("../persistence/opfs", async (original) => ({
  ...(await original<typeof import("../persistence/opfs")>()),
  list: () => Promise.resolve([]),
  size: (path: string) => Promise.resolve(m.files.get(path) ?? null),
}));
vi.mock("../persistence/frame-store", () => ({ read: () => Promise.resolve({ keys: [{ at: 1_500, cut: true }] }) }));
vi.mock("../workers/pool", () => {
  class WorkerCallError extends Error {
    constructor(readonly failure: { detail: string }) {
      super("worker call");
    }
  }
  return {
    WorkerCallError,
    whenFree: <T>(ask: () => Promise<T>) => {
      const detail = m.yetToCome.shift();
      return detail === undefined ? ask() : Promise.reject(new WorkerCallError({ detail }));
    },
    pool: { render: { titleState: () => Promise.resolve(m.state), titleStill: (p: unknown) => Promise.resolve((m.did.push(`still ${JSON.stringify(p).slice(0, 60)}`), m.still)) } },
  };
});
vi.mock("./still-background", () => ({
  toolOf: (cutter: string) => ({ url: `/${cutter}`, bytes: 1, sha256: "" }),
  footageOf: () => Promise.resolve({ parts: [{ path: "one" }], spans: [], at: (keys: { at: number }[]) => keys.map((key) => ({ part: 0, atUs: key.at * 1000, key })) }),
  keptCut: () => Promise.resolve((m.row as { value: { room?: RoomRecord } }).value.room?.cuts?.best),
}));
vi.mock("./drawn-media", () => ({ titleAgain: () => Promise.resolve(void m.did.push("read again")) }));
vi.mock("./review-update", () => ({ undoFailedChange: () => Promise.resolve(void m.did.push("drawn again")) }));
vi.mock("../workers/bake/bake-protocol", () => ({
  runBake: (ask: Ask) => {
    m.bakes.push(ask);
    if ("path" in m.made) {
      m.files.set(m.made.path, 9);
    }
    return Promise.resolve("failed" in m.made ? m.made : { job: "title", title: m.made });
  },
}));
vi.mock("./one-heavy-thing", () => ({
  heldWhile: async (_: ClipId, work: (signal: AbortSignal) => Promise<unknown>, stage: string) => {
    m.stage = stage;
    return m.held ?? { done: await work(new AbortController().signal), opened: m.opened };
  },
}));
vi.stubGlobal("navigator", { locks: { request: (_: string, __: object, work: (lock: object) => Promise<unknown>) => work({}) } });

const { show, setBake, titleOf, useBackgroundStore } = await import("../state/background-store");
const { useClipStore } = await import("../state/clip-store");
const { useEntitlementStore } = await import("../state/entitlement-store");
const { hasTitle, lookAtTitle, seeTitle, setTitleBehind, titleAskOf } = await import("./title-behind");

const CLIP = ({ id: "a-clip" } as unknown as { id: ClipId }).id;
const ROOM = `clips/${CLIP}/room`;
const NEW = "ffeeddccbbaa0099";
const INFO = { duration: 30_000, display_width: 1920, display_height: 1080, audio_sample_rate: 48_000, audio_channels: 2, rotation: "r0", orientation: "landscape", video_codec_string: "avc1.640028", audio_codec_string: "mp4a.40.2", is_vfr: false } as unknown as ClipInfo;
const PART = { path: `${ROOM}/${NEW}/0.mp4`, covers: { start: 0, end: 30_000 }, starts_at: 0 } as unknown as PartFile;
const CUT: CutFiles = { cutter: "best", parts: [{ matte: `${ROOM}/cut-best/0.mp4`, fix: `${ROOM}/cut-best/0.fix`, frames: 900, width: 1920, height: 1080, shift: [[0, 0]] }], bytes: 3 };
const BACKGROUND: BackgroundRecord = { id: NEW, on: true, wall: { kind: "ready", name: "bright" }, place: { s: 1.2, cx: 960, foot: 1080 }, cutter: "best", clipInfo: INFO, partFiles: [PART], sizes: [5], light: [0.1, 0.1, 0.1], bytes: 10 };
const GRID = { w: 1, h: 1, at: [{ atMs: 125, cells: "80" }] };
const title = (path: string, on = true, toUs = 2_500_000): TitleRecord => ({ on, path, spans: [{ part: 0, fromUs: 0, toUs }], grid: GRID });
const [OWN, OVER] = [`${ROOM}/title-0011223344556677/title.bin`, `${ROOM}/${NEW}/title.bin`];
const map = (...segments: [number, number][]) => ({ segments: segments.map(([start, end]) => ({ kind: "source", src: { start, end } })) }) as unknown as TimeMap;

const titles = (): RoomRecord["titles"] => (m.row as { value: { room?: RoomRecord } }).value.room?.titles;
const says = () => {
  const { on, hasCutouts, state, ended, still } = titleOf(CLIP);
  return { on, hasCutouts, state, ended, ...(still === undefined ? {} : { still: "a still" }) };
};
const plan = (kind: "creator" | "free") => useEntitlementStore.setState({ claims: { v: 1, sub: "a", plan: kind, free_exports_remaining: 2, period_end: 9e9, iat: 0, exp: 9e9 } as never });
function given(room?: RoomRecord): void {
  m.row = { schemaVersion: 1, value: { clipId: CLIP, clipInfo: INFO, ...(room === undefined ? {} : { room }) } };
  m.files = new Map([OWN, OVER].map((path) => [path, 9]));
}

beforeEach(() => {
  Object.assign(m, { bakes: [], made: { path: OWN, spans: [{ part: 0, fromUs: 0, toUs: 2_500_000 }], grid: GRID }, held: undefined, opened: "open", stage: "", did: [], state: "behind", still: "too_close", writes: true });
  useBackgroundStore.setState(useBackgroundStore.getInitialState(), true);
  useClipStore.setState({ clipId: CLIP, clipInfo: INFO, status: "ready", timeMap: map([0, 30_000]) } as never);
  plan("creator");
  show({ clipId: CLIP, background: null });
  given();
});

describe("on the own room", () => {
  it("the first time: the cutter runs once, on the title's seconds, and the switch is on", async () => {
    expect(await setTitleBehind(true)).toBe("done");
    expect(m.bakes).toHaveLength(1);
    expect(m.bakes[0]).toMatchObject({ job: "title", tool: { url: "/best" }, from: { room: "own", parts: [{ path: "one" }], cuts: [[1_500_000]], cutter: "best" }, ask: { spans: [{ part: 0, fromUs: 0, toUs: 2_500_000 }] } });
    expect(m.bakes[0]?.into).toMatch(/^clips\/a-clip\/room\/title-[0-9a-f]{16}$/);
    expect(m.bakes[0]?.ask.moments.map(({ atMs }) => atMs)).toEqual([125, 375, 625, 875, 1_125, 1_375, 1_625, 1_875]);
    expect([titles(), m.stage]).toEqual([{ own: title(OWN) }, "title"]);
    expect(says()).toEqual({ on: true, hasCutouts: true, state: "behind", ended: undefined });
    // The next one is told how long it takes here.
    expect(useBackgroundStore.getState().titleMs).toBeGreaterThanOrEqual(0);
  });

  it("off and on again: the record and the scene alone, nothing is cut", async () => {
    given({ v: 1, titles: { own: title(OWN), background: title(OVER) } });
    expect(await setTitleBehind(false)).toBe("done");
    expect(titles()).toEqual({ own: title(OWN, false), background: title(OVER) });
    expect(says()).toMatchObject({ on: false, hasCutouts: true });
    expect(await setTitleBehind(true)).toBe("done");
    expect(titles()?.own).toEqual(title(OWN));
    expect([m.bakes, m.did]).toEqual([[], ["read again", "drawn again", "read again", "drawn again"]]);
  });

  it.each([
    ["the start was trimmed and shows other seconds", () => useClipStore.setState({ timeMap: map([4_000, 30_000]) } as never)],
    ["a word in it was cut out, so that it shows more", () => useClipStore.setState({ timeMap: map([0, 1_000], [2_200, 30_000]) } as never)],
    ["the file is gone", () => m.files.delete(OWN)],
  ])("%s: they are made anew", async (_, change) => {
    given({ v: 1, titles: { own: title(OWN, false) } });
    change();
    expect(await setTitleBehind(true)).toBe("done");
    expect(m.bakes).toHaveLength(1);
  });

  it("\"Put it behind again\" makes them anew whatever is there: the file may be damaged", async () => {
    given({ v: 1, titles: { own: title(OWN) } });
    expect(await setTitleBehind(true, true)).toBe("done");
    expect(m.bakes).toHaveLength(1);
  });
});

describe("over a new background", () => {
  beforeEach(() => {
    show({ clipId: CLIP, background: { id: NEW } });
    given({ v: 1, cuts: { best: CUT }, background: BACKGROUND, titles: { own: title(OWN) } });
    m.made = { path: OVER, spans: [{ part: 0, fromUs: 0, toUs: 3_500_000 }], grid: GRID };
  });

  it("one that was made before titles stood behind shows its switch off; on: from the stored cut, beside its parts", async () => {
    await lookAtTitle();
    expect(says()).toMatchObject({ on: false, hasCutouts: false });
    expect(await setTitleBehind(true)).toBe("done");
    expect(m.bakes[0]).toMatchObject({ from: { room: "baked", cut: CUT, place: BACKGROUND.place, paths: [PART.path] }, into: `${ROOM}/${NEW}`, ask: { spans: [{ part: 0, fromUs: 0, toUs: 3_500_000 }] } });
    expect(titles()).toEqual({ own: title(OWN), background: title(OVER, true, 3_500_000) });
    expect(useBackgroundStore.getState().titleMs).toBeUndefined();
  });

  it("cutouts of the background before, switched off then, are not laid over this one", async () => {
    const before = title(`${ROOM}/0000000000000000/title.bin`, false);
    given({ v: 1, cuts: { best: CUT }, background: BACKGROUND, titles: { background: before } });
    m.files.set(before.path, 9);
    expect(await setTitleBehind(true)).toBe("done");
    expect(m.bakes).toHaveLength(1);
    expect(titles()?.background?.path).toBe(OVER);
  });

  it("without the stored cut there is nothing to make them from", async () => {
    given({ v: 1, background: BACKGROUND });
    expect([await setTitleBehind(true), m.bakes, says().ended]).toEqual(["failed", [], "failed"]);
  });
});

describe("every other ending", () => {
  it.each<[string, Partial<Stood>, string]>([
    ["too many cutouts", { made: { none: "too_big" } }, "too_big"],
    ["they came to nothing", { made: { none: "failed" } }, "failed"],
    ["the graphics chip was lost", { made: { failed: "gpu_lost" } }, "gpu_lost"],
    ["something else is at work", { held: "busy" }, "busy"],
    ["another tab took the short", { opened: "held" }, "held_elsewhere"],
    ["the clip's record is gone", { writes: false }, "record_gone"],
  ])("%s: said, and the title is in front as it was", async (_, stood, ended) => {
    Object.assign(m, stood);
    expect(await setTitleBehind(true)).toBe(ended);
    expect(says()).toMatchObject({ on: ended === "held_elsewhere", ended });
  });

  it("a cancel is no fault: nothing is said", async () => {
    m.held = "cancelled";
    expect(await setTitleBehind(true)).toBe("cancelled");
    expect(says()).toMatchObject({ on: false, ended: undefined });
    expect(titles()).toBeUndefined();
  });

  it("while a background is made, nothing begins", async () => {
    setBake({ clipId: CLIP, stage: "cut", done: 1, total: 9, end: () => undefined });
    expect([await setTitleBehind(true), m.bakes]).toEqual(["busy", []]);
  });
});

describe("Free (AC-30)", () => {
  beforeEach(() => plan("free"));

  it("\"See it\": the person is cut out once, the record's switch stays off, and one still is shown", async () => {
    vi.stubGlobal(
      "ImageBitmap",
      class {
        close = () => undefined;
      },
    );
    m.still = new ImageBitmap();
    await seeTitle();
    expect([m.bakes.length, titles()]).toEqual([1, { own: title(OWN, false) }]);
    expect(says()).toMatchObject({ still: "a still", ended: undefined, on: false });
    // Again: from the same cutouts.
    await seeTitle();
    expect(m.bakes).toHaveLength(1);
    expect(m.did).toHaveLength(2);
  });

  it("where it cannot stand behind, the reason; the scene's own answer does not take its place", async () => {
    given({ v: 1, titles: { own: title(OWN, false) } });
    m.state = "not_asked";
    await seeTitle();
    await lookAtTitle();
    expect(says()).toMatchObject({ state: "too_close" });
  });

  it("the short is a moment late on the screen again: the still waits for it, and for nothing else", async () => {
    given({ v: 1, titles: { own: title(OWN, false) } });
    m.still = new ImageBitmap();
    m.yetToCome = ["Busy", "NoSession", "NoCanvas", "Busy", "NoScene"];
    await seeTitle();
    expect(says()).toMatchObject({ still: "a still", ended: undefined });
    // Another short is opened meanwhile: its own entry is not written over.
    m.yetToCome = ["Busy", "Busy"];
    const waiting = seeTitle();
    await new Promise((resolve) => setTimeout(resolve, 50));
    useClipStore.setState({ clipId: ({ id: "another" } as unknown as { id: ClipId }).id });
    const other = useBackgroundStore.getState().title;
    await waiting;
    expect(useBackgroundStore.getState().title).toBe(other);
    useClipStore.setState({ clipId: CLIP });
    m.yetToCome = ["GpuLost"];
    await seeTitle();
    expect([says().still, says().ended, m.yetToCome]).toEqual([undefined, "failed", []]);
  });

  it("a plan that ended: the switch stays on in the record for the day it is back", async () => {
    given({ v: 1, titles: { own: title(OWN) } });
    m.files.delete(OWN);
    await seeTitle();
    expect(titles()?.own?.on).toBe(true);
  });
});

it("whether there is a title, and its seconds with no margin", async () => {
  expect(hasTitle()).toBe(false);
  const item = { id: "7", kind: "hook_title", anchors: { start: 0, end: 3 }, params: { kind: "hook_title", params: { accent: 0 } }, confidence: null };
  const shown = { plan: { source: { kind: "model" }, items: [item] }, planKept: ["7"] } as never;
  expect(hasTitle({ ...useClipStore.getState(), ...(shown as object) })).toBe(true);
  expect(hasTitle({ ...useClipStore.getState(), ...(shown as object), edit: { ...useClipStore.getState().edit, event_overrides: { 7: false } } } as never)).toBe(false);
  expect((await titleAskOf(CLIP, "own", 0))?.spans).toEqual([{ part: 0, fromUs: 0, toUs: 2_000_000 }]);
});
