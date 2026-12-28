// @vitest-environment jsdom
// App (docs/app D-1021, D-1034; P498): one picker on a phone, from each of the four ways in, in the real editor with the
// real captions and B-roll rows; the two large choices; and a computer, where the two old mounts draw it as before.
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BoxItem } from "../../state/broll-store";

const m = vi.hoisted(() => ({ room: {}, searches: [] as string[], sources: 0 }));
const stand = vi.hoisted(() => (...names: string[]) => Object.fromEntries(names.map((name) => [name, () => `[${name}]`])));
vi.mock("../../config/features", () => ({ FEATURES: { layers: true, stock_broll: true, phone: true } }));
vi.mock("../../workers/pool", () => ({
  WorkerCallError: class extends Error {},
  whenFree: <T>(call: () => Promise<T>) => call(),
  pool: { render: { brollRoom: () => Promise.resolve(m.room), brollReport: () => Promise.resolve({ placed: [{ id: "one", span: { start: 900, end: 1_700 }, fit: "cover", by: "person" }], refused: [], ai_most: 0 }) } },
}));
vi.mock("../../usecases/control-preview", () => ({ pause: () => Promise.resolve(), play: vi.fn(), scrub: vi.fn(), seek: vi.fn(), stepFrame: vi.fn() }));
vi.mock("../../usecases/review-update", () => ({ update: () => Promise.resolve() }));
vi.mock("../../usecases/undo-redo", () => ({ undo: vi.fn(), redo: vi.fn() }));
vi.mock("../../usecases/asset-box", () => ({ NAME_CHARS: 40, loadBox: () => Promise.resolve(true), addToBox: vi.fn(), cancelAdding: vi.fn(), deleteItem: vi.fn(), nameItem: vi.fn(), shortsUsing: vi.fn(), fileOf: () => Promise.resolve(undefined) }));
vi.mock("../../usecases/stock", () => ({
  SEARCH_CHARS: 60,
  searchWords: (text: string) => text,
  findStock: (words: string) => { m.searches.push(words); return Promise.resolve({ clips: [{ id: 7, duration_ms: 9_000 }] }); },
  stockPicture: () => Promise.resolve(undefined),
  takeStock: vi.fn(),
}));
vi.mock("./PhoneBrollSources", async (real) => { m.sources += 1; return real(); });
vi.mock("./PhoneAppBar", () => stand("PhoneAppBar"));
vi.mock("./PhoneExportButton", () => stand("KeptShort"));
vi.mock("./PhoneVideo", () => stand("PhoneVideo"));
vi.mock("./PhoneStyle", () => stand("PhoneStyle"));
vi.mock("../components/PlanItemList", async () => ({ PlanItemList: (await import("../components/BrollRows")).BrollRows }));
vi.mock("../components/BrollIdeas", () => ({ BrollIdeas: () => null }));
vi.mock("../components/TextExtrasPanel", () => stand("TextExtrasPanel"));
vi.mock("../components/FramingPanel", () => stand("FramingPanel"));
vi.mock("../components/PartsList", () => stand("PartsList"));
vi.mock("../components/CutsList", () => stand("CutsList"));
vi.mock("../components/LatePlan", () => stand("LatePlanTrigger"));
vi.mock("../components/ErrorPanel", () => ({ ErrorPanel: () => null, readyContext: () => "preview" }));
vi.mock("../components/ToastHost", () => ({ stepHistory: vi.fn() }));

import { useBrollStore } from "../../state/broll-store";
import { useClipStore } from "../../state/clip-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { PhoneBrollPicker } from "../components/BrollPicker";
import { BrollRows } from "../components/BrollRows";
import { CaptionEditor } from "../components/CaptionEditor";
import { PhoneEditor } from "./PhoneEditor";

let root: Root;
const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const tap = async (el: HTMLElement | null | undefined) => { expect(el).toBeTruthy(); act(() => { el?.click(); }); await wait(); };
/** The first time its code is fetched. */
const opened = () => vi.waitFor(async () => { await wait(10); expect(all("broll-picker")).toHaveLength(1); expect(document.querySelector('[data-testid^="broll-choice"], [data-testid="stock-tab"]')).not.toBeNull(); }, { timeout: 5_000 });
const shown = (what: ReactNode) => { act(() => { root.render(what); }); return wait(); };
const pickers = () => all("broll-picker").length;
/** Behind a chosen clip they wait, hidden. */
const choices = () => [...all("broll-choice-stock"), ...all("broll-choice-own")].filter((e) => e.closest("[hidden]") === null).length;
const SAID = ["we", "met", "last", "week", "and", "last", "night"];
const row = { id: "one", at: { kind: "words", start: 3, end: 5 }, asset: { id: "city", picture: false, start: 0 }, fit: "cover", by: "person" };
const item = { id: "city", picture: false, width: 1280, height: 720, rotation: "r0", duration: 12_000, bytes: 9, label: "city", thumb: new Blob(), addedAt: 1 } as unknown as BoxItem;
const close = async () => { act(() => { all("broll-picker")[0]?.dispatchEvent(new Event("cancel", { cancelable: true })); }); await wait(); };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  Element.prototype.scrollIntoView = vi.fn();
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => undefined;
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; };
  Object.assign(m, { room: { span: { start: 600, end: 2_400 } }, searches: [] });
  const words = SAID.map((text, i) => ({ text, start_ms: i * 300, end_ms: i * 300 + 250 }));
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never, chunks: [], timeMap: { segments: [{ kind: "source", src: { start: 0, end: 2_100 } }] } as never, transcript: { words, sentences: [{ words: { start: 0, end: 7 } }] } as never }, true);
  useClipStore.setState((s) => ({ edit: { ...s.edit, broll: [row] } as never }));
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: "paused", position: 1_000 as never }, true);
  useUiStore.setState({ ...useUiStore.getInitialState(), tab: "captions" }, true);
  useBrollStore.setState({ ...useBrollStore.getInitialState(), items: [item] }, true);
  setPhoneState({ phone: true, inApp: true });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  setPhoneState(PHONE_OFF);
  vi.unstubAllGlobals();
});

