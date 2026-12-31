// @vitest-environment jsdom
// App (docs/app P513, P515 to P517; D-1016, D-1041, D-1070, D-1071): the limits, the choice and what it is bound to, the one
// row with every ending of its making, and the copy made again.
import { beforeEach, describe, expect, it, vi } from "vitest";

import engine from "../../../crates/offcut-types/src/one_video.rs?raw";
import { LIMITS } from "../gen/domain";

const S = "s1" as never;
const did = vi.hoisted(() => ({
  phone: true, log: [] as string[], rows: [] as unknown[], pick: vi.fn(), start: vi.fn(() => Promise.resolve()), same: vi.fn(() => Promise.resolve("continued")),
  after: undefined as (() => void) | undefined, putFails: false, free: null as number | null, bytes: undefined as number | undefined,
}));
const step = (name: string) => { did.log.push(name); did.after?.(); return Promise.resolve(); };
vi.mock("../config/features", async (actual) => { const real = await actual<typeof import("../config/features")>(); return { ...real, FEATURES: { ...real.FEATURES, director: true } }; });
vi.mock("../state/phone-store", async (actual) => ({ ...(await actual<typeof import("../state/phone-store")>()), phoneState: () => ({ phone: did.phone }) }));
vi.mock("../persistence/opfs", async (actual) => ({ ...(await actual<typeof import("../persistence/opfs")>()), freeBytes: () => Promise.resolve(did.free) }));
vi.mock("../persistence/shorts-repo", () => ({
  listBySource: () => Promise.resolve(did.rows),
  removeBySource: () => step("rows removed"),
  put: (row: { state: string }) => (did.putFails ? Promise.reject(new Error("full")) : step(`row ${row.state}`)),
}));
vi.mock("../persistence/sources-repo", () => ({ update: (_: string, change: { stage: string }) => step(`stage ${change.stage}`) }));
vi.mock("../workers/pool", () => ({ WorkerCallError: class extends Error {}, pool: { render: { pickOneVideo: did.pick } } }));
vi.mock("./import-clip", () => ({ newClipId: () => "clip-1" }));
vi.mock("./import-source", () => ({ startSource: did.start, pendingBytes: () => did.bytes }));
vi.mock("./continue-source", () => ({ dropSameFile: did.same }));

import { useShortsStore } from "../state/shorts-store";
import { useSourceStore } from "../state/source-store";
import { goesOnByItself, makeWish, restoreWish, savedWish } from "../state/wish-store";
import { bindChoice, canBeOneVideo, chooseOneVideo, copyAgain, directOneVideo, isOneVideo, ONE_VIDEO_KEY, ONE_VIDEO_MAX_MS, ONE_VIDEO_MAX_NARROW_MS, oneVideoOpen, roomForOneVideo, startOneVideo } from "./one-video";

const spec = (end: number) => ({ id: 0, assembly: { source_duration: end, parts: [{ src: { start: 0, end } }] } });
const row = (end = 120_000, change = {}) => ({ sourceId: S, shortId: 0, clipId: "c", state: "ready", kept: false, deleted: false, spec: spec(end), ...change }) as never;
const memory = (gb: number | undefined): void => { Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: gb }); };

beforeEach(() => {
  Object.assign(did, { phone: true, log: [], rows: [], after: undefined, putFails: false, free: null, bytes: undefined });
  vi.clearAllMocks();
  did.pick.mockResolvedValue({ short: spec(120_000) });
  localStorage.clear();
  memory(4);
  useSourceStore.setState(useSourceStore.getInitialState(), true);
  useShortsStore.setState(useShortsStore.getInitialState(), true);
  // No choice is left in the page's own memory.
  chooseOneVideo("shorts");
  bindChoice("nobody");
});

describe("one video's limits (D-1016)", () => {
  it("are never above the engine's, and above a short's", () => {
    const found = /pub const ONE_VIDEO_MAX: DurMs = DurMs::new\(([\d_]+)\);/.exec(engine)?.[1];
    const most = Number(found?.replaceAll("_", ""));
    expect(most).toBeGreaterThan(LIMITS.MAX_SHORT_DURATION);
    expect(ONE_VIDEO_MAX_MS).toBeLessThanOrEqual(most);
    // AP-28 (the founder, 2026-12-31): three minutes in the first release, whatever the engine holds.
    expect(ONE_VIDEO_MAX_MS).toBe(180_000);
    // P521 (D-1267): not offered where Chrome is 32-bit.
    expect(ONE_VIDEO_MAX_NARROW_MS).toBe(0);
  });

  it.each([[90_000, false, false], [90_001, false, true], [180_000, false, true], [180_001, false, false], [300_000, false, false], [90_001, true, false], [120_000, true, false], [180_000, true, false]] as const)("%i ms, 32-bit %s: %s", (ms, narrow, offered) => {
    expect(canBeOneVideo(ms, () => narrow)).toBe(offered);
  });

  it("not on a computer, and not where Chrome reports under 4", () => {
    memory(2);
    expect(canBeOneVideo(120_000, () => false)).toBe(false);
    memory(undefined);
    expect(canBeOneVideo(120_000, () => false)).toBe(true);
    did.phone = false;
    expect(canBeOneVideo(120_000, () => false)).toBe(false);
  });

  it("needs room for the copy, the sound and the export; a phone that does not say is believed", async () => {
    expect(await roomForOneVideo(300_000)).toBe(true);
    did.bytes = 640_000_000;
    did.free = 1_300_000_000;
    expect(await roomForOneVideo(300_000)).toBe(false);
    did.free = 1_400_000_000;
    expect(await roomForOneVideo(300_000)).toBe(true);
  });
});

