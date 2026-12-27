// App (docs/app D-1023, D-1078, D-1247; P499): a B-roll's words moved one at a time, over the real update queue, history,
// undo and time map; the workers, the storage and the preview are stand-ins (as edit-broll.test.ts). A range that is not
// taken leaves the edit, undo and redo as they were, to the byte.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Broll, BrollAt, EditPlan, EditState, TimeMap, Transcript } from "../gen/domain";
import { type BoxItem, type BrollSpot, useBrollStore } from "../state/broll-store";
import { useClipStore } from "../state/clip-store";
import { HISTORY_MAX, useHistoryStore } from "../state/history";
import { usePreviewStore } from "../state/preview-store";
import type { BrollRefusal } from "../workers/protocol";

interface Fakes {
  stored: EditState[];
  /** What the scene holds, and what it says of it. */
  scene: EditState | undefined;
  scenes: number;
  failsAt: number | undefined;
  report: ((edit: EditState | undefined) => unknown) | undefined;
  rooms: ((answer: unknown) => void)[];
}
const m = vi.hoisted((): Fakes => ({ stored: [], scene: undefined, scenes: 0, failsAt: undefined, report: undefined, rooms: [] }));
vi.mock("../config/features", async (original) => {
  const real = await original<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, layers: true } };
});
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/edits-repo", () => ({ put: (_: string, { editState }: { editState: EditState }) => Promise.resolve(void m.stored.push(editState)) }));
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(), play: () => Promise.resolve(), swapAudio: () => undefined, scrub: () => Promise.resolve() }));
vi.mock("./control-preview-sound", () => ({ swapStereo: () => undefined, swapStereoOnNewCues: () => undefined, swapStereoOnNewPlan: () => undefined }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        setScene: (p: { edit: EditState }) => {
          m.scenes += 1;
          if (m.scenes === m.failsAt) return Promise.reject(new rpc.WorkerCallError({ code: "E_RENDER_INIT", stage: "preview", retryable: true } as never));
          m.scene = p.edit;
          return Promise.resolve({ dropped: [], chunks: [] });
        },
        brollRoom: () => new Promise((answer) => m.rooms.push(answer)),
        brollReport: () => Promise.resolve(m.report?.(m.scene) ?? null),
      },
    },
  };
});

const { edgesOf, moveSpot, retimeBroll, shownLength, stepEdge, stepWords } = await import("./retime-broll");
const { redo, undo } = await import("./undo-redo");
const { update } = await import("./review-update");

/** Ten words of 400 ms, 100 ms of silence after each. */
const words = Array.from({ length: 10 }, (_, i) => ({ text: `w${String(i)}`, start_ms: i * 500, end_ms: i * 500 + 400, confidence: 1 }));
const source = (start: number, end: number) => ({ kind: "source", src: { start, end } });
const map = (...segments: object[]): TimeMap => ({ segments }) as unknown as TimeMap;
const at = (start: number, end: number): BrollAt => ({ kind: "words", start, end }) as unknown as BrollAt;
const item = (id: string, more: object = {}): BoxItem => ({ id, picture: false, width: 1920, height: 1080, rotation: "r0", duration: 12_000, bytes: 9, label: "", thumb: new Blob(), addedAt: 5, ...more }) as unknown as BoxItem;
const CITY = item("00000000000000aa");
const COFFEE = item("00000000000000bb");
const row = (id: string, on: BrollAt, more: object = {}): Broll =>
  ({ id, at: on, asset: { id: CITY.id, picture: false, width: 1920, height: 1080, rotation: "r0", duration: 12_000, start: 0 }, fit: "cover", by: "person", ...more }) as unknown as Broll;

const edit = (): EditState => useClipStore.getState().edit;
const timing = (id = "one") => edit().broll?.find((b) => b.id === id)?.at;
/** Everything undo and redo hold, and the edit. */
const all = () => JSON.stringify([edit(), useHistoryStore.getState()]);

