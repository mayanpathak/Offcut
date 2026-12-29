// @vitest-environment jsdom
// The switch "Title behind you" (v6.11implementation D-1204, §10.5; P601): where it stands, and each sentence of the table
// word for word, with the state that brings it.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId } from "../../gen/domain";
import type { Title } from "../../state/background-store";

const m = vi.hoisted(() => ({ has: true, did: [] as string[] }));
vi.mock("../../usecases/title-behind", () => ({
  hasTitle: () => m.has,
  lookAtTitle: () => Promise.resolve(),
  seeTitle: () => Promise.resolve(void m.did.push("see")),
  setTitleBehind: (on: boolean, isAnew = false) => Promise.resolve(void m.did.push(`${on ? "on" : "off"}${isAnew ? " anew" : ""}`)),
}));

const { setBake, setTitle, show, useBackgroundStore } = await import("../../state/background-store");
const { useClipStore } = await import("../../state/clip-store");
const { useEntitlementStore } = await import("../../state/entitlement-store");
const { usePreviewStore } = await import("../../state/preview-store");
const { TitleBehind } = await import("./TitleBehind");

const CLIP = ({ id: "a" } as unknown as { id: ClipId }).id;
const plan = (kind: "creator" | "free") => useEntitlementStore.setState({ claims: { v: 1, sub: "a", plan: kind, free_exports_remaining: 2, period_end: 9e9, iat: 0, exp: 9e9 } as never });
let host: HTMLElement;
let root: Root;
const draw = (place: "visuals" | "background" = "visuals") => act(() => root.render(createElement(TitleBehind, { place })));
const at = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const knob = () => host.querySelector<HTMLElement>('[role="switch"]');
const press = (el: HTMLElement | null) => act(() => el?.click());
const is = (title: Partial<Omit<Title, "clipId">>) => act(() => setTitle(CLIP, title));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  for (const store of [useBackgroundStore, useClipStore, useEntitlementStore, usePreviewStore]) {
    (store as { setState(s: unknown, replace: true): void; getInitialState(): unknown }).setState(store.getInitialState(), true);
  }
  Object.assign(m, { has: true, did: [] });
  useClipStore.setState({ clipId: CLIP, status: "ready" });
  show({ clipId: CLIP, background: null });
  plan("creator");
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("where it stands", () => {
  it("only for a short with an opening title; in the panel only for the new room on the screen", () => {
    draw();
    expect(host.textContent).toContain("Title behind you");
    draw("background");
    expect(host.textContent).toBe("");
    act(() => show({ clipId: CLIP, background: { id: "x" } }));
    expect(host.textContent).toContain("Title behind you");
    act(() => show({ clipId: CLIP, background: { id: "x" }, owed: "gone" }));
    expect(host.textContent).toBe("");
    m.has = false;
    draw();
    expect(host.textContent).toBe("");
  });
});

describe("the switch, on Creator", () => {
  it("off on the own room says what the first time costs; later how long; with cutouts nothing", () => {
    draw();
    expect(knob()?.getAttribute("aria-checked")).toBe("false");
    expect(at("title-once")?.textContent).toBe("To do this, Offcut first loads its cut-out tool (15 MB). Offcut cuts you out for this once.");
    act(() => useBackgroundStore.setState({ titleMs: 11_400 }));
    expect(at("title-once")?.textContent).toBe("About 12 seconds, once.");
    is({ hasCutouts: true });
    expect(at("title-once")).toBeNull();
    press(knob());
    is({ on: true, state: "behind" });
    expect([knob()?.getAttribute("aria-checked"), at("title-why"), at("title-again")]).toEqual(["true", null, null]);
    press(knob());
    expect(m.did).toEqual(["on", "off"]);
  });

  it("while it is cut out: how long is left, and a way out", () => {
    const end = vi.fn();
    draw();
    act(() => setBake({ clipId: CLIP, stage: "title", done: 0, total: 90, end }));
    expect(host.textContent).toContain("Cutting you out for the title…");
    expect(at("title-once")).toBeNull();
    act(() => setBake({ clipId: CLIP, stage: "title", done: 40, total: 90, leftMs: 7_300, end }));
    expect(host.textContent).toContain("Cutting you out for the title… about 8 seconds left");
    expect(knob()?.getAttribute("aria-checked")).toBe("true");
    press(knob());
    expect(m.did).toEqual([]);
    press(at("title-cancel"));
    expect(end).toHaveBeenCalledOnce();
  });

  it.each<[NonNullable<Title["state"]>, string, boolean]>([
    ["too_close", "Too much of this title would be hidden behind you, so it stays in front.", false],
    ["no_reach", "The title does not reach you here, so it stays in front.", false],
    ["other_shot", "The title stays in front here, because your picture is shown differently at the start.", false],
    ["in_the_way", "The progress bar or another visual is in that place, so the title stays in front.", false],
    ["other_seconds", "You changed the start of this short.", true],
    ["refused", "This computer cannot put the title behind you, so it stays in front.", false],
    ["unreadable", "The title stays in front. Try again.", true],
  ])("in front because of %s", (state, words, again) => {
    draw();
    is({ on: true, hasCutouts: true, state });
    expect(at("title-why")?.textContent).toBe(words);
    expect(at("title-again")?.textContent ?? null).toBe(again ? "Put it behind again" : null);
    if (again) {
      press(at("title-again"));
      expect(m.did).toEqual(["on anew"]);
    }
    // Switched off, nobody is told why it is in front.
    is({ on: false });
    expect(at("title-why")).toBeNull();
  });

  it.each<[NonNullable<Title["ended"]>, string]>([
    ["too_big", "The start of this short is too long for this, so the title stays in front."],
    ["no_gpu", "This computer cannot put the title behind you, so it stays in front."],
    ["weights", "The tool could not be loaded. Check your connection and try again."],
    ["gpu_lost", "Your computer stopped the work. Try again."],
    ["held_elsewhere", "This short is open in another tab. Close it there, then open the short again."],
    ["failed", "The title stays in front. Try again."],
    ["busy", "The title stays in front. Try again."],
  ])("the cut-out ended: %s", (ended, words) => {
    draw();
    is({ ended });
    expect(at("title-why")?.textContent).toBe(words);
  });
});

describe("on Free", () => {
  it("no switch: \"See it\", then the picture and the sentence", () => {
    plan("free");
    draw();
    expect(knob()).toBeNull();
    expect(at("title-see")?.textContent).toContain("See it");
    press(at("title-see"));
    expect(m.did).toEqual(["see"]);
    HTMLCanvasElement.prototype.getContext = (() => ({ drawImage: () => undefined })) as never;
    is({ still: { width: 360, height: 640, close: () => undefined }, hasCutouts: true });
    expect(host.querySelector("canvas")?.getAttribute("aria-label")).toBe("Your title behind you");
    expect(host.textContent).toContain("Exporting it is part of Creator.");
    is({ still: undefined, state: "too_close" });
    expect(at("title-why")?.textContent).toContain("would be hidden behind you");
    expect(at("title-again")).toBeNull();
  });
});
