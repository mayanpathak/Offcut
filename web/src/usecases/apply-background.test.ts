// "Apply" (v6.11implementation D-1173, D-1178, D-1182, D-1209, §6.9, §10.6): every ending, with the record and the files
// it leaves. The record's own code is the real one, over a store, folders and locks in memory; the worker and the frame
// that closes the short (`one-heavy-thing.test.ts`) are stand-ins.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo, PartFile } from "../gen/domain";
import type { BackgroundRecord, RoomRecord } from "../persistence/room-files";
import type { BakeAsk, BakeFailure, BakeProgress, BakeResult, CutFiles, Cutter, Place } from "../workers/bake/bake-protocol";

type Ask = Extract<BakeAsk, { job: "apply" }>;
type Bake = { ask: Ask; progress: (progress: BakeProgress) => void; cut: (cut: CutFiles) => Promise<boolean>; end: (result: BakeResult | { failed: BakeFailure }) => void };
type Stood = {
  rows: Map<string, unknown>;
  files: Set<string>;
  writeFails: DOMException | undefined;
  bakes: Bake[];
  held: "busy" | undefined;
  opened: string;
  free: number | null;
  noWall: boolean;
  keys: unknown[];
  asked: string[];
  walls: string[];
  blames: boolean;
  words: boolean;
};
const m = vi.hoisted<Stood>(() => ({ rows: new Map(), files: new Set(), writeFails: undefined, bakes: [], held: undefined, opened: "open", free: null, noWall: false, keys: [], asked: [], walls: [], blames: false, words: false }));

vi.mock("../config/features", async (original) => {
  const real = await original<typeof import("../config/features")>();
  return {
    ...real,
    FEATURES: Object.defineProperty({ ...real.FEATURES }, "words_behind", { get: () => m.words }),
  };
});

vi.mock("../persistence/db", () => ({
  openDb: () =>
    m.writeFails !== undefined
      ? Promise.reject(m.writeFails)
      : Promise.resolve({
          get: (_: string, key: string) => Promise.resolve(structuredClone(m.rows.get(key))),
          transaction: () => ({
            store: { get: (key: string) => Promise.resolve(structuredClone(m.rows.get(key))), put: (value: unknown, key: string) => Promise.resolve(void m.rows.set(key, structuredClone(value))) },
            done: Promise.resolve(),
          }),
        }),
}));
vi.mock("../persistence/clips-repo", () => ({ get: (key: string) => Promise.resolve(structuredClone((m.rows.get(key) as { value: unknown } | undefined)?.value)) }));
vi.mock("../persistence/opfs", async (original) => ({
  ...(await original<typeof import("../persistence/opfs")>()),
  freeBytes: () => Promise.resolve(m.free),
  list: (dir: string) => Promise.resolve([...new Set([...m.files].filter((path) => path.startsWith(`${dir}/`)).map((path) => path.slice(dir.length + 1).split("/")[0]))]),
  size: (path: string) => Promise.resolve(m.files.has(path) ? 7_500_000 : null),
  remove: (path: string) => {
    [...m.files].filter((file) => file === path || file.startsWith(`${path}/`)).forEach((file) => m.files.delete(file));
    return Promise.resolve();
  },
}));
vi.mock("../persistence/frame-store", () => ({ read: () => Promise.resolve({ keys: m.keys }) }));
vi.mock("../persistence/shorts-repo", () => ({ markPosterStale: (source: string, short: number) => Promise.resolve(void m.asked.push(`poster ${source} ${String(short)}`)) }));
vi.mock("../workers/pool", () => ({ pool: { cancel: (kind: string) => Promise.resolve(void m.asked.push(`cancel ${kind}`)) } }));
vi.mock("./wall-intake", () => ({ listWalls: () => Promise.resolve(m.walls), wallToDraw: (ref: unknown) => Promise.resolve(m.noWall ? null : { picture: ref, area: [] }) }));
vi.mock("./still-background", async (original) => ({
  ...(await original<typeof import("./still-background")>()),
  showStill: (wall: unknown, cutter: string) => Promise.resolve(void m.asked.push(`still ${JSON.stringify(wall)} ${cutter}`)),
  closeStill: () => void m.asked.push("still closed"),
  toolOf: (cutter: string) => ({ url: `/${cutter}`, bytes: 1, sha256: "" }),
  footageOf: () => Promise.resolve({ parts: [{ path: "one" }, { path: "two" }], spans: [], at: (keys: { at: number }[]) => keys.map((key) => ({ part: key.at < 1000 ? 0 : 1, atUs: (key.at % 1000) * 1000, key })) }),
}));
vi.mock("../workers/bake/bake-protocol", () => ({
  runBake: (ask: Ask, o: { signal: AbortSignal; onProgress: Bake["progress"]; onCut: Bake["cut"] }) =>
    new Promise((resolve) => {
      o.signal.addEventListener("abort", () => resolve({ failed: "cancelled" }));
      m.bakes.push({ ask, progress: o.onProgress, cut: (cut) => o.onCut(cut).catch(() => false), end: resolve });
    }),
}));
vi.mock("./one-heavy-thing", () => ({
  heldWhile: async (clipId: ClipId, work: (signal: AbortSignal) => Promise<unknown>) => {
    if (m.held !== undefined) {
      return m.held;
    }
    const { setBake } = await import("../state/background-store");
    const stop = new AbortController();
    setBake({ clipId, stage: "cut", done: 0, total: 0, end: () => stop.abort() });
    const done = await work(stop.signal).finally(() => setBake(null));
    return { done, opened: m.opened };
  },
}));
vi.stubGlobal("navigator", { locks: { request: (_: string, __: object, work: (lock: object) => Promise<unknown>) => work({}) } });