/** The scene: each row that is on stands on its words, unless `says` has something else for it. */
function answers(says: (row: Broll) => BrollRefusal | { start: number; end: number } | undefined = () => undefined): void {
  m.report = (scene) => {
    const on = (scene?.broll ?? []).filter((b) => b.off !== true).map((b) => ({ id: b.id, says: says(b), span: { start: b.at.start * 500, end: b.at.end * 500 } }));
    return {
      placed: on.filter((b) => typeof b.says !== "string").map((b) => ({ id: b.id, span: b.says ?? b.span })),
      refused: on.flatMap((b) => (typeof b.says === "string" ? [{ id: b.id, why: b.says }] : [])),
      ai_most: 0,
    };
  };
}
function open(broll: readonly Broll[], timeMap = map(source(0, 5_000))): void {
  const initial = useClipStore.getInitialState();
  const transcript = { words, sentences: [], numbers: [], model_version: "t" } as unknown as Transcript;
  useClipStore.setState({ ...initial, status: "ready", clipId: "c" as never, transcript, timeMap, plan: { items: [], cuts: [] } as unknown as EditPlan, prog48: new Float32Array(4), edit: { ...initial.edit, broll: [...broll], word_edits: {} } }, true);
  m.scene = edit();
}
/** One change, undone: something stands in both lists. */
async function withPast(): Promise<void> {
  await update((e) => ({ ...e, broll: (e.broll ?? []).map((b) => ({ ...b, fit: "whole" as const })) }), "scene", null);
  await update((e) => ({ ...e, broll: (e.broll ?? []).map((b) => ({ ...b, fit: "cover" as const })) }), "scene", null);
  await undo();
  expect([useHistoryStore.getState().past.length, useHistoryStore.getState().future.length]).toEqual([1, 1]);
}

beforeEach(() => {
  Object.assign(m, { stored: [], scenes: 0, failsAt: undefined, rooms: [] });
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: "paused" }, true);
  useHistoryStore.setState({ past: [], future: [], canUndo: false, canRedo: false });
  useBrollStore.setState({ ...useBrollStore.getInitialState() }, true);
  answers();
  open([row("one", at(2, 5)), row("two", at(7, 9))]);
});

describe("a step of one word", () => {
  const none = { count: 10, hidden: new Set<number>(), cut: new Set<number>() };
  it("moves one end, and stops at the other end and at the first and the last word", () => {
    expect(stepEdge(at(2, 5), "start", 1, none)).toEqual(at(3, 5));
    expect(stepEdge(at(2, 5), "start", -1, none)).toEqual(at(1, 5));
    expect(stepEdge(at(2, 5), "end", 1, none)).toEqual(at(2, 6));
    expect(stepEdge(at(2, 5), "end", -1, none)).toEqual(at(2, 4));
    const one = at(4, 5);
    const whole = at(0, 10);
    expect([stepEdge(one, "start", 1, none), stepEdge(one, "end", -1, none), stepEdge(whole, "start", -1, none), stepEdge(whole, "end", 1, none)]).toEqual([one, one, whole, whole]);
    // The same object: the button knows by it that there is no step.
    expect(stepEdge(one, "start", 1, none)).toBe(one);
  });
  it("goes over cut and hidden words, also those its range begins or ends with", () => {
    const some = { count: 10, hidden: new Set([1, 5]), cut: new Set([6, 9]) };
    expect(stepEdge(at(2, 5), "start", -1, some)).toEqual(at(0, 5));
    expect(stepEdge(at(2, 5), "end", 1, some)).toEqual(at(2, 8));
    expect(edgesOf(at(1, 7), some)).toEqual({ first: 2, last: 4 });
    expect(stepEdge(at(1, 7), "end", -1, some)).toEqual(at(1, 4));
    expect(stepEdge(at(1, 7), "start", 1, some)).toEqual(at(3, 7));
    // Behind the last word that plays there is none.
    const last = at(2, 9);
    expect(stepEdge(last, "end", 1, some)).toBe(last);
  });
  it("knows the open video's cut and hidden words", () => {
    open([], map(source(0, 1_000), source(2_000, 5_000)));
    useClipStore.setState({ edit: { ...edit(), word_edits: { 5: "", 6: "other" } } as unknown as EditState });
    const { count, hidden, cut } = stepWords();
    expect([count, [...hidden], [...cut]]).toEqual([10, [5], [2, 3]]);
  });
});

it("the length: the words' time inside 0.8 and 8 seconds, and never longer than the clip has left", () => {
  // Words 2 to 4: 1,000 to 2,400, and the 80 ms it comes early.
  expect(shownLength(at(2, 5), Number.POSITIVE_INFINITY)).toBe(1_480);
  expect(shownLength(at(2, 5), 900)).toBe(900);
  expect(shownLength(at(2, 3), 9_000)).toBe(800);
  open([], map(source(0, 1_000), source(2_000, 20_000)));
  // Words 2 and 3 are cut out: 0 to 400 of the program and on to word 5's end.
  expect(shownLength(at(0, 6), 9_000)).toBe(1_980);
  open([], map(source(0, 1_000), { kind: "hold", at: 1_000, dur: 9_000 }, source(1_000, 5_000)));
  expect(shownLength(at(0, 6), 60_000)).toBe(8_000);
});

