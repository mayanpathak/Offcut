// @vitest-environment jsdom
// App (docs/app P480): the controls under the video, on the real preview store and a video that takes its time: what the
// button says at once, a tap that comes too early, the scrub bar with the finger on it, one frame and a long press.
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const v = vi.hoisted(() => ({ said: [] as string[], slow: [] as (() => void)[], isSlow: false }));
vi.mock("../../usecases/control-preview", async () => {
  const { usePreviewStore } = await import("../../state/preview-store");
  const now = () => usePreviewStore.getState().status;
  const later = () => (v.isSlow ? new Promise<void>((r) => { v.slow.push(r); }) : Promise.resolve());
  let after = false;
  let stopping = false;
  // As the real one: a second pause answers at once, while the first is on its way.
  const pause = async () => { if (stopping || now() !== "playing") return; v.said.push("pause"); stopping = true; await later(); stopping = false; if (now() === "playing") usePreviewStore.setState({ status: "paused" }); };
  return {
    pause,
    play: async () => { v.said.push("play"); await later(); if (now() === "paused" || now() === "stopped") usePreviewStore.setState({ status: "playing", playedOnce: true }); },
    stepFrame: (by: number) => { if (now() !== "playing") v.said.push(`step ${String(by)}`); return Promise.resolve(); },
    seekStart: async () => { v.said.push("take"); after = now() === "playing"; if (after) await pause(); if (now() === "paused") usePreviewStore.setState({ status: "seeking" }); },
    scrub: (ms: number) => { v.said.push(`to ${String(Math.round(ms))}`); usePreviewStore.setState({ position: ms as never }); return Promise.resolve(); },
    seekDone: () => { v.said.push("let go"); if (now() === "seeking") usePreviewStore.setState({ status: after ? "playing" : "paused" }); return Promise.resolve(); },
  };
});
// The video with the phone's fingers on it (P484); under them is always the picture, never a word.
vi.mock("../components/PreviewPlayer", async () => ({ PreviewPlayer: (await import("./PhonePreviewTouch")).PhonePreviewTouch }));
vi.mock("../../workers/pool", () => ({ pool: { render: { hitTest: () => Promise.resolve({ kind: "video" }) } }, WorkerCallError: class extends Error {} }));
vi.mock("../components/ToastHost", () => ({ stepHistory: vi.fn() }));

import { useClipStore } from "../../state/clip-store";
import { NO_INTAKE, useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { PhoneTransport } from "./PhoneTransport";
import { PhoneVideo } from "./PhoneVideo";

let root: Root;
const box = { current: null };
const tick = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const tap = async (id: string) => { act(() => { get(id)?.click(); }); await tick(); };
const label = () => get("play")?.getAttribute("aria-label");
const video = async (state: Partial<ReturnType<typeof usePreviewStore.getState>>) => { act(() => { usePreviewStore.setState(state); }); await tick(); };
const finger = (id: string, type: string, clientX = 0, clientY = 0, more: PointerEventInit = {}) => act(async () => {
  get(id)?.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, isPrimary: true, button: 0, clientX, clientY, ...more }));
  await Promise.resolve();
});
const answer = async () => { v.slow.shift()?.(); await tick(); };

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(v, { said: [], slow: [], isSlow: false });
  Element.prototype.setPointerCapture = vi.fn();
  // The line is 100 px long, a button 48.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 100, bottom: 48, width: 100, height: 48 } as DOMRect);
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never, clipInfo: { duration: 10_000 } as never }, true);
  useIntakeStore.setState(NO_INTAKE);
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: "stopped", position: 0 as never }, true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  act(() => { root.render(createElement(Fragment, null, createElement(PhoneVideo, { box }), createElement(PhoneTransport))); });
  await tick();
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  vi.restoreAllMocks();
});

it("the button answers at once, before the video does", async () => {
  v.isSlow = true;
  await tap("play");
  expect([label(), usePreviewStore.getState().status]).toEqual(["Pause", "stopped"]);
  await answer();
  expect(usePreviewStore.getState().status).toBe("playing");
  await tap("play");
  expect([label(), usePreviewStore.getState().status]).toEqual(["Play", "playing"]);
  await answer();
  expect(usePreviewStore.getState().status).toBe("paused");
});

it("the last tap counts, also while the video is still starting", async () => {
  v.isSlow = true;
  await tap("play");
  await tap("play");
  expect(label()).toBe("Play");
  await answer();
  await answer();
  expect([label(), usePreviewStore.getState().status]).toEqual(["Play", "paused"]);
});