const { panelOf, setPanel, stopBake, titleOf, useBackgroundStore } = await import("../state/background-store");
const { useClipStore } = await import("../state/clip-store");
const { useShortsStore } = await import("../state/shorts-store");
const { applyBackground, changeIt, clockOf, deleteBackground, deleteCut, lookAtRoom, minutesOf, newRoomAgain, ownRoom, roomBytes, shownMinutes, spareCut } = await import("./apply-background");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("a-clip");
const ROOM = `clips/${CLIP}/room`;
const PLACE: Place = { s: 1.25, cx: 960, foot: 1080 };
const INFO = { duration: 60_000, display_width: 1920, display_height: 1080, audio_sample_rate: 48_000, audio_channels: 2, rotation: "r0", orientation: "landscape", video_codec_string: "avc1.640028", audio_codec_string: "mp4a.40.2", is_vfr: false } as unknown as ClipInfo;
const PARTS = [0, 1].map((n) => ({ path: `clips/${CLIP}/parts/${String(n)}.mp4`, covers: { start: n * 30_000, end: (n + 1) * 30_000 }, starts_at: n * 30_000 })) as unknown as PartFile[];
const cutOf = (cutter: Cutter): CutFiles => ({
  cutter,
  parts: [0, 1].map((n) => ({ matte: `${ROOM}/cut-${cutter}/${String(n)}.mp4`, fix: `${ROOM}/cut-${cutter}/${String(n)}.fix`, frames: 900, width: 1920, height: 1080, shift: [[0, 0]] })),
  bytes: 30_000_000,
});
const cutFiles = (cutter: Cutter): string[] => cutOf(cutter).parts.flatMap(({ matte, fix }) => [matte, fix]);
const OLD = "ffeeddccbbaa0099";
const old = (cutter: Cutter = "best"): BackgroundRecord => ({ id: OLD, on: true, wall: { kind: "ready", name: "bright" }, place: PLACE, cutter, clipInfo: INFO, partFiles: PARTS.map((part, n) => ({ ...part, path: `${ROOM}/${OLD}/${String(n)}.mp4` })), sizes: [5, 5], light: [0.1, 0.1, 0.1], bytes: 10 });
const oldFiles = [0, 1].map((n) => `${ROOM}/${OLD}/${String(n)}.mp4`);

