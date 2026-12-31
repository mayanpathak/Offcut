// @vitest-environment jsdom
// App (docs/app P475; D-991, D-1034): back from a clip, with the browser's own history and the real router: Android's back is
// `history.back()`. What it leads to in each state, and twice in a row.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useHistoryStore } from "../../state/history";
import { NO_INTAKE, useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { useUiStore } from "../../state/ui-store";

const did = vi.hoisted(() => ({ one: false, pause: vi.fn(), backToShorts: vi.fn() }));
vi.mock("../../usecases/control-preview", () => ({ pause: did.pause }));
vi.mock("../../usecases/one-video", () => ({ oneVideoOpen: () => did.one }));
vi.mock("../../usecases/open-short", () => ({ backToShorts: did.backToShorts }));

import { useLeave } from "./use-leave";

const LONG = "/app/long";
let root: Root;
let router: ReturnType<typeof createBrowserRouter>;
function Editor() {
  const atHome = useIntakeStore((s) => s.away !== null);
  const leave = useLeave({ atHome, longPath: LONG });
  return createElement("button", { id: "arrow", onClick: leave });
}
const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const back = async () => { window.history.back(); await wait(); };
const arrow = async () => { await act(async () => { document.getElementById("arrow")?.click(); await Promise.resolve(); }); await wait(); };
const home = () => useIntakeStore.getState().away === "c";

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  did.one = false;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never }, true);
  useExportStore.setState(useExportStore.getInitialState(), true);
  useHistoryStore.setState({ canUndo: false, canRedo: false });
  useIntakeStore.setState(NO_INTAKE);
  useShortsStore.setState({ open: null });
  useUiStore.setState({ toasts: [] });
  document.body.innerHTML = '<div id="root"></div>';
  window.history.replaceState(null, "", LONG);
  router = createBrowserRouter([{ path: LONG, element: createElement("p", { id: "list" }) }, { path: "/app", element: createElement(Editor) }]);
  root = createRoot(document.getElementById("root") as HTMLElement);
  act(() => { root.render(createElement(RouterProvider, { router })); });
  await act(() => router.navigate("/app"));
  await wait();
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  // Our own entries are taken away after the screen has gone.
  await wait(60);
  router.dispose();
  vi.unstubAllGlobals();
});

it.each([["the arrow", false, arrow], ["Android's back", false, back], ["the arrow", true, arrow], ["Android's back", true, back]])("%s leads Home at once and keeps the clip (edits: %s)", async (_, edits, go) => {
  useHistoryStore.setState({ canUndo: edits });
  usePreviewStore.setState({ status: "playing" });
  await go();
  expect(home()).toBe(true);
  expect(did.pause).toHaveBeenCalledOnce();
  expect(useHistoryStore.getState().canUndo).toBe(edits);
  expect(window.location.pathname).toBe("/app");
});

// For a list's short too the export's own screen holds back: `phone-export.test.ts`.
it("an export that runs is not left, and nothing is said here", async () => {
  await act(async () => { useExportStore.setState({ status: "rendering" }); await Promise.resolve(); });
  await wait();
  await back();
  await back();
  expect(window.location.pathname).toBe("/app");
  expect(home()).toBe(false);
  expect(useUiStore.getState().toasts).toEqual([]);
  expect(did.backToShorts).not.toHaveBeenCalled();
});

it.each([["the arrow", arrow], ["Android's back", back]])("a short of a list: %s leads to the list, without a question, and lets go of it once", async (_, go) => {
  useHistoryStore.setState({ canUndo: true });
  await act(async () => { useShortsStore.setState({ open: 3 }); await Promise.resolve(); });
  await wait();
  await go();
  expect(window.location.pathname).toBe(LONG);
  expect(document.getElementById("list")).not.toBeNull();
  expect(did.backToShorts).toHaveBeenCalledOnce();
});

it.each([["the arrow", arrow], ["Android's back", back]])("one video has no list: %s leads Home, and it stays open behind it (P518)", async (_, go) => {
  did.one = true;
  await act(async () => { useShortsStore.setState({ open: 0 }); await Promise.resolve(); });
  await wait();
  await go();
  expect(home()).toBe(true);
  expect(window.location.pathname).toBe("/app");
  expect(did.backToShorts).not.toHaveBeenCalled();
});
