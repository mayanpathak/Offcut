// @vitest-environment jsdom
// The quiet lines beside Export (v6.11implementation D-1207, §10.3; P590): for whom each is said and when it goes, in
// the editor and in the bar of a batch; and what the panel offers in the place of "Apply" on Free.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { backgroundDone, backgroundExport, backgroundPanel } from "../../copy/background";
import type { ClipId } from "../../gen/domain";

const m = vi.hoisted(() => ({ asked: 0 }));
vi.mock("../../config/features", async (original) => {
  const real = await original<typeof import("../../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, new_background: true, brand_kit: false } };
});
vi.mock("../../usecases/start-export", () => ({ startExport: vi.fn(), confirmLastExport: vi.fn(), closeGate: vi.fn() }));
vi.mock("../../usecases/export-delivery", () => ({ downloadWaiting: vi.fn() }));
vi.mock("../../usecases/export-shorts", () => ({ beginExport: vi.fn(), confirmExport: vi.fn(), retryFailed: vi.fn(), closeExport: vi.fn(), exportsLeft: () => null, keptShorts: (rows: unknown[]) => rows }));
vi.mock("../../usecases/drawn-media", () => ({ freshClaims: () => Promise.resolve(void (m.asked += 1)) }));
vi.mock("../../usecases/apply-background", () => ({
  lookAtRoom: () => Promise.resolve(),
  spareCut: () => undefined,
  roomBytes: () => 24e6,
  minutesOf: () => 1,
  drawingMs: () => 1,
  deleteBackground: () => Promise.resolve(),
  ownRoom: () => Promise.resolve(),
  newRoomAgain: () => Promise.resolve(),
  changeIt: () => Promise.resolve(),
}));
vi.mock("../../usecases/still-background", async (original) => ({
  ...(await original<typeof import("../../usecases/still-background")>()),
  refuseEarly: () => Promise.resolve(),
  closeStill: () => undefined,
}));

const { useAuthStore } = await import("../../state/auth-store");
const { setPanel, setTitle, show, useBackgroundStore } = await import("../../state/background-store");
const { useClipStore } = await import("../../state/clip-store");
const { useEntitlementStore } = await import("../../state/entitlement-store");
const { useShortsStore } = await import("../../state/shorts-store");
const { ExportButton } = await import("./ExportButton");
const { ExportShortsBar } = await import("./ExportShortsBar");
const { BackgroundPanel } = await import("./BackgroundPanel");
await import("./BackgroundExportNote");

const CLIP = ({ id: "a" } as unknown as { id: ClipId }).id;
const ROOM = { id: "00112233445566ff" };
const plan = (kind: "creator" | "free") => useEntitlementStore.setState({ claims: { v: 1, sub: "a", plan: kind, free_exports_remaining: 2, period_end: 9e9, iat: 0, exp: 9e9 } as never });
let host: HTMLElement;
let root: Root;
const settle = (step: () => void = () => undefined) =>
  act(async () => {
    step();
    await new Promise((resolve) => setTimeout(resolve, 5));
  });
const at = (id: string) => host.querySelector(`[data-testid="${id}"]`);
const draw = (...parts: (() => unknown)[]) =>
  settle(() => {
    root.render(createElement(MemoryRouter, null, ...parts.map((part) => createElement(part as () => null))));
  });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  for (const store of [useAuthStore, useBackgroundStore, useClipStore, useEntitlementStore, useShortsStore]) {
    (store as { setState(s: unknown, replace: true): void; getInitialState(): unknown }).setState(store.getInitialState(), true);
  }
  m.asked = 0;
  useAuthStore.setState({ status: "signed_in" });
  useClipStore.setState({ clipId: CLIP, status: "ready", clipInfo: { duration: 14_000, display_width: 1920, display_height: 1080 } as never });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await settle(() => {
    root.unmount();
  });
  host.remove();
  vi.unstubAllGlobals();
});

