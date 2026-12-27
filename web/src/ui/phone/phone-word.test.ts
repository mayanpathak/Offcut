// @vitest-environment jsdom
// App (docs/app P483; D-1055): the word's surface around the website's own editor and its real use cases: each button leaves
// the edit and the toast that the desktop's key leaves; leaving changes nothing; a tap beside a word takes the nearest.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const did = vi.hoisted(() => ({ broll: vi.fn((): Promise<string | null> => Promise.resolve(null)), scrub: vi.fn() }));
vi.mock("../../config/features", () => ({ FEATURES: { layers: true } }));
vi.mock("../../usecases/control-preview", () => ({ pause: () => Promise.resolve(), scrub: did.scrub, seek: vi.fn() }));
vi.mock("../../usecases/edit-broll", () => ({ brollHere: did.broll }));
vi.mock("../../usecases/undo-redo", () => ({ undo: vi.fn(), redo: vi.fn() }));
vi.mock("../../usecases/review-update", async () => {
  const { useClipStore } = await import("../../state/clip-store");
  return { update: (change: (edit: never) => never) => { useClipStore.setState((s) => ({ edit: change(s.edit as never) })); return Promise.resolve(); } };
});

import { broll } from "../../copy/broll";
import { messages } from "../../copy/messages";
import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { CaptionEditor } from "../components/CaptionEditor";
import { nearWord, PhoneWordSheet } from "./PhoneWordSheet";

let root: Root;
const wait = (ms = 40) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const word = (i: number) => document.querySelector<HTMLElement>(`[data-word="${String(i)}"]`);
const field = () => document.querySelector<HTMLInputElement>('[data-testid="caption-editor"] input');
const press = async (el: HTMLElement | null) => {
  await act(async () => {
    // What a finger does to the focus: taken away, unless somebody says no.
    if (el?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })) === true) (document.activeElement as HTMLElement | null)?.blur();
    el?.click();
    await Promise.resolve();
  });
  await wait();
};
const type = (text: string) => { const at = field(); if (at !== null) at.value = text; };
const key = async (name: string) => { await act(async () => { field()?.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true })); await Promise.resolve(); }); await wait(); };
const left = () => ({ edits: useClipStore.getState().edit.word_edits, toasts: useUiStore.getState().toasts.map((t) => [t.id, t.message, t.action?.label]), open: useUiStore.getState().editingWord });
const SAID = ["we", "met", "last", "week", "and", "last", "night"];

async function fresh(edits: Record<number, string> = {}): Promise<void> {
  const words = SAID.map((text, i) => ({ text, start_ms: i * 300, end_ms: i * 300 + 250 }));
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never, chunks: [], transcript: { words, sentences: [{ words: { start: 0, end: 7 } }] } as never }, true);
  useClipStore.setState((s) => ({ edit: { ...s.edit, word_edits: edits } }));
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: "paused" }, true);
  useUiStore.setState({ ...useUiStore.getInitialState(), tab: "captions" }, true);
  await wait(0);
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  await fresh();
  act(() => { root.render(createElement("div", { onClick: nearWord }, createElement(CaptionEditor), createElement(PhoneWordSheet))); });
  await wait();
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  await wait();
});

it.each<[string, string, string, string | undefined, string | undefined, Record<number, string>]>([
  ["Done", "word-done", "Enter", "weak", undefined, {}],
  ["Next word", "word-next", "Tab", "weak", undefined, {}],
  ["Hide", "word-hide", "Enter", undefined, "", {}],
  ["Restore, a fixed word", "word-restore", "Enter", undefined, "last", { 2: "past" }],
  ["Restore, a hidden word", "word-restore", "Enter", undefined, "last", { 2: "" }],
])("%s: the same edit, the same toast and the same next word as the desktop's key", async (_, button, name, typed, desktop, edits) => {
  await fresh(edits);
  await press(word(2));
  type(typed ?? desktop ?? "");
  await key(name);
  const wanted = left();
  await fresh(edits);
  await press(word(2));
  if (typed !== undefined) type(typed);
  await press(get(button));
  expect(left()).toEqual(wanted);
  expect(wanted.toasts.length + (Object.keys(edits).length > 0 ? 1 : 0)).toBe(1);
});

it("the word's surface comes with the field, holds the focus on it, and says what each word can have", async () => {
  expect(get("phone-word")).toBeNull();
  await press(word(3));
  expect([get("phone-word") !== null, document.activeElement === field(), field()?.value, field()?.enterKeyHint]).toEqual([true, true, "week", "done"]);
  const can = () => ["word-hide", "word-restore"].map((id) => !(get(id) as HTMLButtonElement).disabled);
  expect(can()).toEqual([true, false]);
  await press(get("word-next"));
  expect([left().open, document.activeElement === field(), field()?.value]).toEqual([4, true, "and"]);
  await fresh({ 3: "" });
  await press(word(3));
  expect(can()).toEqual([false, true]);
});

it.each([
  ["Android's back", async () => { window.history.back(); await wait(); }],
  ["a tap beside it", async () => { await act(async () => { field()?.blur(); await Promise.resolve(); }); await wait(); }],
])("%s leaves the word as it was", async (_, leave) => {
  await press(word(3));
  type("weak");
  await leave();
  expect([left(), get("phone-word")]).toEqual([{ edits: {}, toasts: [], open: null }, null]);
});

it("Add B-roll: what was typed stays, then the picker for this word, or why there is no room", async () => {
  await press(word(3));
  await press(get("word-broll"));
  expect([did.broll.mock.calls, left()]).toEqual([[[3]], { edits: {}, toasts: [], open: null }]);
  const [why, line] = Object.entries(broll.noRoom)[0] ?? ["", ""];
  did.broll.mockResolvedValueOnce(why);
  await press(word(3));
  type("weak");
  await press(get("word-broll"));
  expect(left().edits).toEqual({ 3: "weak" });
  expect(left().toasts).toContainEqual(["broll", line, undefined]);
});

it("a tap beside a word takes the nearest; one far from all takes none", async () => {
  SAID.forEach((_, i) => { vi.spyOn(word(i) as HTMLElement, "getBoundingClientRect").mockReturnValue({ left: i * 40, right: i * 40 + 20, top: 0, bottom: 28 } as DOMRect); });
  const tap = async (clientX: number, clientY: number) => { await act(async () => { get("caption-editor")?.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX, clientY })); await Promise.resolve(); }); await wait(); };
  await tap(100, 90);
  expect(left().open).toBeNull();
  await tap(114, 34);
  expect(left().open).toBe(3);
  expect(did.scrub).toHaveBeenCalledWith(900);
});

it("the website's words for hiding stay behind Undo", async () => {
  await press(word(3));
  await press(get("word-hide"));
  expect(left().toasts).toEqual([["hide", messages.captions.hidden("week"), messages.editor.undo]]);
});