describe("one that is not placed yet", () => {
  const SPOT = { at: at(2, 5), words: "w2 w3 w4", span: { start: 920, end: 2_400 } } as unknown as BrollSpot;
  beforeEach(() => { useBrollStore.getState().pick(SPOT); });
  const picking = () => useBrollStore.getState().picking;

  it("the picker's words change at once, its time with the scene's answer", async () => {
    const answer = moveSpot(at(2, 6));
    expect(picking()).toMatchObject({ at: at(2, 6), words: "w2 w3 w4 w5" });
    m.rooms[0]?.({ span: { start: 920, end: 2_900 } });
    await expect(answer).resolves.toBeNull();
    expect(picking()?.span).toEqual({ start: 920, end: 2_900 });
    expect(m.stored).toEqual([]);
  });
  it("says why not, or that nobody can say", async () => {
    const [a] = [moveSpot(at(2, 6))];
    m.rooms[0]?.({ refused: "over_visual" });
    await expect(a).resolves.toBe("over_visual");
    const b = moveSpot(at(2, 7));
    m.rooms[1]?.(null);
    await expect(b).resolves.toBe("failed");
  });
  it("only the newest answer counts, in whatever order they come", async () => {
    const [first, second] = [moveSpot(at(2, 6)), moveSpot(at(2, 7))];
    m.rooms[1]?.({ span: { start: 920, end: 3_400 } });
    await expect(second).resolves.toBeNull();
    m.rooms[0]?.({ refused: "at_join" });
    await expect(first).resolves.toBeUndefined();
    expect(picking()).toMatchObject({ at: at(2, 7), span: { end: 3_400 } });
  });
  it("an answer does not open a picker that was closed", async () => {
    const late = moveSpot(at(2, 6));
    useBrollStore.getState().pick(null);
    m.rooms[0]?.({ span: { start: 1, end: 2_000 } });
    await expect(late).resolves.toBeUndefined();
    expect(picking()).toBeNull();
    await expect(moveSpot(at(2, 6))).resolves.toBeUndefined();
  });
  it("a placed one asks nothing: its own place would be in its way", async () => {
    useBrollStore.getState().pick({ ...SPOT, changes: row("one", at(2, 5)) });
    await expect(moveSpot(at(2, 6))).resolves.toBeNull();
    expect([m.rooms.length, picking()?.at]).toEqual([0, at(2, 6)]);
  });
});

describe("a placed one", () => {
  it("stands on its new words; one undo brings the old ones back, one redo the new", async () => {
    const before = JSON.stringify(edit());
    await expect(retimeBroll("one", at(1, 4))).resolves.toBeNull();
    expect([timing(), m.stored.at(-1)?.broll?.[0]?.at, useHistoryStore.getState().past.length]).toEqual([at(1, 4), at(1, 4), 1]);
    await undo();
    expect(JSON.stringify(edit())).toBe(before);
    await redo();
    expect(timing()).toEqual(at(1, 4));
  });
  it("words and clip together are one step", async () => {
    const before = JSON.stringify(edit());
    await expect(retimeBroll("one", at(1, 4), { item: COFFEE, startMs: 99_000, fit: "whole" })).resolves.toBeNull();
    expect(edit().broll?.[0]).toMatchObject({ at: at(1, 4), fit: "whole", by: "person", asset: { id: COFFEE.id, start: 12_000 } });
    expect(useHistoryStore.getState().past).toHaveLength(1);
    await undo();
    expect(JSON.stringify(edit())).toBe(before);
  });
  it("an AI's row is the person's with another clip only", async () => {
    open([row("one", at(2, 5), { by: "ai" })]);
    await retimeBroll("one", at(1, 4), { item: CITY, startMs: 700, fit: "cover" });
    expect(edit().broll?.[0]).toMatchObject({ by: "ai", asset: { start: 700 } });
    await retimeBroll("one", at(1, 4), { item: COFFEE, startMs: 0, fit: "cover" });
    expect(edit().broll?.[0]?.by).toBe("person");
  });
  it("a row that is gone, or is like that already, writes nothing", async () => {
    await expect(retimeBroll("gone", at(1, 4))).resolves.toBeNull();
    await expect(retimeBroll("one", at(2, 5), { item: CITY, startMs: 0, fit: "cover" })).resolves.toBeNull();
    expect([m.scenes, useHistoryStore.getState().past.length]).toEqual([0, 0]);
  });
  it("one that is switched off moves too: the scene says nothing of it", async () => {
    open([row("one", at(2, 5), { off: true }), row("two", at(7, 9))]);
    await expect(retimeBroll("one", at(1, 4))).resolves.toBeNull();
    expect(timing()).toEqual(at(1, 4));
  });
  it("one that was refused may move to where it fits, and a neighbour may then come back", async () => {
    answers((b) => (b.id === "one" ? (b.at.start === 2 ? "at_join" : undefined) : edit().broll?.[0]?.at.start === 2 ? "too_many" : undefined));
    await expect(retimeBroll("one", at(0, 2))).resolves.toBeNull();
    expect(timing()).toEqual(at(0, 2));
  });
});

