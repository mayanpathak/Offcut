// V6.11 (P578; §6.5, D-1212): what a session opens: the original, or the finished files of the new background.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo, EditState } from "../gen/domain";
import { cacheKey, type CacheInputs, canonicalJson } from "../persistence/render-cache-repo";
import type { BackgroundRecord } from "../persistence/room-files";
import { backgroundedEdit, broke, setBake, undecoded, useBackgroundStore } from "../state/background-store";
import { setToken, useEntitlementStore } from "../state/entitlement-store";
import { useExportStore } from "../state/export-store";
import { useShortsStore } from "../state/shorts-store";

type Held = { token: string | undefined; asks: number; answer: () => Promise<unknown>; flag: boolean; words: boolean; room: unknown; record: unknown; sizes: Record<string, number | undefined>; swept: string };
const m = vi.hoisted((): Held => ({ token: undefined, asks: 0, answer: () => Promise.resolve({ ok: false }), flag: true, words: false, room: undefined, record: undefined, sizes: {}, swept: "swept" }));
vi.mock("../config/features", () => ({
  FEATURES: {
    get new_background() {
      return m.flag;
    },
    get words_behind() {
      return m.words;
    },
  },
}));
vi.mock("../persistence/room-files", () => ({ readRoom: () => Promise.resolve(m.room), sweepRoom: () => Promise.resolve(m.swept) }));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve(m.record) }));
vi.mock("../persistence/entitlement-repo", () => ({
  get: () => Promise.resolve(m.token === undefined ? undefined : { token: m.token, storedAt: 0 }),
  put: (token: string) => {
    m.token = token;
    return Promise.resolve();
  },
}));
vi.mock("../net/api-client", () => ({
  getEntitlement: () => {
    m.asks += 1;
    return m.answer();
  },
}));
vi.mock("../persistence/opfs", () => ({
  size: (path: string) => Promise.resolve(m.sizes[path] ?? null),
  paths: { clipSource: (id: string) => `clips/${id}/source` },
}));
const { drawnMedia, titleAgain } = await import("./drawn-media");
// The one door of every scene and every export's key (`start-export.ts`): the key is made through it here too.
const { drawnEdit } = await import("./look-defaults");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("a-clip");
const INFO = { duration: 14_000, display_width: 1920, display_height: 1080 } as unknown as ClipInfo;
const FINISHED = { duration: 14_000, display_width: 1088, display_height: 1920 };
const ID = "00112233445566ff";
const ASSEMBLY = { source_duration: 60_000, parts: [{ src: { start: 40_000, end: 48_000 }, role: "hook" }, { src: { start: 8_000, end: 14_000 }, role: "body" }] };
const PARTS = [0, 1].map((n) => ({ path: `clips/a-clip/room/${ID}/${String(n)}.mp4`, starts_at: n * 100, covers: { start: n * 100, end: n * 100 + 50 } }));
const PLACE = { s: 1.5, cx: 960, foot: 1080 };
const background = (more: Partial<BackgroundRecord> = {}) => ({ id: ID, on: true, place: PLACE, clipInfo: FINISHED, partFiles: PARTS, sizes: [700, 900], ...more });
const shown = () => useBackgroundStore.getState().shown;
const BAKED = { clipInfo: FINISHED, media: { assembly: ASSEMBLY, partFiles: PARTS }, place: PLACE, source: { w: 1920, h: 1080 } };

/** A token's text, as the page reads it: its claims, and a signature that only the worker asks for. */
const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);
const token = (plan: "creator" | "free", { exp = 7 * DAY, period = 30 * DAY } = {}): string =>
  `${btoa(JSON.stringify({ v: 1, sub: "someone", plan, free_exports_remaining: 3, period_end: now() + period, iat: now() - DAY, exp: now() + exp }))}.signature`;

beforeEach(() => {
  m.token = token("creator");
  m.asks = 0;
  m.answer = () => Promise.resolve({ ok: false });
  setToken(null);
  useBackgroundStore.setState({ bake: null, shown: null, broken: new Set() });
  m.flag = true;
  m.words = false;
  m.room = { v: 1, background: background() };
  m.record = { short: { assembly: ASSEMBLY, partFiles: [] } };
  m.sizes = { [PARTS[0]?.path ?? ""]: 700, [PARTS[1]?.path ?? ""]: 900 };
});

