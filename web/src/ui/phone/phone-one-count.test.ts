// @vitest-environment jsdom
// App (docs/app P524; D-1020, §12.3b): what one video takes of the month's stylings, before it is taken: under the choice, and
// before a new plan; and that the AI did not reach a part, wherever the person is in the editor.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const did = vi.hoisted(() => ({ flags: { director: true, ai_plan: true, shorts_control: true, finished_look: false }, read: vi.fn(() => Promise.resolve(null)), can: vi.fn(() => true) }));
vi.mock("../../config/features", () => ({ FEATURES: did.flags }));
vi.mock("../../usecases/read-meter", () => ({ readMeter: did.read }));
vi.mock("../../usecases/one-video", async (real) => ({ ...(await real<object>()), canBeOneVideo: did.can, roomForOneVideo: () => Promise.resolve(true), startOneVideo: vi.fn() }));
vi.mock("../components/SourceGate", () => ({ SourceGate: () => null }));
vi.mock("../components/PlanItemList", () => ({ PlanItemList: () => createElement("button", { "data-testid": "regenerate-plan" }) }));
vi.mock("../components/TextExtrasPanel", () => ({ TextExtrasPanel: () => null }));

import { phoneWords } from "../../copy/phone-words";
import { useClipStore } from "../../state/clip-store";
import { useMeterStore } from "../../state/meter-store";
import { usePlanStore } from "../../state/plan-store";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";
import { noteMissing, stylingsFor } from "../../usecases/one-video-plan";
import { PhoneGate } from "./PhoneChoice";
import { PhoneVisuals } from "./PhoneVisuals";

const words = phoneWords.oneVideo;
let root: Root;
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const gate = async (durationMs: number) => {
  useSourceStore.setState({ status: "gated", gate: { reason: "ready" }, info: { duration: durationMs } } as never);
  act(() => { root.render(createElement(PhoneGate, { onSignIn: () => undefined })); });
  await settle();
  return get("one-video-uses")?.textContent;
};
const month = (used: number, limit: number, stopped = false) => { useMeterStore.setState({ on: true, usage: { requests: { used: 0, limit: 10 }, styling: { used, limit }, stopped } }); };
const visuals = async (kind: "model" | "rules" = "model") => {
  useClipStore.setState({ plan: { source: { kind }, items: [] }, transcript: { words: [{ end_ms: 171_000 }] } } as never);
  act(() => { root.render(createElement(PhoneVisuals)); });
  await settle();
};
const openOne = (ms: number) => { useShortsStore.setState({ sourceId: "s", open: 0, rows: [{ sourceId: "s", shortId: 0, spec: { assembly: { parts: [{ src: { start: 0, end: ms } }] } } }] } as never); };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.assign(did.flags, { ai_plan: true });
  did.read.mockClear();
  localStorage.clear();
  usePlanStore.setState({ switchOn: true });
  useMeterStore.setState(useMeterStore.getInitialState(), true);
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never }, true);
  useShortsStore.setState(useShortsStore.getInitialState(), true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  act(() => { root.unmount(); });
  await settle();
  vi.unstubAllGlobals();
});

it("one styling a section: 91 s, 171 s, 256 s, 300 s; one for a clip", () => {
  expect([91_000, 171_000, 256_000, 300_000, 90_000, 0].map(stylingsFor)).toEqual([2, 3, 4, 4, 1, 1]);
});

describe("under One video", () => {
  it("the person's own numbers, read when the question comes", async () => {
    month(3, 40);
    expect(await gate(171_000)).toBe("Uses about 3 of your 40 stylings this month.");
    expect(did.read).toHaveBeenCalledTimes(1);
    act(() => { month(3, 300); });
    expect(get("one-video-uses")?.textContent).toBe("Uses about 3 of your 300 stylings this month.");
  });

  it.each([
    ["the numbers are not known", () => undefined],
    ["the AI is off", () => { month(3, 40); usePlanStore.setState({ switchOn: false }); }],
    ["there is no AI plan at all", () => { month(3, 40); did.flags.ai_plan = false; }],
    ["none are left, so none are used", () => { month(40, 40); }],
    ["the AI stands still", () => { month(3, 40, true); }],
  ])("no line when %s", async (_, make) => {
    make();
    expect(await gate(171_000)).toBeUndefined();
    expect(get("choose-one")).not.toBeNull();
  });
});

describe("in the Visuals tab", () => {
  it("a new plan of one video says what it takes; a short's does not", async () => {
    openOne(171_000);
    await visuals();
    act(() => { get("regenerate-plan")?.click(); });
    await settle();
    expect(get("phone-ask")?.textContent).toContain(`${phoneWords.ask.newPlan.body} ${words.newPlanUses(3)}`);
    act(() => { get("ask-no")?.click(); openOne(60_000); });
    await settle(700);
    act(() => { get("regenerate-plan")?.click(); });
    await settle();
    expect(get("phone-ask")?.textContent).toContain(phoneWords.ask.newPlan.body);
    expect(get("phone-ask")?.textContent).not.toContain("stylings");
  });

  it("the AI did not reach a part: said for this video, until a whole plan; not of a plan by the rules", async () => {
    openOne(171_000);
    noteMissing(1);
    await visuals();
    expect(get("one-video-missing")?.textContent).toBe(words.missing);
    await visuals("rules");
    expect(get("one-video-missing")).toBeNull();
    noteMissing(0);
    await visuals();
    expect(get("one-video-missing")).toBeNull();
    // Another video's count is not this one's.
    noteMissing(1);
    useShortsStore.setState({ sourceId: "other" as never });
    await visuals("rules");
    await visuals();
    expect(get("one-video-missing")).toBeNull();
  });
});
