// @vitest-environment jsdom
// App (docs/app P484): the fingers on the video, on the desktop's own hit rules, snaps and store calls. The video is 1,000 px
// high and wide here, so a pixel is a thousandth of it; the captions' track is 390 to 1,304 of 1,920.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

interface Stand { hit: { kind: string; word?: number } | "busy"; asked: [number, number][]; stored: [string, number][]; toggled: number; held: number; slow: Promise<void> | null }
const v = vi.hoisted(() => { const now: Stand = { hit: { kind: "video" }, asked: [], stored: [], toggled: 0, held: 0, slow: null }; return now; });
vi.mock("../../workers/pool", () => {
  class WorkerCallError extends Error {}
  return {
    WorkerCallError,
    pool: { render: { hitTest: async ({ x, y }: { x: number; y: number }) => { v.asked.push([x, y]); await v.slow; if (v.hit === "busy") { v.hit = { kind: "captions" }; throw new WorkerCallError(); } return v.hit; } } },
  };
});
vi.mock("../../usecases/review-update", async () => {
  const { useClipStore } = await import("../../state/clip-store");
  return {
    // One call is one step of the history.
    update: (change: (e: object) => object, _part: string, what: string) => { useClipStore.setState((s) => ({ edit: change(s.edit) as never })); v.stored.push([what, Number((useClipStore.getState().edit as unknown as Record<string, number>)[what]?.toFixed(3))]); return Promise.resolve(); },
  };
});
vi.mock("./use-play", async () => {
  const { usePreviewStore } = await import("../../state/preview-store");
  return { togglePlaying: () => { v.toggled += 1; }, holdStill: () => { v.held += 1; usePreviewStore.setState({ status: "paused" }); return Promise.resolve(); } };
});
vi.mock("../hooks/use-broll-report", () => ({ useSpeakerHidden: () => hidden }));

import { useClipStore } from "../../state/clip-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { PreviewGestures } from "../components/PreviewGestures";
import { PhonePreviewTouch } from "./PhonePreviewTouch";

let hidden = false;
let root: Root;
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const tick = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const finger = async (type: string, clientX: number, clientY: number, more: PointerEventInit = {}) => {
  act(() => { get("preview-touch")?.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, isPrimary: true, button: 0, clientX, clientY, ...more })); });
  await tick();
};
const down = (x: number, y: number) => finger("pointerdown", x, y);
const move = (x: number, y: number) => finger("pointermove", x, y);
const up = (x: number, y: number) => finger("pointerup", x, y);
const top = () => get("caption-ghost")?.style.getPropertyValue("--top");
const wide = { duration: 10_000, display_width: 1920, display_height: 1080 };
const tall = { duration: 10_000, display_width: 1080, display_height: 1920 };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(v, { hit: { kind: "video" }, asked: [], stored: [], toggled: 0, held: 0, slow: null });
  hidden = false;
  Element.prototype.setPointerCapture = vi.fn();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 1000, bottom: 1000, width: 1000, height: 1000 } as DOMRect);
  const start = useClipStore.getInitialState();
  useClipStore.setState({ ...start, status: "ready", clipId: "c" as never, clipInfo: tall as never, edit: { ...start.edit, caption_position: 0.8, crop_offset: 0 } }, true);
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: "paused", position: 0 as never }, true);
  useUiStore.setState({ ...useUiStore.getInitialState(), tab: "style" }, true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  act(() => { root.render(createElement(PhonePreviewTouch)); });
});
afterEach(() => {
  act(() => { root.unmount(); });
  setPhoneState(PHONE_OFF);
  vi.restoreAllMocks();
});

it("a tap on the picture or beside the words plays, a tap on a word opens it on the Captions tab", async () => {
  await down(500, 300); await up(504, 305);
  v.hit = { kind: "captions" };
  await down(500, 600); await up(500, 600);
  expect([v.toggled, useUiStore.getState().editingWord]).toEqual([2, null]);
  v.hit = { kind: "word", word: 3 };
  await down(500, 600); await up(500, 607);
  expect([v.toggled, useUiStore.getState().tab, useUiStore.getState().editingWord]).toEqual([2, "captions", 3]);
  expect(v.stored).toEqual([]);
});

it("the mouse event made out of that tap does not take the word's focus; the next tap leaves the word and plays nothing", async () => {
  const mouse = () => { const e = new MouseEvent("mousedown", { bubbles: true, cancelable: true }); act(() => { get("preview-touch")?.dispatchEvent(e); }); return e.defaultPrevented; };
  v.hit = { kind: "word", word: 3 };
  await down(500, 600); await up(500, 600);
  expect(mouse()).toBe(true);
  await down(500, 200);
  expect(mouse()).toBe(false);
  await up(500, 200);
  expect(v.toggled).toBe(0);
});

it("a playing video stops at a tap, on a word too", async () => {
  usePreviewStore.setState({ status: "playing" });
  v.hit = { kind: "word", word: 3 };
  await down(500, 600); await up(500, 600);
  expect([v.toggled, v.asked, useUiStore.getState().editingWord]).toEqual([1, [], null]);
});