describe("the choice (D-1041, D-1070)", () => {
  it("is bound before the job's first step, is asked, and takes every other source's away", async () => {
    localStorage.setItem(`${ONE_VIDEO_KEY}old`, "one");
    let seen: unknown;
    did.start.mockImplementationOnce(() => {
      makeWish("s1", false);
      useSourceStore.getState().patch({ sourceId: S });
      seen = [isOneVideo("s1", []), savedWish("s1")?.asked];
      return Promise.resolve();
    });
    await startOneVideo();
    expect(seen).toEqual([true, true]);
    expect(localStorage.getItem(`${ONE_VIDEO_KEY}old`)).toBeNull();
    // A page loaded again: from the phone, and the job goes on by itself.
    chooseOneVideo("shorts");
    bindChoice("other");
    localStorage.setItem(`${ONE_VIDEO_KEY}s1`, "one");
    expect(isOneVideo("s1", [])).toBe(true);
    expect(goesOnByItself(restoreWish("s1"))).toBe(true);
  });

  it("a start that did not begin leaves nothing for the next source", async () => {
    await startOneVideo();
    useSourceStore.getState().patch({ sourceId: "s2" as never });
    bindChoice("s2");
    expect(isOneVideo("s2", [])).toBe(false);
  });

  it("gone from the phone: one row longer than any short is one video, and nothing else is", () => {
    expect(isOneVideo("s1", [row(90_001)])).toBe(true);
    expect(isOneVideo("s1", [row(90_000)])).toBe(false);
    expect(isOneVideo("s1", [row(), row(120_000, { shortId: 1 })])).toBe(false);
    expect(isOneVideo("s2", [row()])).toBe(false);
    expect(isOneVideo(null, [row()])).toBe(false);
    expect(oneVideoOpen({ open: 0, sourceId: S, rows: [row()] })).toBe(true);
    expect(oneVideoOpen({ open: null, sourceId: S, rows: [row()] })).toBe(false);
  });
});

describe("from the transcript to the row (D-1071)", () => {
  const record = { sourceId: S, sourceInfo: { duration: 120_000 } } as never;
  const master = { words: [] } as never;
  const run = (signal = new AbortController().signal) => directOneVideo(record, master, signal);
  beforeEach(() => { chooseOneVideo("one"); makeWish("s1", false); bindChoice("s1"); });

  it("writes the one row in place of any other, then the stage", async () => {
    const outcome = await run();
    expect(outcome).toMatchObject({ kind: "directed", rows: [{ sourceId: "s1", shortId: 0, clipId: "clip-1", state: "queued" }] });
    expect(did.log).toEqual(["rows removed", "row queued", "stage directed"]);
    expect(did.pick).toHaveBeenCalledWith({ transcript: master, duration: 120_000, id: 0 });
    expect(useShortsStore.getState().rows).toHaveLength(1);
  });

  it("stopped during the pick it writes nothing, and after any step nothing more", async () => {
    const stop = new AbortController();
    did.pick.mockImplementationOnce(() => { stop.abort(); return Promise.resolve({ short: spec(120_000) }); });
    expect(await run(stop.signal)).toEqual({ kind: "stopped" });
    expect(did.log).toEqual([]);
    const later = new AbortController();
    did.after = () => { later.abort(); };
    expect(await run(later.signal)).toEqual({ kind: "stopped" });
    expect(did.log).toEqual(["rows removed"]);
    expect(useShortsStore.getState().rows).toEqual([]);
  });

  it("a write that fails is the job's failure, and once more makes the row", async () => {
    did.putFails = true;
    expect(await run()).toEqual({ kind: "failed", code: "E_STORAGE_IO" });
    did.putFails = false;
    expect(await run()).toMatchObject({ kind: "directed" });
  });

  it("a refused pick becomes shorts, by itself, for good", async () => {
    did.pick.mockResolvedValueOnce({ refused: "too_few_words" });
    expect(await run()).toBe("not_one");
    expect(did.log).toEqual([]);
    expect(isOneVideo("s1", [])).toBe(false);
    expect(savedWish("s1")).toMatchObject({ asked: false, draft: { touched: false } });
  });

  it("a source chosen as shorts is left to the Director", async () => {
    chooseOneVideo("shorts");
    bindChoice("s1");
    expect(await run()).toBe("not_one");
    expect(did.pick).not.toHaveBeenCalled();
  });
});

it("the copy made again: the source waits for its file, never empty, and gets the one chosen (D-1074)", async () => {
  useSourceStore.setState({ status: "shorts_ready", sourceId: S, info: { duration: 120_000 } as never });
  useShortsStore.getState().setRows(S, [row(120_000, { state: "failed", failure: "E_SOURCE_PART_COPY" })]);
  const ids: unknown[] = [];
  const stop = useSourceStore.subscribe((s) => { if (s.status !== "idle") ids.push([s.status, s.sourceId]); });
  const file = new File(["v"], "v.mp4");
  await copyAgain(file);
  stop();
  expect(did.log).toEqual(["row queued", "stage directed"]);
  expect(ids).toEqual([["awaiting_file", "s1"]]);
  expect(useShortsStore.getState().rows[0]).not.toHaveProperty("failure");
  expect(did.same).toHaveBeenCalledWith(file);
});