const stored = (): RoomRecord | undefined => (m.rows.get(CLIP) as { value: { room?: RoomRecord } } | undefined)?.value.room;
/** The record as it stands before, with its files on the disk. */
function given(room?: RoomRecord): void {
  m.rows.set(CLIP, { schemaVersion: 1, value: { clipId: CLIP, clipInfo: INFO, short: { sourceKey: "s", assembly: {}, partFiles: PARTS }, ...(room === undefined ? {} : { room }) } });
  Object.values(room?.cuts ?? {}).forEach(({ cutter }) => cutFiles(cutter).forEach((path) => m.files.add(path)));
  room?.background?.partFiles.forEach(({ path }) => m.files.add(path));
}
const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};
/** "Apply" pressed, up to the worker's start. */
async function press(): Promise<{ end: Promise<string>; bake: Bake }> {
  const end = applyBackground();
  await settle();
  return { end, bake: m.bakes.at(-1) as Bake };
}
/** The worker's cut is whole and told. */
function cutDone({ ask, cut }: Bake): Promise<boolean> {
  cutFiles(ask.cutter).forEach((path) => m.files.add(path));
  return cut(cutOf(ask.cutter));
}
/** The worker's files are whole. */
function made({ ask, end }: Bake): string[] {
  const paths = [0, 1].map((n) => `${ask.into}/${String(n)}.mp4`);
  paths.forEach((path) => m.files.add(path));
  end({ job: "apply", cut: ask.cut ?? cutOf(ask.cutter), paths, sizes: [7, 8], codec: "avc1.640032", bytes: 15, light: [0.2, 0.2, 0.2] });
  return paths;
}

beforeEach(() => {
  Object.assign(m, { rows: new Map(), files: new Set(), writeFails: undefined, bakes: [], held: undefined, opened: "open", free: null, noWall: false, keys: [], asked: [], walls: [], blames: false, words: false });
  useBackgroundStore.setState({ bake: null, panel: null, paces: { best: { ms: 100, whole: false }, compose: { ms: 40, whole: false } } });
  useClipStore.setState({ clipId: CLIP, clipInfo: INFO });
  useShortsStore.setState({ rows: [{ clipId: CLIP, sourceId: "s1", shortId: 3 }] as never });
  setPanel(CLIP, { place: PLACE, still: { picture: { close: () => undefined } as unknown as ImageBitmap, wall: { kind: "ready", name: "shelf" }, cutter: "best", light: [0.3, 0.2, 0.1], facts: [], cutMs: 100, composeMs: 40, frames: 1800 } });
  given();
});