describe("one picker, from each way in", () => {
  beforeEach(() => shown(createElement(PhoneEditor, { onBack: vi.fn(), toList: false })));

  it("the button under the video, on any tab: two large choices, for the word being said", async () => {
    for (const tab of ["captions", "style", "visuals", "framing"] as const) {
      act(() => { useUiStore.getState().selectTab(tab); });
      await wait();
      await tap(all("broll-button")[0]);
      await opened();
      expect([tab, pickers(), choices(), useBrollStore.getState().picking?.clicked]).toEqual([tab, 1, 2, 3]);
      await close();
      expect(pickers()).toBe(0);
    }
  });
  it("Add B-roll on a word: the same two", async () => {
    await tap(document.querySelector<HTMLElement>('[data-word="5"]'));
    await tap(all("word-broll")[0]);
    await opened();
    expect([pickers(), choices(), useBrollStore.getState().picking?.clicked]).toEqual([1, 2, 5]);
  });
  it("Android's back closes the picker, whichever step it is at, and nothing under it (P502)", async () => {
    for (const step of ["choices", "own"] as const) {
      await tap(all("broll-button")[0]);
      await opened();
      if (step === "own") await tap(all("broll-choice-own")[0]);
      act(() => { window.history.back(); });
      await vi.waitFor(async () => { await wait(10); expect(pickers()).toBe(0); }, { timeout: 5_000 });
      expect([step, all("broll-button").length, useBrollStore.getState().picking]).toEqual([step, 1, null]);
    }
  });
  it("Change on a row: straight to its clip; Choose another leads to the choices", async () => {
    act(() => { useUiStore.getState().selectTab("visuals"); });
    await wait();
    await vi.waitFor(async () => { await wait(10); expect(all("broll-times")).toHaveLength(1); }, { timeout: 5_000 });
    await tap(all("broll-times")[0]);
    await tap(all("broll-edit-change")[0]);
    await opened();
    expect(all("broll-edit")).toHaveLength(0);
    await vi.waitFor(async () => { await wait(10); expect(all("broll-add")).toHaveLength(1); }, { timeout: 5_000 });
    expect([pickers(), choices(), all("broll-timing").length]).toEqual([1, 0, 1]);
    await tap(all("broll-another")[0]);
    expect([pickers(), choices()]).toEqual([1, 2]);
  });
  it("a suggestion's search: straight to Stock, searched once", async () => {
    act(() => { useUiStore.getState().selectTab("visuals"); });
    act(() => { useBrollStore.getState().pick({ at: row.at, words: "week and", span: undefined, search: "night city" } as never); });
    await opened();
    await vi.waitFor(async () => { await wait(10); expect(m.searches).toHaveLength(1); }, { timeout: 5_000 });
    expect([pickers(), choices(), all("stock-tab").length, m.searches]).toEqual([1, 0, 1, ["night city"]]);
  });
});

it("the search starts with the word being said, is not sent by itself, and what it found stays", async () => {
  await shown(createElement(PhoneEditor, { onBack: vi.fn(), toList: false }));
  await tap(all("broll-button")[0]);
  await opened();
  await tap(all("broll-choice-stock")[0]);
  await vi.waitFor(async () => { await wait(10); expect(all("stock-words")).toHaveLength(1); }, { timeout: 5_000 });
  expect([(all("stock-words")[0] as HTMLInputElement).value.includes("week"), m.searches]).toEqual([true, []]);
  await tap(all("stock-search")[0]);
  expect(all("stock-result")).toHaveLength(1);
  const to = (label: string) => tap([...document.querySelectorAll<HTMLElement>('dialog [role="radio"]')].find((e) => e.textContent === label));
  await to("My clips");
  expect([all("asset-box").length, all("stock-tab")[0]?.closest("[hidden]") !== null]).toEqual([1, true]);
  await to("Stock");
  expect([all("asset-box").length, all("stock-result").length, m.searches.length]).toEqual([0, 1, 1]);
});

it("on a computer: the two old mounts draw it with today's tabs, the phone's draws nothing, and its file is not asked for", async () => {
  setPhoneState(PHONE_OFF);
  const asked = m.sources;
  await shown(createElement(Fragment, null, createElement(CaptionEditor), createElement(BrollRows), createElement(PhoneBrollPicker)));
  act(() => { useBrollStore.getState().pick({ at: row.at, words: "week and", span: undefined } as never); });
  await wait();
  expect([pickers(), choices(), [...document.querySelectorAll('dialog [role="tab"]')].map((e) => e.textContent)]).toEqual([1, 0, ["My clips", "Stock"]]);
  act(() => { useBrollStore.getState().pick({ at: row.at, words: "week and", span: undefined, changes: row } as never); });
  await wait();
  expect([pickers(), all("broll-add").length]).toEqual([1, 1]);
  expect(m.sources).toBe(asked);
});