// P600c (D-1203): whose cutouts the title behind the person has: those of the room that is really opened.
describe("the title behind the person", () => {
  const cut = (name: string) => ({ path: `clips/a-clip/room/${name}/title.bin`, spans: [{ part: 0, fromUs: 0, toUs: 9 }], grid: { w: 1, h: 1, at: [] } });
  const titles = (own = true, over = true) => ({ own: { on: own, ...cut("title-1") }, background: { on: over, ...cut(ID) } });
  beforeEach(() => {
    m.words = true;
    m.room = { v: 1, background: background(), titles: titles() };
  });

  it("with the new background its own; with the own room the own room's", async () => {
    await drawnMedia(CLIP, INFO);
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, behind: cut(ID) });
    m.room = { v: 1, background: background({ on: false }), titles: titles() };
    await drawnMedia(CLIP, INFO);
    expect(shown()).toEqual({ clipId: CLIP, background: null, behind: cut("title-1") });
    // The background's file is gone: the original opens, and so do the original's.
    m.room = { v: 1, background: background(), titles: titles() };
    m.sizes = {};
    await drawnMedia(CLIP, INFO);
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, owed: "gone", behind: cut("title-1") });
  });

  it("none on Free, none that is switched off, none with its flag off, and no plan is asked for without one", async () => {
    const owed = async (): Promise<boolean> => {
      await drawnMedia(CLIP, INFO);
      return shown()?.titleOwed === true;
    };
    m.token = token("free");
    m.room = { v: 1, titles: titles() };
    // P601: it is told, so that an export with Creator again opens the short anew.
    expect(await owed()).toBe(true);
    m.room = { v: 1, titles: titles(false) };
    expect(await owed()).toBe(false);
    m.room = { v: 1, background: background(), titles: titles() };
    const without = async (): Promise<boolean> => {
      await drawnMedia(CLIP, INFO);
      return !("behind" in (shown() ?? {}));
    };
    m.token = token("free");
    expect(await without()).toBe(true);
    m.room = { v: 1, titles: titles() };
    expect(await without()).toBe(true);
    m.token = token("creator");
    m.room = { v: 1, background: background(), titles: titles(true, false) };
    expect(await without()).toBe(true);
    m.room = { v: 1, titles: titles(false, true) };
    m.token = token("creator", { exp: -9 });
    expect([await without(), m.asks]).toEqual([true, 0]);
    m.words = false;
    m.token = token("creator");
    m.room = { v: 1, background: background(), titles: titles() };
    expect(await without()).toBe(true);
  });

  // P601: the switch, while the short stays open.
  it("is read again for the room that is on the screen, and nothing else of what is shown changes", async () => {
    await drawnMedia(CLIP, INFO);
    m.room = { v: 1, background: background(), titles: titles(true, false) };
    await titleAgain(CLIP);
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID } });
    m.room = { v: 1, background: background(), titles: titles() };
    await titleAgain(CLIP);
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, behind: cut(ID) });
    useBackgroundStore.setState({ shown: { clipId: CLIP, background: { id: ID }, owed: "gone" } });
    await titleAgain(CLIP);
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, owed: "gone", behind: cut("title-1") });
  });

  it("is in the edit and in a Creator's key; on Free it is no other key", async () => {
    const plain = { style: "clean" } as unknown as EditState;
    const key = (edit: EditState, profileKind: string) => cacheKey({ edit, profileKind } as unknown as CacheInputs);
    m.room = { v: 1, titles: titles() };
    await drawnMedia(CLIP, INFO);
    const drawn = backgroundedEdit(plain);
    expect(drawn).toEqual({ ...plain, behind: cut("title-1") });
    expect(await key(drawn, "creator")).not.toBe(await key(plain, "creator"));
    expect(await key(drawn, "free")).toBe(await key(plain, "free"));
  });
});