describe("a background that is made", () => {
  it("the worker is asked with the panel's wall, place and light, whole parts and the camera's cuts", async () => {
    m.keys = [{ at: 0, cut: true }, { at: 500, cut: false }, { at: 1500, cut: true }];
    const { end, bake } = await press();
    expect(bake.ask).toMatchObject({ job: "apply", tool: { url: "/best" }, parts: [{ path: "one" }, { path: "two" }], cuts: [[0], [500_000]], cutter: "best", wall: { picture: { kind: "ready", name: "shelf" } }, place: PLACE, light: [0.3, 0.2, 0.1], intoCut: `${ROOM}/cut-best` });
    expect(bake.ask).not.toHaveProperty("cut");
    expect(m.asked).toEqual(["still closed"]);
    stopBake();
    await end;
  });

  // P601 (D-1204, 4A-11): the title goes behind the person by itself.
  describe("with an opening title", () => {
    const OVER = { path: "x/title.bin", spans: [{ part: 0, fromUs: 0, toUs: 9 }], grid: { w: 1, h: 1, at: [] } };
    beforeEach(() => {
      m.words = true;
      const item = { id: "7", kind: "hook_title", anchors: { start: 0, end: 3 }, params: { kind: "hook_title", params: { accent: 0 } }, confidence: null };
      const parts = { source_duration: 60_000, parts: PARTS.map(({ covers }) => ({ src: covers, role: "body" })) };
      m.rows.set(CLIP, { schemaVersion: 1, value: { clipId: CLIP, clipInfo: INFO, short: { sourceKey: "s", assembly: parts, partFiles: PARTS } } });
      useClipStore.setState({ plan: { source: { kind: "model" }, items: [item] }, planKept: ["7"], timeMap: { segments: [{ kind: "source", src: { start: 0, end: 60_000 } }] } } as never);
    });
    const withTitle = ({ ask, end }: Bake, title: unknown): void => end({ job: "apply", cut: ask.cut ?? cutOf(ask.cutter), paths: [0, 1].map((n) => `${ask.into}/${String(n)}.mp4`), sizes: [7, 8], codec: "avc1.640032", bytes: 15, light: [0.2, 0.2, 0.2], title } as never);

    it("its cutouts are asked for, for 1.5 s more than it shows, and its switch is on", async () => {
      const { end, bake } = await press();
      expect(bake.ask.title?.spans).toEqual([{ part: 0, fromUs: 0, toUs: 3_500_000 }]);
      bake.progress({ stage: "compose", done: 1800, total: 1800 });
      bake.progress({ stage: "title", done: 3, total: 105 });
      // Not whole yet: it can still be cancelled.
      const { bake: runs } = useBackgroundStore.getState();
      expect((runs?.done ?? 0) / (runs?.total ?? 1)).toBeCloseTo(0.99);
      withTitle(bake, OVER);
      await expect(end).resolves.toBe("done");
      expect(stored()?.titles).toEqual({ background: { on: true, ...OVER } });
    });

    it("that come to nothing leave the background whole, and it is said why", async () => {
      const { end, bake } = await press();
      withTitle(bake, { none: "too_big" });
      await expect(end).resolves.toBe("done");
      expect([stored()?.titles, stored()?.background?.on, titleOf(CLIP).ended]).toEqual([undefined, true, "too_big"]);
    });

    it("switched off before, or no title there: not asked for", async () => {
      const row = m.rows.get(CLIP) as { value: { room?: RoomRecord } };
      row.value.room = { v: 1, titles: { background: { on: false, ...OVER, path: `${ROOM}/${OLD}/title.bin` } } };
      const off = await press();
      expect(off.bake.ask).not.toHaveProperty("title");
      stopBake();
      await off.end;
      delete row.value.room;
      useClipStore.setState({ plan: { source: { kind: "model" }, items: [] } } as never);
      const none = await press();
      expect(none.bake.ask).not.toHaveProperty("title");
      stopBake();
      await none.end;
    });
  });

  it("the cut is in the record at once, the background at the end; what it replaced goes, the other cutter's cut too", async () => {
    given({ v: 1, cuts: { fast: cutOf("fast") }, background: old("fast") });
    const { end, bake } = await press();
    await expect(cutDone(bake)).resolves.toBe(true);
    expect(Object.keys(stored()?.cuts ?? {}).sort()).toEqual(["best", "fast"]);
    expect(stored()?.background?.id).toBe(OLD);
    const paths = made(bake);
    await expect(end).resolves.toBe("done");
    expect(stored()?.background).toMatchObject({ on: true, wall: { kind: "ready", name: "shelf" }, place: PLACE, cutter: "best", sizes: [7, 8], bytes: 15, light: [0.2, 0.2, 0.2], clipInfo: { display_width: 1088, display_height: 1920, video_codec_string: "avc1.640032" } });
    expect(stored()?.background?.partFiles).toEqual(PARTS.map((part, n) => ({ ...part, path: paths[n] })));
    expect(Object.keys(stored()?.cuts ?? {})).toEqual(["best"]);
    expect([...m.files].sort()).toEqual([...paths, ...cutFiles("best")].sort());
    expect(m.asked).toContain("poster s1 3");
    expect(panelOf(CLIP)).toMatchObject({ applied: "done", room: { background: { cutter: "best" } } });
  });

  it("a stored cut is handed over, and only the drawing's time is said", async () => {
    given({ v: 1, cuts: { best: cutOf("best") } });
    const { end, bake } = await press();
    expect(bake.ask.cut).toEqual(cutOf("best"));
    bake.progress({ stage: "compose", done: 0, total: 1800 });
    // 1800 pictures of 40 ms.
    expect(useBackgroundStore.getState().bake).toMatchObject({ stage: "compose", leftMs: 2 * 60_000, done: 0 });
    made(bake);
    await expect(end).resolves.toBe("done");
  });

  it("the pass over the faces is stopped again at the first picture, once (4C-7)", async () => {
    const { end, bake } = await press();
    bake.progress({ stage: "download", done: 4, total: 9 });
    bake.progress({ stage: "cut", done: 0, total: 1800 });
    expect(m.asked).not.toContain("cancel vision");
    bake.progress({ stage: "cut", done: 1, total: 1800 });
    bake.progress({ stage: "cut", done: 2, total: 1800 });
    expect(m.asked.filter((what) => what === "cancel vision")).toHaveLength(1);
    stopBake();
    await end;
  });

  it("another tab has the short at the end: made, told, and nothing of the old room is deleted", async () => {
    given({ v: 1, cuts: { best: cutOf("best") }, background: old() });
    m.opened = "held";
    const { end, bake } = await press();
    made(bake);
    await expect(end).resolves.toBe("held_elsewhere");
    expect(stored()?.background?.id).not.toBe(OLD);
    expect(oldFiles.every((path) => m.files.has(path))).toBe(true);
  });
});

