// @vitest-environment jsdom
// App (docs/app D-1023, D-1247; P499): the picker's second step on a phone: the steps, the length, a refusal beside them,
// "Add" only where there is room, and "Done", which closes only when the B-roll stands there. The steps and the picker's
// store are real; the scene's answers and the write are stand-ins.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BoxItem } from "../../state/broll-store";

const m = vi.hoisted(() => ({ room: {}, answer: null as string | null, retimed: [] as unknown[][], added: [] as unknown[][], hold: undefined as Promise<void> | undefined, done: 0 }));
vi.mock("../../workers/pool", () => ({ WorkerCallError: class extends Error {}, whenFree: <T>(call: () => Promise<T>) => call(), pool: { render: { brollRoom: async () => { await m.hold; return m.room; } } } }));
vi.mock("../../usecases/control-preview", () => ({ pause: () => Promise.resolve(), scrub: vi.fn() }));
vi.mock("../../usecases/review-update", () => ({ update: vi.fn(), settled: vi.fn() }));
vi.mock("../../usecases/edit-broll", async (real) => ({ ...(await real<object>()), addBroll: (...all: unknown[]) => { m.added.push(all); return Promise.resolve(); } }));
vi.mock("../../usecases/retime-broll", async (real) => ({ ...(await real<object>()), retimeBroll: async (...all: unknown[]) => { m.retimed.push(all); await m.hold; return m.answer; } }));

import { broll } from "../../copy/broll";
import { useBrollStore } from "../../state/broll-store";
import { useClipStore } from "../../state/clip-store";
import { PhoneBrollStart } from "./PhoneBrollStart";

let root: Root;
const wait = (ms = 5) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const one = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
const says = (id: string) => one(id)?.textContent ?? null;
const tap = async (id: string) => { act(() => { one(id)?.click(); }); await wait(); };
const item = (more: object = {}) => ({ id: "city", picture: false, width: 1280, height: 720, rotation: "r0", duration: 6_000, bytes: 9, label: "", thumb: new Blob(), addedAt: 1, ...more }) as unknown as BoxItem;
const spot = { at: { kind: "words", start: 3, end: 6 }, words: "week and last", span: { start: 820, end: 1_720 } };
const row = { id: "one", at: spot.at, asset: { id: "city", picture: false, start: 500 }, fit: "whole", by: "person" };

/** As the picker draws it: again with every change of its store. */
function Host({ clip }: { clip: BoxItem }) {
  const picking = useBrollStore((s) => s.picking);
  return picking === null ? null : createElement(PhoneBrollStart, { spot: picking, item: clip, Part: ({ lengthMs }) => createElement("i", { "data-testid": "part" }, String(lengthMs)), onAnother: vi.fn(), onDone: () => { m.done += 1; useBrollStore.getState().pick(null); } });
}
const open = (picking: object, clip = item()) => {
  useBrollStore.getState().pick(picking as never);
  act(() => { root.render(createElement(Host, { clip })); });
  return wait();
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(m, { room: { span: spot.span }, answer: null, retimed: [], added: [], hold: undefined, done: 0 });
  const words = ["we", "met", "last", "week", "and", "last", "night"].map((text, i) => ({ text, start_ms: i * 300, end_ms: i * 300 + 250 }));
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", timeMap: { segments: [{ kind: "source", src: { start: 0, end: 2_100 } }] } as never, transcript: { words, sentences: [] } as never }, true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(() => { act(() => { root.unmount(); }); useBrollStore.getState().pick(null); });

describe("a new one", () => {
  it("shows its two words and its length, and a step moves them, the clip's part too", async () => {
    await open(spot);
    expect([says("broll-start-word"), says("broll-end-word"), says("broll-length"), says("part")]).toEqual(["week", "last", "0.9 seconds", "900"]);
    m.room = { span: { start: 520, end: 1_720 } };
    await tap("broll-start-earlier");
    expect([says("broll-start-word"), says("broll-length"), says("part"), useBrollStore.getState().picking?.words]).toEqual(["last", "1.2 seconds", "1200", "last week and last"]);
  });
  it("a refusal stands beside the steps, read out, and Add is off; the steps go on, and the next word may fit", async () => {
    await open(spot);
    m.room = { refused: "over_visual" };
    await tap("broll-end-later");
    expect([says("broll-refused"), one("broll-refused")?.getAttribute("role"), one("broll-add")?.disabled, says("broll-length")]).toEqual([broll.noRoom.over_visual, "alert", true, null]);
    m.room = { span: spot.span };
    await tap("broll-end-earlier");
    expect([says("broll-refused"), one("broll-add")?.disabled]).toEqual([null, false]);
    await tap("broll-add");
    expect([m.done, m.added[0]?.[0]]).toEqual([1, { ...spot, at: { kind: "words", start: 3, end: 6 } }]);
  });
  it("Add waits for the scene's answer to the last step", async () => {
    await open(spot);
    let go = (): void => undefined;
    m.hold = new Promise((r) => { go = r; });
    m.room = { refused: "at_join" };
    await tap("broll-end-later");
    await tap("broll-add");
    expect([m.added.length, m.done]).toEqual([0, 0]);
    go();
    await wait();
    expect([m.added.length, m.done, says("broll-refused")]).toEqual([0, 0, broll.noRoom.at_join]);
  });
  it("another clip on words that were refused: refused from the start", async () => {
    m.room = { refused: "too_early" };
    await open(spot);
    expect([says("broll-refused"), one("broll-add")?.disabled]).toEqual([broll.noRoom.too_early, true]);
  });
  it("no longer than the clip has left; no step where there is no word", async () => {
    m.room = { span: { start: 500, end: 2_100 } };
    await open({ ...spot, at: { kind: "words", start: 0, end: 7 }, span: { start: 500, end: 2_100 } }, item({ duration: 1_100 }));
    expect([says("broll-length"), one("broll-start")]).toEqual(["1.1 seconds", null]);
    expect(["broll-start-earlier", "broll-start-later", "broll-end-earlier", "broll-end-later"].map((id) => one(id)?.disabled)).toEqual([true, false, false, true]);
  });
});

describe("a placed one", () => {
  it("Done sends the words, the clip, its start and its fit in one change, and closes only then", async () => {
    await open({ ...spot, changes: row });
    await tap("broll-start-earlier");
    expect(says("broll-length")).toBe("1.2 seconds");
    let go = (): void => undefined;
    m.hold = new Promise((r) => { go = r; });
    await tap("broll-add");
    // A second tap, and a step, while it is being written: nothing.
    await tap("broll-add");
    expect([m.retimed.length, m.done, one("broll-start-earlier")?.disabled]).toEqual([1, 0, true]);
    go();
    await wait();
    expect([m.done, m.retimed]).toEqual([1, [["one", { kind: "words", start: 2, end: 6 }, { item: item(), startMs: 500, fit: "whole" }]]]);
  });
  it.each(["too_short", "too_early", "over_visual", "at_join", "too_many", "not_played", "failed"] as const)("%s: it stays open and says why; a step takes the reason away", async (why) => {
    m.answer = why;
    await open({ ...spot, changes: row });
    await tap("broll-start-later");
    await tap("broll-add");
    expect([m.done, says("broll-refused"), one("broll-add")?.disabled]).toEqual([0, why === "failed" ? broll.box.refused.failed : broll.noRoom[why], false]);
    await tap("broll-start-earlier");
    expect(says("broll-refused")).toBeNull();
  });
  it("its own time is the scene's until something changes", async () => {
    await open({ ...spot, span: { start: 820, end: 2_020 }, changes: row });
    expect(says("broll-length")).toBe("1.2 seconds");
  });
});
