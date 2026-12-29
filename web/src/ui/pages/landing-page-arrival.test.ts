// @vitest-environment jsdom
// V6.11.1 P607: who comes to the landing page stays on it while the queue works on the shorts of an earlier visit
// (a short made ready, its picture drawn again); a clip that a person drops or tries here still leads to the editor.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { ListedShort } from "../../state/shorts-store";

const none = vi.hoisted(() => () => null);
vi.mock("../landing/BeforeAfter", () => ({ BeforeAfter: none }));
vi.mock("../landing/ComingSoon", () => ({ ComingSoon: none }));
vi.mock("../landing/Features", () => ({ Features: none }));
vi.mock("../landing/FinalCall", () => ({ FinalCall: none }));
vi.mock("../landing/Hero", () => ({ Hero: none }));
vi.mock("../landing/HowItWorks", () => ({ HowItWorks: none }));
vi.mock("../landing/Marquee", () => ({ Marquee: none }));
vi.mock("../landing/parts", () => ({ MotionScope: ({ children }: { children: unknown }) => children }));
vi.mock("../landing/Pricing", () => ({ Pricing: none }));
vi.mock("../landing/Privacy", () => ({ Privacy: none }));
vi.mock("../landing/SiteFooter", () => ({ SiteFooter: none }));
vi.mock("../landing/TopBar", () => ({ Playhead: none, TopBar: none }));
vi.mock("../landing/TryIt", () => ({ TryIt: none }));
vi.mock("../landing/Updates", () => ({ Updates: none }));

const { LandingPage } = await import("./LandingPage");
const clipStore = await import("../../state/clip-store");
const { useShortsStore } = await import("../../state/shorts-store");

/** The queue has let go of the short: no clip, as `clipStore.reset` leaves it. */
const noClip = (): void => clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);

let root: Root;
let host: HTMLElement;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  useShortsStore.getState().setRows("s1" as never, [{ sourceId: "s1", shortId: 1, clipId: "short-1", state: "ready" } as unknown as ListedShort]);
  host = document.createElement("div");
  root = createRoot(host);
  const page = createElement(LandingPage, { settingsPath: "/settings", appPath: "/app", accountPath: "/account", longPath: "/app/long", legalPath: () => "/legal/x" });
  const routes = createElement(Routes, null, createElement(Route, { path: "/", element: page }), createElement(Route, { path: "/app", element: "the editor" }));
  await act(async () => {
    root.render(createElement(MemoryRouter, null, routes));
    await Promise.resolve();
  });
});

afterEach(() => {
  act(() => root.unmount());
  noClip();
  vi.unstubAllGlobals();
});

it("a short of the list that the queue takes up leaves the visitor on the landing page", () => {
  act(() => clipStore.begin("short-1" as never, "user"));
  expect(host.textContent).toBe("");
});

it("a clip dropped or tried here leads to the editor, also after the queue's work", () => {
  act(() => clipStore.begin("short-1" as never, "user"));
  act(noClip);
  act(() => clipStore.begin("dropped" as never, "user"));
  expect(host.textContent).toBe("the editor");
});
