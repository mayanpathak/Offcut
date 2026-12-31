// @vitest-environment jsdom
// App (docs/app P469, D-991, D-1034): Android's back against what is open. The history is jsdom's own, which goes back
// asynchronously, as a browser does.
import { act, createElement, StrictMode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { tidyBack, useBack } from "./use-back";

let root: Root;
const wait = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const back = async () => { window.history.back(); await wait(); };
const mark = () => (window.history.state as { offcutBack?: number } | null)?.offcutBack ?? 0;

const backs = { a: vi.fn(), b: vi.fn() };
let setA: (open: boolean) => void;
let setB: (open: boolean) => void;
let stay = false;

function Two() {
  const [a, putA] = useState(false);
  const [b, putB] = useState(false);
  setA = putA;
  setB = putB;
  useBack(a, () => { backs.a(); if (!stay) putA(false); });
  useBack(b, () => { backs.b(); putB(false); });
  return createElement("p", null, `${a ? "A" : "-"}${b ? "B" : "-"}`);
}
const shown = () => document.querySelector("p")?.textContent;
const draw = (strict = false) => act(async () => { root.render(strict ? createElement(StrictMode, null, createElement(Two)) : createElement(Two)); await Promise.resolve(); });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  stay = false;
  vi.clearAllMocks();
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  await wait();
});

it("closes on back, once, and leaves no entry", async () => {
  await draw();
  await act(async () => { setA(true); await Promise.resolve(); });
  await wait();
  expect(mark()).toBe(1);
  await back();
  expect(shown()).toBe("--");
  expect(backs.a).toHaveBeenCalledTimes(1);
  expect(mark()).toBe(0);
});

it("closed by a tap: its entry goes again, and its own back does not run", async () => {
  await draw();
  await act(async () => { setA(true); await Promise.resolve(); });
  await wait();
  await act(async () => { setA(false); await Promise.resolve(); });
  await wait();
  expect(mark()).toBe(0);
  expect(backs.a).not.toHaveBeenCalled();
});

it("closes two, one at a time, the top one first; also when back comes twice quickly", async () => {
  await draw();
  await act(async () => { setA(true); await Promise.resolve(); });
  await act(async () => { setB(true); await Promise.resolve(); });
  await wait();
  expect(mark()).toBe(2);
  await back();
  expect(shown()).toBe("A-");
  await act(async () => { setB(true); await Promise.resolve(); });
  await wait();
  // jsdom drops the second of two in the same moment. A browser gives two steps, or one of both at once.
  // Without `act`, which would hold React's work back until both have come: a page draws after each.
  const flags = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  flags.IS_REACT_ACT_ENVIRONMENT = false;
  window.history.back();
  await new Promise((r) => setTimeout(r, 8));
  window.history.back();
  await new Promise((r) => setTimeout(r, 120));
  expect(shown()).toBe("--");
  setA(true);
  setB(true);
  await new Promise((r) => setTimeout(r, 60));
  window.history.go(-2);
  await new Promise((r) => setTimeout(r, 60));
  flags.IS_REACT_ACT_ENVIRONMENT = true;
  expect(shown()).toBe("--");
  expect(mark()).toBe(0);
});

it("does not close one that opens while another's entry is still being taken away", async () => {
  await draw();
  await act(async () => { setA(true); await Promise.resolve(); });
  await wait();
  await act(async () => { setA(false); await Promise.resolve(); });
  await act(async () => { setB(true); await Promise.resolve(); });
  await wait(120);
  expect(shown()).toBe("-B");
  expect(backs.b).not.toHaveBeenCalled();
  expect(mark()).toBe(1);
  await back();
  expect(shown()).toBe("--");
});

it("one that asks first and stays open has its entry again", async () => {
  await draw();
  stay = true;
  await act(async () => { setA(true); await Promise.resolve(); });
  await wait();
  await back();
  expect(shown()).toBe("A-");
  expect(mark()).toBe(1);
  await back();
  expect(backs.a).toHaveBeenCalledTimes(2);
});

it("holds one entry in React's strict mode", async () => {
  await draw(true);
  await act(async () => { setA(true); await Promise.resolve(); });
  await wait();
  expect(mark()).toBe(1);
});

it("the router neither moves nor draws the screen again, and its own back still works", async () => {
  let drawn = 0;
  const Screen = () => { drawn += 1; return createElement(Two); };
  window.history.replaceState(null, "", "/app");
  const router = createBrowserRouter([
    { path: "/app", element: createElement(Screen) },
    { path: "/account", element: createElement("p", null, "account") },
  ]);
  await act(async () => { root.render(createElement(RouterProvider, { router })); await Promise.resolve(); });
  const before = drawn;
  await act(async () => { setA(true); await Promise.resolve(); });
  await wait();
  await back();
  expect(shown()).toBe("--");
  expect(drawn).toBe(before);
  await act(() => router.navigate("/account"));
  expect(shown()).toBe("account");
  await back();
  expect(shown()).toBe("--");
  expect(router.state.location.pathname).toBe("/app");
  // An address of its own from an open sheet, and back to it.
  await act(async () => { setA(true); await Promise.resolve(); });
  await wait();
  await act(() => router.navigate("/account"));
  await wait();
  await back();
  expect(router.state.location.pathname).toBe("/app");
  router.dispose();
});

it("an entry of the page before this one, with nothing open, is taken away", async () => {
  history.pushState({ offcutBack: 1 }, "");
  tidyBack();
  await wait();
  expect((history.state as { offcutBack?: number } | null)?.offcutBack ?? 0).toBe(0);
  // Nothing to tidy: nothing moves.
  const back = vi.spyOn(history, "go");
  tidyBack();
  await wait();
  expect(back).not.toHaveBeenCalled();
  back.mockRestore();
});