describe("drawnMedia", () => {
  it("a short with a background that is on and whole opens its files", async () => {
    expect(await drawnMedia(CLIP, INFO)).toEqual({ baked: BAKED });
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID } });
  });

  it("a clip that was dropped in opens as one part, the whole of it", async () => {
    m.record = {};
    const { baked } = await drawnMedia(CLIP, INFO);
    expect(baked?.media.assembly).toEqual({ source_duration: 14_000, parts: [{ src: { start: 0, end: 14_000 }, role: "whole" }] });
  });

  it.each([
    ["nothing was ever made", undefined],
    ["only a cut is there", { v: 1, cuts: {} }],
    ["it is switched off", { v: 1, background: background({ on: false }) }],
  ])("%s: the original, and nothing is owed", async (_what, room) => {
    m.room = room;
    expect(await drawnMedia(CLIP, INFO)).toEqual({});
    expect(shown()).toEqual({ clipId: CLIP, background: null });
  });

  it("with the flag off, the original, whatever the record holds", async () => {
    m.flag = false;
    expect(await drawnMedia(CLIP, INFO)).toEqual({});
    expect(shown()).toEqual({ clipId: CLIP, background: null });
  });

  it.each([
    ["gone", undefined],
    ["cut short", 899],
    ["empty", 0],
  ])("a file that is %s: the original, the background's id kept, and it is owed", async (_what, size) => {
    m.sizes[PARTS[1]?.path ?? ""] = size;
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "gone" });
    // D-1176: the id stays in what is shown, so that no saved copy is handed over in its place.
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, owed: "gone" });
  });

  it("an id that failed once opens the original until a new one is made", async () => {
    await drawnMedia(CLIP, INFO);
    broke(ID);
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, owed: "gone" });
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "gone" });
    m.room = { v: 1, background: background({ id: "ffeeddccbbaa0099" }) };
    expect(await drawnMedia(CLIP, INFO)).toEqual({ baked: BAKED });
  });

  it("a picture that cannot be decoded while it is open is a failure of its file; any other failure is not", async () => {
    await drawnMedia(CLIP, INFO);
    undecoded({ code: "E_GPU_LOST", stage: "preview", retryable: true });
    undecoded(undefined);
    expect(await drawnMedia(CLIP, INFO)).toEqual({ baked: BAKED });
    undecoded({ code: "E_DECODE_VIDEO", stage: "preview", retryable: true });
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "gone" });
  });

  // P591: a batch goes on at once and forgets the failure at its end, so it is heard in the moment it comes.
  it("an export that fails on a picture says the same of the file that is open then, and of no other", async () => {
    const fails = (code: string) => {
      useExportStore.setState({ status: "failed", failure: { code, stage: "export", retryable: true } as never });
      useExportStore.setState(useExportStore.getInitialState(), true);
    };
    await drawnMedia(CLIP, INFO);
    await drawnMedia(CLIP, INFO);
    fails("E_ENCODE");
    expect(useBackgroundStore.getState().broken.size).toBe(0);
    fails("E_DECODE_VIDEO");
    expect([...useBackgroundStore.getState().broken]).toEqual([ID]);
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "gone" });
    // The next short of the batch has its own room: a failure there is the recording's.
    m.room = undefined;
    useBackgroundStore.setState({ broken: new Set() });
    await drawnMedia(clipOf("next"), INFO);
    fails("E_DECODE_VIDEO");
    expect(useBackgroundStore.getState().broken.size).toBe(0);
  });

  it("the original's own damage says nothing about a background", async () => {
    m.room = undefined;
    await drawnMedia(CLIP, INFO);
    undecoded({ code: "E_DECODE_VIDEO", stage: "preview", retryable: true });
    expect(useBackgroundStore.getState().broken.size).toBe(0);
  });
});

describe("whose plan it takes (D-1177)", () => {
  const renewed = (plan: "creator" | "free") => () => Promise.resolve({ ok: true, data: { entitlement_token: token(plan) } });

  afterEach(() => {
    vi.useRealTimers();
    useShortsStore.setState({ exporting: null });
  });

  it.each([
    ["Free", () => token("free")],
    ["nobody signed in", () => undefined],
    ["a token that cannot be read", () => "nothing.at all"],
  ])("%s: the own room, and the new one is owed; nobody is asked", async (_what, held) => {
    m.token = held();
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "plan" });
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, owed: "plan" });
    expect(m.asks).toBe(0);
  });

  // B3-5: the worker asks for both ends; a page that looked at `exp` alone would open what cannot be exported.
  it.each([
    ["has run out", { exp: -60 }],
    ["is of a month that is over", { period: -60 }],
  ])("a Creator token that %s is renewed first, and kept", async (_what, ends) => {
    m.token = token("creator", ends);
    m.answer = renewed("creator");
    expect(await drawnMedia(CLIP, INFO)).toEqual({ baked: BAKED });
    expect(m.asks).toBe(1);
    expect(useEntitlementStore.getState().token).toBe(m.token);
  });

  it.each([
    ["the answer is Free", renewed("free")],
    ["there is no answer", () => Promise.resolve({ ok: false })],
    ["the connection breaks", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("a token that has run out, and %s: owed", async (_what, answer) => {
    m.token = token("creator", { exp: -60 });
    m.answer = answer;
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "plan" });
  });

  it("a short opened by hand waits two seconds for the answer, one of a running batch as long as it takes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    m.token = token("creator", { exp: -60 });
    m.answer = () => new Promise((answer) => setTimeout(() => void renewed("creator")().then(answer), 9_000));
    const byHand = drawnMedia(CLIP, INFO);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await byHand).toEqual({ owed: "plan" });

    m.token = token("creator", { exp: -60 });
    useShortsStore.setState({ exporting: { phase: "running" } } as never);
    const inBatch = drawnMedia(CLIP, INFO);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(await inBatch).toEqual({ baked: BAKED });
  });

  it("without a background nobody's plan is looked at", async () => {
    m.room = undefined;
    m.token = token("creator", { exp: -60 });
    await drawnMedia(CLIP, INFO);
    expect(m.asks).toBe(0);
  });
});