describe("a range that is not taken leaves everything as it was", () => {
  const clip = { item: COFFEE, startMs: 500, fit: "whole" as const };
  it.each<BrollRefusal>(["too_short", "too_early", "over_visual", "at_join", "too_many", "not_played"])("%s: the edit, undo and redo", async (why) => {
    await withPast();
    const before = all();
    answers((b) => (b.id === "one" && b.at.start === 1 ? why : undefined));
    await expect(retimeBroll("one", at(1, 4), clip)).resolves.toBe(why);
    expect(all()).toBe(before);
    expect([JSON.stringify(m.scene), JSON.stringify(m.stored.at(-1))]).toEqual([JSON.stringify(edit()), JSON.stringify(edit())]);
    await redo();
    expect(edit().broll?.[0]).toMatchObject({ at: at(2, 5), fit: "cover" });
  });
  it("with a full history: its oldest step is there again", async () => {
    const past = Array.from({ length: HISTORY_MAX }, (_, i) => ({ ...edit(), nth: i }) as unknown as EditState);
    useHistoryStore.setState({ past, future: [], canUndo: true, canRedo: false });
    const before = all();
    answers((b) => (b.at.start === 1 ? "too_early" : undefined));
    await expect(retimeBroll("one", at(1, 4))).resolves.toBe("too_early");
    expect(all()).toBe(before);
  });
  it.each([["would move", { start: 3_700, end: 4_500 }], ["would go", "too_many" as const]])("a neighbour that %s", async (_, says) => {
    await withPast();
    const before = all();
    answers((b) => (b.id === "two" && edit().broll?.[0]?.at.end === 8 ? says : undefined));
    await expect(retimeBroll("one", at(2, 8))).resolves.toBe("too_many");
    expect(all()).toBe(before);
  });
  it("a write that failed", async () => {
    await withPast();
    const before = all();
    m.failsAt = m.scenes + 1;
    await expect(retimeBroll("one", at(1, 4))).resolves.toBe("failed");
    expect(all()).toBe(before);
  });
  it("nobody can say: before the write nothing is written, after it the old one comes back", async () => {
    await withPast();
    const [before, scenes] = [all(), m.scenes];
    m.report = () => null;
    await expect(retimeBroll("one", at(1, 4))).resolves.toBe("failed");
    expect([all(), m.scenes]).toEqual([before, scenes]);
    const says = { placed: [], refused: [], ai_most: 0 };
    m.report = (scene) => (scene?.broll?.[0]?.at.start === 1 ? null : says);
    await expect(retimeBroll("one", at(1, 4))).resolves.toBe("failed");
    expect(all()).toBe(before);
  });
  it("while an export runs nothing is written", async () => {
    usePreviewStore.setState({ status: "locked" });
    const before = all();
    await expect(retimeBroll("one", at(1, 4))).resolves.toBe("failed");
    expect(all()).toBe(before);
  });
  it("where the old one cannot be written back, the step stays: Undo is the way back", async () => {
    answers((b) => (b.at.start === 1 ? "at_join" : undefined));
    m.failsAt = 2;
    const before = JSON.stringify(edit());
    await expect(retimeBroll("one", at(1, 4))).resolves.toBe("at_join");
    expect([timing(), useHistoryStore.getState().past.length]).toEqual([at(1, 4), 1]);
    useClipStore.setState({ status: "ready" });
    await undo();
    expect(JSON.stringify(edit())).toBe(before);
  });
});
