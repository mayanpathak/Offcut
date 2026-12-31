// @vitest-environment jsdom
// App (docs/app D-1262, P518c): with V6.11's two flags on, as the live site will have them, a phone is offered neither a new
// background nor the title behind the head, and asks for nothing of them; a computer has both, where they were.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const loaded = vi.hoisted(() => [] as string[]);
vi.mock("../../config/features", () => ({ FEATURES: { new_background: true, words_behind: true, finished_look: true, ai_plan: true } }));
vi.mock("../components/BackgroundPanel", () => { loaded.push("background"); return { BackgroundPanel: () => createElement("i", { "data-testid": "background" }) }; });
vi.mock("../components/TitleBehind", () => { loaded.push("title"); return { TitleBehind: () => createElement("i", { "data-testid": "title-behind" }) }; });
vi.mock("../components/StylePicker", () => ({ StylePicker: () => null }));
vi.mock("../components/LatePlan", () => ({ RegeneratePlanLook: () => createElement("i", { "data-testid": "after" }), useImprove: () => null }));
vi.mock("../components/CutsSection", () => ({ CutsSection: () => null }));
vi.mock("../components/RulesHookRow", () => ({ RulesHookRow: () => null }));
vi.mock("../../usecases/style-thumbnails", () => ({ refreshThumbnails: () => undefined, forgetThumbnails: () => undefined }));

import type { EditPlan } from "../../gen/domain";
import { useClipStore } from "../../state/clip-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { usePlanStore } from "../../state/plan-store";
import { PlanItemList } from "../components/PlanItemList";
import { StylePanel } from "../components/StylePanel";

let root: Root;
const has = (id: string) => document.querySelector(`[data-testid="${id}"]`) !== null;
const draw = async (what: typeof StylePanel) => {
  await act(async () => { root.render(createElement(what)); await new Promise((r) => setTimeout(r, 30)); });
};
/** One visual, so that the list has a row; without it the list is the empty one. */
const PLAN = { items: [{ id: "1", kind: "emoji", anchors: { start: 0, end: 1 }, params: { kind: "emoji", params: { word: 0, emoji: "fire", place: "under" } }, confidence: null }] } as unknown as EditPlan;

beforeEach(() => {
  usePlanStore.setState({ switchOn: true });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready" }, true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(() => {
  act(() => { root.unmount(); });
  setPhoneState(PHONE_OFF);
  vi.unstubAllGlobals();
});

it("a phone: neither, in the style tab, in a list and in an empty one; and nothing of them is fetched", async () => {
  setPhoneState({ phone: true, inApp: true });
  await draw(StylePanel);
  expect(has("highlight-numbers")).toBe(true);
  expect(has("background")).toBe(false);
  for (const plan of [undefined, PLAN]) {
    act(() => { useClipStore.setState({ plan, planKept: ["1"] } as never); });
    await draw(PlanItemList);
    expect(has("after")).toBe(true);
    expect(has("plan-items")).toBe(plan !== undefined);
    expect(has("title-behind")).toBe(false);
  }
  expect(loaded).toEqual([]);
});

it("a computer: both", async () => {
  await draw(StylePanel);
  expect(has("background")).toBe(true);
  for (const plan of [undefined, PLAN]) {
    act(() => { useClipStore.setState({ plan, planKept: ["1"] } as never); });
    await draw(PlanItemList);
    expect(has("title-behind")).toBe(true);
  }
});