describe("a background that is not made: the room it had", () => {
  it.each(["with none", "with one"])("cancelled while the person is cut out, %s", async (which) => {
    const before = which === "with one" ? { v: 1 as const, cuts: { fast: cutOf("fast") }, background: old("fast") } : undefined;
    given(before);
    const files = new Set(m.files);
    const { end, bake } = await press();
    m.files.add(`${ROOM}/cut-best/0.mp4`);
    bake.progress({ stage: "cut", done: 40, total: 1800 });
    stopBake();
    await expect(end).resolves.toBe("cancelled");
    expect(stored()).toEqual(before);
    expect(m.files).toEqual(files);
  });

  it("cancelled in the drawing: the cut is there, the next one runs no model, and \"Delete the cut-out\" removes it", async () => {
    const first = await press();
    await cutDone(first.bake);
    m.files.add(`${first.bake.ask.into}/0.mp4`);
    stopBake();
    await expect(first.end).resolves.toBe("cancelled");
    expect(stored()).toEqual({ v: 1, cuts: { best: cutOf("best") } });
    expect([...m.files].sort()).toEqual(cutFiles("best").sort());
    expect(spareCut(panelOf(CLIP).room)).toEqual(cutOf("best"));

    const next = await press();
    expect(next.bake.ask.cut).toEqual(cutOf("best"));
    stopBake();
    await next.end;

    await deleteCut();
    expect(stored()).toBeUndefined();
    expect(m.files.size).toBe(0);
    expect(spareCut(panelOf(CLIP).room)).toBeUndefined();
  });

  it("another cutter's finished cut removes the one that nothing uses", async () => {
    given({ v: 1, cuts: { fast: cutOf("fast") } });
    const { end, bake } = await press();
    await cutDone(bake);
    stopBake();
    await end;
    expect(Object.keys(stored()?.cuts ?? {})).toEqual(["best"]);
    expect([...m.files].sort()).toEqual(cutFiles("best").sort());
  });

  it.each<BakeFailure>(["no_gpu", "weights", "gpu_lost", "decode", "encode", "failed"])("the worker says %s: a cut that was whole stays", async (why) => {
    given({ v: 1, cuts: { fast: cutOf("fast") }, background: old("fast") });
    const { end, bake } = await press();
    await cutDone(bake);
    bake.end({ failed: why });
    await expect(end).resolves.toBe(why);
    expect(stored()?.background?.id).toBe(OLD);
    expect(Object.keys(stored()?.cuts ?? {}).sort()).toEqual(["best", "fast"]);
    expect([...m.files].sort()).toEqual([...oldFiles, ...cutFiles("best"), ...cutFiles("fast")].sort());
    expect(panelOf(CLIP).applied).toBe(why);
  });

  it("the disk runs full in the middle: no cut is kept but the one that the old room uses", async () => {
    given({ v: 1, cuts: { fast: cutOf("fast") }, background: old("fast") });
    const { end, bake } = await press();
    await cutDone(bake);
    bake.end({ failed: "no_room" });
    await expect(end).resolves.toBe("no_space");
    expect(stored()).toEqual({ v: 1, cuts: { fast: cutOf("fast") }, background: old("fast") });
    expect([...m.files].sort()).toEqual([...oldFiles, ...cutFiles("fast")].sort());
  });

  it("the record cannot be written at the end: the new files go", async () => {
    const { end, bake } = await press();
    m.writeFails = new DOMException("", "QuotaExceededError");
    made(bake);
    await expect(end).resolves.toBe("no_space");
    expect(m.files.size).toBe(0);
  });

  it("the short was removed in another tab: the new files go, and it is said", async () => {
    const { end, bake } = await press();
    await cutDone(bake);
    m.rows.clear();
    made(bake);
    await expect(end).resolves.toBe("record_gone");
    expect(m.files.size).toBe(0);
  });
});