describe("beside Export in the editor", () => {
  const note = () => at("background-export-note")?.textContent ?? null;

  it("nothing for a short without a background, on either plan", async () => {
    plan("creator");
    show({ clipId: CLIP, background: null });
    await draw(ExportButton);
    expect(note()).toBeNull();
    await settle(() => plan("free"));
    expect(note()).toBeNull();
  });

  it("Creator with the new room: the line about labels; the own room, or a file that is gone: nothing", async () => {
    plan("creator");
    show({ clipId: CLIP, background: ROOM });
    await draw(ExportButton);
    expect(note()).toBe(backgroundExport.label);
    await settle(() => show({ clipId: CLIP, background: ROOM, owed: "gone" }));
    expect(note()).toBeNull();
    await settle(() => show({ clipId: CLIP, background: null }));
    expect(note()).toBeNull();
  });

  it("Free: this export shows the own room, once one was made or looked at; it comes and goes with the plan", async () => {
    plan("free");
    show({ clipId: CLIP, background: ROOM, owed: "plan" });
    await draw(ExportButton);
    expect(note()).toBe(backgroundExport.free);
    await settle(() => {
      plan("creator");
      show({ clipId: CLIP, background: ROOM });
    });
    expect(note()).toBe(backgroundExport.label);
    await settle(() => {
      plan("free");
      show({ clipId: CLIP, background: null });
      setPanel(CLIP, { still: { picture: { close: () => undefined } } as never });
    });
    expect(note()).toBe(backgroundExport.free);
  });

  // P601 (D-1207): a title that was to stand behind the person.
  it("Free, a title that is on or was looked at behind: it is in front in this export", async () => {
    plan("free");
    show({ clipId: CLIP, background: null, titleOwed: true });
    await draw(ExportButton);
    expect(at("background-export-note")?.textContent).toBe("This export shows your title in front. Behind you is part of Creator.");
    await settle(() => show({ clipId: CLIP, background: null }));
    expect(at("background-export-note")).toBeNull();
    await settle(() => setTitle(CLIP, { still: { close: () => undefined } as unknown as ImageBitmap }));
    expect(at("background-export-note")?.textContent).toBe(backgroundExport.freeTitle);
    // One line at a time: the room's says more.
    await settle(() => show({ clipId: CLIP, background: ROOM, owed: "plan", titleOwed: true }));
    expect(at("background-export-note")?.textContent).toBe(backgroundExport.free);
    await settle(() => {
      plan("creator");
      show({ clipId: CLIP, background: null });
    });
    expect(at("background-export-note")).toBeNull();
  });

  it("what was opened for another short says nothing here", async () => {
    plan("creator");
    show({ clipId: "b" as never, background: ROOM });
    await draw(ExportButton);
    expect(note()).toBeNull();
  });
});

describe("in the bar of a batch", () => {
  const batch = (phase: string) => useShortsStore.setState({ exporting: { phase, shortIds: [1, 2], at: 1, done: 1, failed: [], skipped: 0 } as never });

  it.each([
    [1, "1 video shows your own room, because the new background could not be opened."],
    [2, "2 videos show your own room, because the new background could not be opened."],
  ])("%i of them: their number", async (lost, words) => {
    batch("done");
    useBackgroundStore.setState({ roomsLost: lost });
    await draw(ExportShortsBar);
    expect(at("batch-room")?.textContent).toBe(words);
  });

  it("titles that could not stand behind: their number, after the rooms'", async () => {
    batch("done");
    useBackgroundStore.setState({ titlesLost: 1 });
    await draw(ExportShortsBar);
    expect(at("batch-room")?.textContent).toBe("The title stays in front in 1 video. Export it again to try once more.");
    await settle(() => useBackgroundStore.setState({ titlesLost: 2, roomsLost: 1 }));
    expect(at("batch-room")?.textContent).toBe("1 video shows your own room, because the new background could not be opened. The title stays in front in 2 videos. Export them again to try once more.");
  });

  it("nothing when every room was there; a new batch starts at none", async () => {
    batch("done");
    await draw(ExportShortsBar);
    expect(at("batch-room")).toBeNull();
    useBackgroundStore.setState({ roomsLost: 2 });
    await settle(() => batch("choosing"));
    expect(at("batch-room")).toBeNull();
    expect(useBackgroundStore.getState().roomsLost).toBe(0);
  });
});

describe("the panel on Free", () => {
  it("has the sentence and the way to the plans in the place of 'Apply', in a tab of its own", async () => {
    const open = vi.fn();
    vi.stubGlobal("open", open);
    plan("free");
    await draw(BackgroundPanel);
    expect(at("background-on-free")?.textContent).toBe(backgroundPanel.onFree);
    expect(at("background-apply")).toBeNull();
    await settle(() => (at("background-plans") as HTMLButtonElement).click());
    expect(open).toHaveBeenCalledWith("/account", "_blank", "noopener");
    // Back in this tab: what was bought in the other one is read.
    await settle(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(m.asked).toBe(1);
    await settle(() => plan("creator"));
    expect(at("background-apply")).not.toBeNull();
    expect(at("background-plans")).toBeNull();
  });

  it("a plan that ended: the new room is kept, and only its space can be had back", async () => {
    plan("free");
    show({ clipId: CLIP, background: ROOM, owed: "plan" });
    setPanel(CLIP, { room: { background: { ...ROOM, on: true, cutter: "best" } } as never });
    await draw(BackgroundPanel);
    const words = () => [...(at("background-done")?.querySelectorAll("button") ?? [])].map((button) => button.textContent);
    expect(words()).toEqual([backgroundDone.removeSized(24)]);
    await settle(() => {
      plan("creator");
      show({ clipId: CLIP, background: ROOM });
    });
    expect(words()).toEqual([backgroundDone.ownRoom, backgroundDone.change]);
  });
});