// A copy that is saved is handed over before the worker is asked, so the key itself must know the room.
describe("the export's key (D-1176)", () => {
  const EDIT = { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0 } as unknown as EditState;
  const inputs = (kind: "creator" | "free"): CacheInputs =>
    ({ sourceHashPrefix: "abc", transcript: {}, events: [], edit: drawnEdit(EDIT), plan: {}, timeMap: {}, theme: "default", musicId: null, profileKind: kind, rendererVersion: "test" }) as unknown as CacheInputs;
  const opened = async (room: unknown, kind: "creator" | "free" = "creator"): Promise<string> => {
    m.room = room;
    await drawnMedia(CLIP, INFO);
    return cacheKey(inputs(kind));
  };
  const on = (id: string) => ({ v: 1, background: background({ id }) });

  // 4H-1, the silent one: nothing else would say that this video shows the old room.
  it("a copy of the own room is saved; then a background is made and its file is gone: that copy is not handed over", async () => {
    const saved = new Map([[await opened(undefined), "the own room"]]);
    m.sizes = {};
    const key = await opened(on(ID));
    expect(shown()?.owed).toBe("gone");
    expect(saved.get(key)).toBeUndefined();
  });

  it("two backgrounds, two keys, each another than the own room's; back to the own room is its key again", async () => {
    const keys = [await opened(undefined), await opened(on(ID)), await opened(on("ffeeddccbbaa0099"))];
    expect(new Set(keys).size).toBe(3);
    expect(await opened({ v: 1, background: background({ on: false }) })).toBe(keys[0]);
  });

  it("on Free every one of them is one key: the file holds the own room", async () => {
    m.token = token("free");
    const keys = [await opened(undefined, "free"), await opened(on(ID), "free"), await opened(on("ffeeddccbbaa0099"), "free")];
    expect(new Set(keys).size).toBe(1);
  });

  it("with nothing on the edit is the same object, and the key's text the one of before", async () => {
    await opened(undefined);
    expect([backgroundedEdit(EDIT), drawnEdit(EDIT)].map((edit) => edit === EDIT)).toEqual([true, true]);
    useBackgroundStore.setState({ shown: null });
    expect([backgroundedEdit(EDIT), drawnEdit(EDIT)].map((edit) => edit === EDIT)).toEqual([true, true]);
    expect(canonicalJson(inputs("creator"))).not.toContain("background");
  });
});

// P585 (B3-7): the worker of a bake that was left still holds the parts for a moment.
describe("while a new background is made", () => {
  it("a clip that is opened waits until that is over; the short of the bake itself, opened again, does not", async () => {
    setBake({ clipId: CLIP, stage: "cut", done: 0, total: 0, end: () => undefined });
    let opened = false;
    const waits = drawnMedia(clipOf("another"), INFO).then(() => {
      opened = true;
    });
    await expect(drawnMedia(CLIP, INFO, true)).resolves.toBeDefined();
    expect(opened).toBe(false);
    setBake(null);
    await waits;
    expect(opened).toBe(true);
  });

  it("what an earlier page left unfinished is swept at an opening, and told for that short; at a reload nothing is", async () => {
    m.swept = "unfinished";
    await drawnMedia(CLIP, INFO, true);
    await Promise.resolve();
    expect(useBackgroundStore.getState().panel).toBeNull();
    await drawnMedia(CLIP, INFO);
    await Promise.resolve();
    expect(useBackgroundStore.getState().panel).toMatchObject({ clipId: CLIP, unfinished: true });
    useBackgroundStore.setState({ panel: null });
    m.swept = "swept";
    await drawnMedia(CLIP, INFO);
    await Promise.resolve();
    expect(useBackgroundStore.getState().panel).toBeNull();
  });
});
