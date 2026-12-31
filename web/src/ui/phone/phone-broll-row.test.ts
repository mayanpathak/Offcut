// @vitest-environment jsdom
// App (docs/app D-1024, D-1248; P500): the rows of the Visuals tab on a phone: when each is shown, its sheet (words, fit,
// clip, remove), a sheet and the picker never together, a row that goes with its sheet open, the button of an empty tab;
// and a computer, where nothing of this is drawn or fetched.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ report: {}, answer: null as string | null, calls: [] as unknown[][], sheetAt: [] as number[], rowFile: 0 }));
vi.mock("../../config/features", () => ({ FEATURES: { layers: true, stock_broll: false, phone: true } }));
vi.mock("../../workers/pool", () => ({ WorkerCallError: class extends Error {}, whenFree: <T>(call: () => Promise<T>) => call(), pool: { render: { brollRoom: vi.fn(), brollReport: () => Promise.resolve(m.report) } } }));
vi.mock("../../usecases/control-preview", () => ({ pause: () => Promise.resolve(), scrub: vi.fn(), play: vi.fn() }));
vi.mock("../../usecases/review-update", () => ({ update: vi.fn(), settled: vi.fn() }));
vi.mock("../../usecases/asset-box", () => ({ loadBox: () => Promise.resolve(true) }));
vi.mock("../../usecases/edit-broll", async (real) => {
  /** Each says whether the sheet was still there. */
  const said = (name: string) => (...all: unknown[]) => { m.calls.push([name, ...all]); m.sheetAt.push(document.querySelectorAll('[data-testid="broll-edit"]').length); return Promise.resolve(); };
  return { ...(await real<object>()), changeHere: said("change"), removeBroll: said("remove"), setBrollFit: said("fit") };
});
vi.mock("../../usecases/retime-broll", async (real) => ({ ...(await real<object>()), retimeBroll: (...all: unknown[]) => { m.calls.push(["retime", ...all]); return Promise.resolve(m.answer); }, moveSpot: (at: unknown) => { m.calls.push(["move", at]); return Promise.resolve(null); } }));
vi.mock("../components/BrollPicker", () => ({ BrollPicker: () => null }));
vi.mock("./PhoneBrollRow", async (real) => { m.rowFile += 1; return real(); });

import { broll } from "../../copy/broll";
import { messages } from "../../copy/messages";
import { useBrollStore } from "../../state/broll-store";
import { useClipStore } from "../../state/clip-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { usePreviewStore } from "../../state/preview-store";
import { BrollRows } from "../components/BrollRows";

let root: Root;
const wait = (ms = 5) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const all = (id: string) => [...document.querySelectorAll<HTMLButtonElement>(`[data-testid="${id}"]`)];
const says = (id: string) => all(id)[0]?.textContent ?? null;
const tap = async (id: string, nth = 0) => { expect(all(id)[nth]).toBeTruthy(); act(() => { all(id)[nth]?.click(); }); await wait(20); };
const at = (start: number, end: number) => ({ kind: "words", start, end });
const row = (id: string, on: object, more: object = {}) => ({ id, at: on, asset: { id: "city", picture: false, duration: 9_000, start: 0 }, fit: "cover", by: "person", ...more });
const rows = (...list: object[]) => { act(() => { useClipStore.setState((s) => ({ edit: { ...s.edit, broll: list } as never })); }); return wait(); };
const draw = async () => { act(() => { root.render(createElement(BrollRows)); }); await wait(20); };
const shown = () => vi.waitFor(async () => { await wait(10); expect(all("broll-times").length + all("broll-first").length).toBeGreaterThan(0); }, { timeout: 5_000 });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  Object.assign(m, { report: { placed: [{ id: "one", span: { start: 12_300, end: 16_100 } }, { id: "two", span: { start: 20_100, end: 20_900 } }], refused: [], ai_most: 0 }, answer: null, calls: [], sheetAt: [] });
  const words = ["we", "met", "last", "week", "and", "last", "night"].map((text, i) => ({ text, start_ms: i * 300, end_ms: i * 300 + 250 }));
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", timeMap: { segments: [{ kind: "source", src: { start: 0, end: 2_100 } }] } as never, transcript: { words, sentences: [] } as never }, true);
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: "paused" }, true);
  useBrollStore.setState({ items: [{ id: "city", label: "city", thumb: new Blob() }] as never });
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => undefined;
  // jsdom has no popovers.
  Object.assign(HTMLElement.prototype, { showPopover: vi.fn(), hidePopover: vi.fn() });
  setPhoneState({ phone: true, inApp: true });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  await rows(row("one", at(1, 4)), row("two", at(5, 7)));
});
afterEach(() => { act(() => { root.unmount(); }); setPhoneState(PHONE_OFF); vi.unstubAllGlobals(); });