describe("a background that is not begun", () => {
  it("the short is busy", async () => {
    m.held = "busy";
    await expect(applyBackground()).resolves.toBe("busy");
    expect(panelOf(CLIP).applied).toBe("busy");
    expect(m.bakes).toHaveLength(0);
  });

  it("too little free space: with the number; with a stored cut less is asked for", async () => {
    // 60 s at 16 and 4 Mb a second, and a third more.
    m.free = 194_000_000;
    await expect(applyBackground()).resolves.toBe("no_room");
    expect(panelOf(CLIP)).toMatchObject({ applied: "no_room", needsMb: 195 });
    expect(m.bakes).toHaveLength(0);
    given({ v: 1, cuts: { best: cutOf("best") } });
    const { end } = await press();
    expect(m.bakes).toHaveLength(1);
    stopBake();
    await end;
    expect(panelOf(CLIP).needsMb).toBeUndefined();
  });

  it("the wall's picture is gone; there is no still; there is no record", async () => {
    m.noWall = true;
    await expect(applyBackground()).resolves.toBe("wall");
    m.noWall = false;
    m.rows.clear();
    await expect(applyBackground()).resolves.toBe("record_gone");
    useBackgroundStore.setState({ panel: null });
    await expect(applyBackground()).resolves.toBe("failed");
    expect(m.bakes).toHaveLength(0);
  });
});

describe("a kept cut that is not whole any more", () => {
  it("one of its files is gone: the person is cut out again", async () => {
    given({ v: 1, cuts: { best: cutOf("best"), fast: cutOf("fast") } });
    m.files.delete(`${ROOM}/cut-best/1.fix`);
    const { end, bake } = await press();
    expect(bake.ask).not.toHaveProperty("cut");
    expect(Object.keys(stored()?.cuts ?? {})).toEqual(["fast"]);
    stopBake();
    await end;
  });

  it.each<[BakeFailure, boolean]>([["decode", false], ["failed", true], ["gpu_lost", true], ["encode", true]])("it was there, and the drawing ended with %s: kept %s", async (why, isKept) => {
    given({ v: 1, cuts: { best: cutOf("best") } });
    const { end, bake } = await press();
    bake.end({ failed: why });
    await expect(end).resolves.toBe(why);
    expect(stored()?.cuts?.best !== undefined).toBe(isKept);
    expect(m.files.size).toBe(isKept ? 4 : 0);
  });
});

describe("the own room, and the new one again", () => {
  const whole = (): RoomRecord => ({ v: 1, cuts: { best: cutOf("best") }, background: old(), titles: { own: { on: true, path: `${ROOM}/title-1/title.bin`, spans: [], grid: { w: 1, h: 1, at: [] } }, background: { on: true, path: `${ROOM}/${OLD}/title.bin`, spans: [], grid: { w: 1, h: 1, at: [] } } } });
  const titles = [`${ROOM}/title-1/title.bin`, `${ROOM}/${OLD}/title.bin`];
  beforeEach(() => {
    given(whole());
    titles.forEach((path) => m.files.add(path));
  });

  it("one click each way: the record alone changes, no worker runs, the list's picture is old", async () => {
    const files = new Set(m.files);
    await ownRoom();
    expect(stored()).toEqual({ ...whole(), background: { ...old(), on: false } });
    expect(panelOf(CLIP).room?.background?.on).toBe(false);
    await newRoomAgain();
    expect(stored()).toEqual(whole());
    expect(m.files).toEqual(files);
    expect(m.bakes).toHaveLength(0);
    expect(m.asked.filter((what) => what.startsWith("poster"))).toHaveLength(2);
  });

  it("while the short is busy nothing changes, and it is said", async () => {
    m.held = "busy";
    await ownRoom();
    expect(stored()).toEqual(whole());
    expect(panelOf(CLIP).applied).toBe("busy");
  });

  it("deleted: the own room first; its cuts and its title go, the own room's title stays", async () => {
    expect(roomBytes(whole())).toBe(30_000_010);
    await deleteBackground();
    expect(stored()).toEqual({ v: 1, titles: { own: whole().titles?.own } });
    expect([...m.files]).toEqual([titles[0]]);
    expect(panelOf(CLIP).room?.background).toBeUndefined();
  });

  it.each(["failed", "held", "another"])("the short did not open on the recording (%s): nothing is deleted", async (opened) => {
    m.opened = opened;
    const files = new Set(m.files);
    await deleteBackground();
    expect(stored()?.background).toEqual({ ...old(), on: false });
    expect(m.files).toEqual(files);
  });

  it("\"Change it\": its wall, place and cutter, and the still; a wall that was removed: another is asked for", async () => {
    await changeIt();
    expect(panelOf(CLIP)).toMatchObject({ wall: old().wall, place: old().place, cutter: "best" });
    expect(m.asked).toContain('still {"kind":"ready","name":"bright"} best');
    m.asked = [];
    given({ ...whole(), background: { ...old(), wall: { kind: "own", sha16: "00000000000000aa" } } });
    await changeIt();
    expect(panelOf(CLIP).wall).toBeNull();
    expect(m.asked.some((what) => what.startsWith("still {"))).toBe(false);
    m.walls = ["00000000000000aa"];
    await changeIt();
    expect(panelOf(CLIP).wall).toEqual({ kind: "own", sha16: "00000000000000aa" });
  });

  it("a panel that has not been used begins with the room there is; one that has keeps its own wishes", async () => {
    await lookAtRoom(CLIP);
    expect(panelOf(CLIP).wall).toEqual({ kind: "ready", name: "shelf" });
    useBackgroundStore.setState({ panel: null });
    await lookAtRoom(CLIP);
    expect(panelOf(CLIP)).toMatchObject({ wall: old().wall, place: PLACE });
  });
});

