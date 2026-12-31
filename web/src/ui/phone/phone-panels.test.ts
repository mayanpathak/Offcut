// @vitest-environment jsdom
// App (docs/app P485 to P487): what the phone adds around today's panels: the chosen style is brought into sight, the list
// of tracks has a surface with a way out, and "Regenerate plan" asks before it spends.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const did = vi.hoisted(() => ({ asked: 0, sound: [] as object[], answer: { ok: true } }));
vi.mock("../../config/features", () => ({ FEATURES: { ai_plan: true, finished_look: true, motion: true, music: true, layers: false, cuts: false } }));
vi.mock("../../usecases/regenerate-plan", () => ({ regeneratePlan: () => { did.asked += 1; return Promise.resolve(did.answer); }, useLatePlan: vi.fn() }));
vi.mock("../../usecases/style-thumbnails", async (real) => ({ ...(await real<object>()), refreshThumbnails: vi.fn(), forgetThumbnails: vi.fn() }));
vi.mock("../../usecases/set-sound", () => ({ setClipSound: (to: object) => { did.sound.push(to); return Promise.resolve(); }, soundRowFacts: () => Promise.resolve({ suggestion: undefined, bed: "quiet", own: [] }) }));
vi.mock("../../usecases/control-preview-sound", () => { const now = { kind: "off" }; return { onStereoState: () => () => undefined, stereoState: () => now }; });
vi.mock("../../workers/pool", () => ({ pool: {}, WorkerCallError: class extends Error {} }));

import { phoneWords } from "../../copy/phone-words";
import { soundCopy } from "../../copy/sound";
import { useClipStore } from "../../state/clip-store";
import { usePlanStore } from "../../state/plan-store";
import { usePreviewStore } from "../../state/preview-store";
import { PhoneStyle } from "./PhoneStyle";
import { PhoneVisuals } from "./PhoneVisuals";

let root: Root;
const scrolls: ScrollToOptions[] = [];
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const tick = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const tap = async (id: string) => { act(() => { get(id)?.click(); }); await tick(); };
const draw = async (what: () => React.ReactNode) => { act(() => { root.render(createElement(what)); }); await tick(20); };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(did, { asked: 0, sound: [], answer: { ok: true } });
  scrolls.length = 0;
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  Element.prototype.scrollTo = (to?: ScrollToOptions | number) => { if (typeof to === "object") scrolls.push(to); };
  // The row is 360 wide; each card 76 with 12 between, the first at 16.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function box(this: Element) {
    const li = this.closest("li");
    const at = li === null ? -1 : [...(li.parentElement?.children ?? [])].indexOf(li);
    return (at < 0 ? { left: 0, width: 360, top: 0, height: 100 } : { left: 16 + at * 88, width: 76, top: 0, height: 100 }) as DOMRect;
  });
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never }, true);
  usePreviewStore.setState({ ...usePreviewStore.getInitialState(), status: "paused", position: 0 as never }, true);
  usePlanStore.setState({ switchOn: true });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  act(() => { root.unmount(); });
  await tick();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("the chosen style stands in the middle at once, and glides there when another is chosen", async () => {
  useClipStore.setState((s) => ({ edit: { ...s.edit, style: "silk" } }));
  await draw(PhoneStyle);
  // The eleventh of eleven: 16 + 10 x 88 + 38 - 180.
  expect(scrolls).toEqual([{ left: 754, behavior: "instant" }]);
  act(() => { useClipStore.setState((s) => ({ edit: { ...s.edit, style: "bold" } })); });
  expect(scrolls.at(-1)).toEqual({ left: -38, behavior: "smooth" });
  act(() => { useClipStore.setState((s) => ({ edit: { ...s.edit, highlight_numbers: !s.edit.highlight_numbers } })); });
  expect(scrolls).toHaveLength(2);
});

it("the list of tracks has a title and a way out: the cross, Android's back, or a track, which is stored once", async () => {
  await draw(PhoneStyle);
  expect(get("phone-music")).toBeNull();
  await tap("sound-change");
  expect(get("phone-music")?.textContent).toContain(soundCopy.panel.music);
  await tap("music-close");
  expect([get("sound-list"), get("phone-music")]).toEqual([null, null]);
  await tick(30);
  await tap("sound-change");
  act(() => { window.history.back(); });
  await tick(60);
  expect([get("sound-list"), get("phone-music"), did.sound]).toEqual([null, null, []]);
  await tap("sound-change");
  await tap("sound-track-calm-lofi");
  expect([get("phone-music"), did.sound]).toEqual([null, [{ track: { kind: "library", id: "calm-lofi" } }]]);
});

it("a new plan is asked about first: No spends nothing, Yes runs today's button once", async () => {
  await draw(PhoneVisuals);
  await tap("regenerate-plan");
  expect(get("phone-ask")?.textContent).toContain(phoneWords.ask.newPlan.title);
  expect(did.asked).toBe(0);
  await tap("ask-no");
  await tick(700);
  expect([did.asked, get("ask-yes")]).toEqual([0, null]);
  await tap("regenerate-plan");
  await tap("ask-yes");
  await tick(700);
  expect([did.asked, get("ask-yes")]).toEqual([1, null]);
  // Asked again the next time.
  await tap("regenerate-plan");
  expect(did.asked).toBe(1);
  expect(get("ask-yes")).not.toBeNull();
});

it("a button that is switched off asks nothing", async () => {
  usePreviewStore.setState({ status: "locked" });
  await draw(PhoneVisuals);
  await tap("regenerate-plan");
  expect([did.asked, get("ask-yes")]).toEqual([0, null]);
});