describe("a row", () => {
  it("says when it is shown; one that is off or refused says no time, and can be edited too", async () => {
    await draw();
    await shown();
    expect(all("broll-when").map((e) => e.textContent)).toEqual(["0:12 to 0:16", "0:20 to 0:21"]);
    m.report = { placed: [], refused: [{ id: "two", why: "at_join" }], ai_most: 0 };
    await rows(row("one", at(1, 4), { off: true }), row("two", at(5, 7)));
    expect([all("broll-when").length, all("broll-times").length, says("broll-why")]).toEqual([0, 2, broll.noRoom.at_join]);
  });
  it("during an export it is off, with today's reason", async () => {
    usePreviewStore.setState({ status: "locked" });
    await draw();
    await shown();
    expect(all("broll-times")[0]?.getAttribute("aria-disabled")).toBe("true");
    await tap("broll-times");
    expect([all("broll-edit").length, document.body.textContent.includes(messages.editor.availableAfterExport)]).toEqual([0, true]);
  });
});

describe("its sheet", () => {
  beforeEach(async () => { await draw(); await shown(); await tap("broll-times"); });

  it("moves the words; Done takes them and closes only then", async () => {
    expect([all("broll-edit").length, says("broll-start-word"), says("broll-end-word"), says("broll-length")]).toEqual([1, "met", "week", "3.8 seconds"]);
    await tap("broll-end-later");
    m.answer = "over_visual";
    await tap("broll-edit-done");
    expect([says("broll-refused"), all("broll-edit").length]).toEqual([broll.noRoom.over_visual, 1]);
    await tap("broll-end-later");
    expect(says("broll-refused")).toBeNull();
    m.answer = null;
    await tap("broll-edit-done");
    expect(m.calls).toEqual([["retime", "one", at(1, 5)], ["retime", "one", at(1, 6)]]);
    await vi.waitFor(() => { expect(all("broll-edit")).toHaveLength(0); });
  });
  it("Change clip: the sheet is gone before the picker is asked for, and moved words go with it", async () => {
    await tap("broll-start-later");
    await tap("broll-edit-change");
    await vi.waitFor(() => { expect(m.calls).toEqual([["change", "one"], ["move", at(2, 4)]]); });
    expect(m.sheetAt).toEqual([0]);
  });
  it("Change clip without moved words asks for the clip only", async () => {
    await tap("broll-edit-change");
    await vi.waitFor(() => { expect(m.calls).toEqual([["change", "one"]]); });
  });
  it("Remove, once it is gone; the fit at once, and it stays open", async () => {
    act(() => { [...document.querySelectorAll<HTMLElement>('[data-testid="broll-edit"] [role="radio"]')].at(1)?.click(); });
    expect([m.calls, all("broll-edit").length]).toEqual([[["fit", "one", "whole"]], 1]);
    await tap("broll-edit-remove");
    await vi.waitFor(() => { expect(m.calls.at(-1)).toEqual(["remove", "one"]); });
    expect(m.sheetAt).toEqual([1, 0]);
  });
  it("a row that disappears takes its sheet with it, and the page can be used again", async () => {
    expect(document.getElementById("root")?.hasAttribute("inert")).toBe(true);
    await rows(row("two", at(5, 7)));
    expect([all("broll-edit").length, document.getElementById("root")?.hasAttribute("inert"), m.calls]).toEqual([0, false, []]);
  });
});

it("a tab without B-roll has the button", async () => {
  await rows();
  await draw();
  await shown();
  expect([says("broll-first"), all("broll-rows").length]).toEqual(["Add B-roll", 0]);
});

it("on a computer: the three buttons as before, no times, no first button, and the file is not asked for", async () => {
  setPhoneState(PHONE_OFF);
  const asked = m.rowFile;
  await draw();
  await wait(50);
  expect([all("broll-change").length, all("broll-fit").length, all("broll-remove").length, all("broll-times").length]).toEqual([2, 2, 2, 0]);
  await rows();
  expect([all("broll-first").length, document.getElementById("root")?.childElementCount, m.rowFile]).toEqual([0, 0, asked]);
});