describe("the time that is said (D-1182)", () => {
  it("is in whole minutes, one at least, and does not go up and down in turns", () => {
    expect([0, 59_000, 60_001, 185_000].map(minutesOf)).toEqual([1, 1, 2, 4]);
    const left = [240_000, 236_000, 241_000, 179_000, 181_000, 185_000, 212_000, 150_000];
    let before: number | undefined;
    expect(left.map((ms) => (before = shownMinutes(before, ms)))).toEqual([4, 4, 4, 3, 3, 3, 4, 3]);
  });

  it("begins with the still's numbers and goes on with this run's own; the bar never goes back", () => {
    let now = 0;
    const clock = clockOf({ cut: 100, compose: 40 }, () => now);
    expect(clock({ stage: "cut", done: 0, total: 1000 })).toEqual({ done: 0, total: 140_000, leftMs: 140_000 });
    // Twice as slow as the still said.
    now = 100_000;
    expect(clock({ stage: "cut", done: 500, total: 1000 })).toEqual({ done: 50_000, total: 140_000, leftMs: 140_000 });
    now = 200_000;
    expect(clock({ stage: "cut", done: 1000, total: 1000 })).toMatchObject({ done: 100_000, leftMs: 40_000 });
    expect(clock({ stage: "compose", done: 0, total: 1000 })).toMatchObject({ done: 100_000, leftMs: 40_000 });
    now = 230_000;
    expect(clock({ stage: "compose", done: 500, total: 1000 })).toMatchObject({ done: 120_000, leftMs: 30_000 });
    expect(clock({ stage: "compose", done: 1000, total: 1000 })).toMatchObject({ done: 140_000, total: 140_000, leftMs: 0 });
  });

  it("a step that was done whole says what a picture takes here; one that was not says nothing (P589)", async () => {
    const { bake, end } = await press();
    bake.progress({ stage: "cut", done: 0, total: 100 });
    await settle();
    bake.progress({ stage: "cut", done: 100, total: 100 });
    bake.progress({ stage: "compose", done: 0, total: 100 });
    bake.progress({ stage: "compose", done: 90, total: 100 });
    const { paces } = useBackgroundStore.getState();
    expect(paces.best?.whole).toBe(true);
    expect(paces.best?.ms).toBeGreaterThan(0);
    expect(paces.compose).toEqual({ ms: 40, whole: false });
    bake.end({ failed: "cancelled" });
    await end;
  });

  it("without a number for the cut nothing is said until enough pictures are done", () => {
    let now = 0;
    const clock = clockOf({ compose: 40 }, () => now);
    expect(clock({ stage: "cut", done: 0, total: 1000 })).not.toHaveProperty("leftMs");
    now = 10_000;
    expect(clock({ stage: "cut", done: 100, total: 1000 })).toMatchObject({ leftMs: 130_000 });
  });
});