it("7 px is a tap, 8 px a drag, and a held finger neither", async () => {
  await down(500, 300); await move(500, 307); await up(500, 307);
  expect(v.toggled).toBe(1);
  await down(500, 300); await move(500, 308); await up(500, 300);
  await down(500, 300); await tick(420); await up(500, 300);
  expect([v.toggled, v.stored]).toEqual([1, []]);
});

it.each(["captions", "word"])("the captions follow a finger that starts on the %s, land on a snap within 16 px, and are stored once", async (kind) => {
  v.hit = { kind, word: 3 };
  await down(500, 580); await move(500, 540);
  // The centre was at 203.1 + 0.8 x 476.0 = 584.0; the block is 145.8 high.
  expect([top(), get("snap-guide")]).toEqual([expect.stringMatching(/^47\.1/), null]);
  await move(500, 480);
  // 484.0 is 19 px from Middle (464.9): not there yet. 480.0 is 15 px from it: on it.
  expect(get("snap-guide")).toBeNull();
  await move(500, 476);
  expect(get("snap-guide")?.style.getPropertyValue("--top")).toMatch(/^46\.4/);
  expect(v.stored).toEqual([]);
  await up(500, 476);
  expect([v.stored, v.toggled, get("caption-ghost"), useUiStore.getState().editingWord]).toEqual([[["caption_position", 0.55]], 0, null, null]);
});

it("the captions stop at the ends of their track", async () => {
  v.hit = { kind: "captions" };
  await down(500, 580); await move(500, 0); await up(500, 0);
  expect(v.stored).toEqual([["caption_position", 0]]);
});

it("a wide video follows the finger sideways and is stored once; an upright one does not move", async () => {
  await down(500, 300); await move(400, 300); await up(400, 300);
  expect(v.stored).toEqual([]);
  useClipStore.setState({ clipInfo: wide as never });
  await down(500, 300); await move(450, 300); await move(400, 330);
  expect(get("frame-outline")).not.toBeNull();
  await up(400, 330);
  // The window is 0.316 of the source: a tenth of the picture is 0.0926 of the offset.
  expect([v.stored, get("frame-outline")]).toEqual([[["crop_offset", 0.093]], null]);
});

it("nothing moves under a B-roll, nor the picture of a split frame", async () => {
  useClipStore.setState({ clipInfo: wide as never });
  v.hit = { kind: "picture" };
  await down(500, 300); await move(400, 300); await up(400, 300);
  hidden = true;
  act(() => { root.render(createElement(PhonePreviewTouch, { key: "again" })); });
  v.hit = { kind: "video" };
  await down(500, 300); await move(400, 300); await up(400, 300);
  expect([v.stored, v.toggled]).toEqual([[], 0]);
});

it("a second finger, a lost finger and an export drop the drag: nothing is stored", async () => {
  v.hit = { kind: "captions" };
  const begin = async () => { await down(500, 580); await move(500, 500); expect(get("caption-ghost")).not.toBeNull(); };
  await begin(); await finger("pointerdown", 200, 200, { pointerId: 2, isPrimary: false });
  expect(get("caption-ghost")).toBeNull();
  await up(500, 500);
  await begin(); await finger("pointercancel", 500, 500);
  await begin(); act(() => { usePreviewStore.setState({ status: "locked" }); });
  await up(500, 500);
  expect([v.stored, v.toggled]).toEqual([[], 0]);
});

it("a drag on the captions of a playing video stops it first; elsewhere on an upright video it plays on", async () => {
  usePreviewStore.setState({ status: "playing" });
  v.hit = { kind: "captions" };
  await down(500, 200); await move(500, 260); await up(500, 260);
  expect([v.held, v.asked]).toEqual([0, []]);
  await down(500, 580); await move(500, 560); await move(500, 540); await up(500, 540);
  expect([v.held, v.asked, v.stored]).toEqual([1, [[0.5, 0.58]], [["caption_position", 0.716]]]);
});

it("asks again when the video was being drawn, and a drag waits for the answer without a jump", async () => {
  v.hit = "busy";
  await down(500, 580); await move(500, 540);
  expect([v.asked.length, get("caption-ghost") === null]).toEqual([2, false]);
  await finger("pointercancel", 500, 540);
  let free = (): void => undefined;
  v.slow = new Promise((r) => { free = r; });
  await down(500, 580); await move(500, 540); await move(500, 520);
  expect(get("caption-ghost")).toBeNull();
  free(); await tick();
  expect(top()).toMatch(/^45\.1/);
  await up(500, 520);
  expect(v.stored).toEqual([["caption_position", 0.674]]);
});

it("stands in for the mouse's layer, which is not there on a phone and is as before on a computer", () => {
  act(() => { root.render(createElement(PreviewGestures)); });
  expect([get("preview-pointer"), get("caption-handle")].every((e) => e !== null)).toBe(true);
  setPhoneState({ phone: true, inApp: false });
  act(() => { root.render(createElement("div", null, createElement(PreviewGestures))); });
  expect(document.getElementById("root")?.innerHTML).toBe("<div></div>");
});
