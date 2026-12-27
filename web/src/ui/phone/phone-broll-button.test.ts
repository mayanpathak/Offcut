// @vitest-environment jsdom
// App (docs/app D-1021, D-1022; P497): a tap on "B-roll" is never met with silence: the picker, or a message that says why.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ answer: "opened", asked: 0, order: [] as string[], wait: undefined as Promise<void> | undefined }));
vi.mock("../../usecases/broll-at-time", () => ({
  brollAtWatch: async () => { m.asked += 1; m.order.push("asked"); await m.wait; return m.answer; },
}));
vi.mock("./use-play", () => ({ holdStill: () => { m.order.push("still"); return Promise.resolve(); } }));

import { broll } from "../../copy/broll";
import { messages } from "../../copy/messages";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { PhoneBrollButton } from "./PhoneBrollButton";

let root: Root;
const button = () => document.querySelector<HTMLButtonElement>('[data-testid="broll-button"]');
const tap = () => act(async () => { button()?.click(); await new Promise((r) => setTimeout(r, 0)); });
const said = () => useUiStore.getState().toasts.map(({ message }) => message);
const video = (status: string) => act(() => { usePreviewStore.setState({ status: status as never }); });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(m, { answer: "opened", asked: 0, order: [], wait: undefined });
  useUiStore.setState({ ...useUiStore.getInitialState() }, true);
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: "paused" }, true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  act(() => { root.render(createElement(PhoneBrollButton)); });
});
afterEach(() => { act(() => { root.unmount(); }); });

it("stops the video, then asks; the picker needs no message", async () => {
  expect(button()?.textContent).toBe("B-roll");
  await tap();
  expect([m.order, said()]).toEqual([["still", "asked"], []]);
});
it.each([
  ["no_word", "Move back into the video."],
  ["busy", broll.box.refused.failed],
  ["too_early", broll.noRoom.too_early],
  ["over_visual", broll.noRoom.over_visual],
  ["at_join", broll.noRoom.at_join],
  ["too_many", broll.noRoom.too_many],
  ["too_short", broll.noRoom.too_short],
  ["not_played", broll.noRoom.not_played],
])("%s is said", async (answer, words) => {
  m.answer = answer;
  await tap();
  expect(said()).toEqual([words]);
});
it("two quick taps are one", async () => {
  let done = (): void => undefined;
  m.wait = new Promise((r) => { done = r; });
  await tap();
  await tap();
  expect(m.asked).toBe(1);
  await act(async () => { done(); await Promise.resolve(); });
  await tap();
  expect(m.asked).toBe(2);
});
it("during an export it is off and says why; without a picture it is off", async () => {
  video("locked");
  expect(button()?.getAttribute("aria-disabled")).toBe("true");
  await tap();
  expect(m.asked).toBe(0);
  act(() => { button()?.focus(); });
  expect(document.body.textContent).toContain(messages.editor.availableAfterExport);
  video("detached");
  expect(button()?.disabled).toBe(true);
});