it("a tap before the video is there is remembered, and a second one takes it back", async () => {
  await video({ status: "detached" });
  await tap("play");
  expect([label(), v.said]).toEqual(["Pause", []]);
  await video({ status: "stopped" });
  expect([label(), v.said]).toEqual(["Pause", ["play"]]);
  await video({ status: "detached" });
  await tap("play");
  await tap("play");
  await video({ status: "stopped" });
  expect([label(), v.said]).toEqual(["Play again", ["play"]]);
});

it("a clip that failed, or an export, ends what was asked for", async () => {
  await video({ status: "detached" });
  await tap("play");
  await act(async () => { useClipStore.setState({ failure: { code: "E_GPU_INIT" } as never }); await Promise.resolve(); });
  expect(label()).toBe("Play");
  await video({ status: "locked" });
  await tap("play");
  expect([label(), v.said]).toEqual(["Play", []]);
});

it("a tap on the video plays and pauses; a drag and a second finger do not", async () => {
  await finger("preview-touch", "pointerdown", 50, 50);
  await finger("preview-touch", "pointerup", 52, 51);
  await tick();
  expect(usePreviewStore.getState().status).toBe("playing");
  await finger("preview-touch", "pointerdown", 50, 50);
  await finger("preview-touch", "pointermove", 50, 80);
  await finger("preview-touch", "pointerup", 50, 80);
  await finger("preview-touch", "pointerdown", 50, 50);
  await finger("preview-touch", "pointerdown", 90, 50, { pointerId: 2, isPrimary: false });
  await finger("preview-touch", "pointerup", 50, 50);
  await tick();
  expect(v.said).toEqual(["play"]);
});

it("the scrub bar is taken anywhere, shows the newest place, and what played plays on", async () => {
  await video({ status: "playing" });
  v.isSlow = true;
  await finger("preview-scrub", "pointerdown", 20);
  await finger("preview-scrub", "pointermove", 40);
  await finger("preview-scrub", "pointermove", 70);
  // The time follows the finger while the video is still stopping, and nothing is asked of it yet.
  expect(get("preview-time")?.textContent).toBe("0:07");
  expect(v.said).toEqual(["take", "pause"]);
  await answer();
  expect(v.said.slice(2)).toEqual(["to 7000"]);
  await finger("preview-scrub", "pointermove", 500);
  expect(get("preview-scrub")?.getAttribute("aria-valuenow")).toBe("10000");
  await finger("preview-scrub", "pointerup", 500);
  await tick();
  expect(v.said.at(-1)).toBe("let go");
  expect(usePreviewStore.getState().status).toBe("playing");
});

it("an arrow key moves the place by a second, for a screen reader", async () => {
  await act(async () => { get("preview-scrub")?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); await Promise.resolve(); });
  expect(v.said).toEqual(["to 1000"]);
});

it("one tap is one frame, and a playing video stands still for it", async () => {
  await video({ status: "playing" });
  await tap("step-back");
  expect(v.said).toEqual(["pause", "step -1"]);
});

it("a step and a scrub right after the tap that stops it wait for the stop, and are not lost", async () => {
  await video({ status: "playing" });
  v.isSlow = true;
  await finger("preview-touch", "pointerdown", 50, 50);
  await finger("preview-touch", "pointerup", 50, 50);
  await tap("step-forward");
  expect([label(), v.said]).toEqual(["Play", ["pause"]]);
  await answer();
  expect(v.said).toEqual(["pause", "step 1"]);
  await video({ status: "playing" });
  await tap("play");
  await finger("preview-scrub", "pointerdown", 30);
  await answer();
  await finger("preview-scrub", "pointerup", 30);
  await tick();
  expect(v.said.slice(2)).toEqual(["pause", "take", "to 3000", "let go"]);
  // It was stopped by the person: the scrub does not start it.
  expect(usePreviewStore.getState().status).toBe("paused");
});

it.each([["lifted", "pointerup", 10], ["off the button", "pointermove", 300]])("a long press repeats until the finger is %s, and its end is no tap", async (_, type, x) => {
  await finger("step-forward", "pointerdown", 10, 10);
  await tick(700);
  const steps = v.said.length;
  expect(steps).toBeGreaterThan(2);
  await finger("step-forward", type, x, 10);
  await tap("step-forward");
  await tick(250);
  expect(v.said.length).toBeLessThanOrEqual(steps + 1);
  await finger("step-forward", "pointerdown", 10, 10);
  await finger("step-forward", "pointerup", 10, 10);
  const before = v.said.length;
  await tap("step-forward");
  expect(v.said.length).toBe(before + 1);
});
