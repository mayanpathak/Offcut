// @vitest-environment jsdom
// App (docs/app P475; D-991, D-1034): back from a clip, with the browser's own history and the real router: Android's back is
// `history.back()`. What it leads to in each state, and twice in a row.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useHistoryStore } from "../../state/history";
import { NO_INTAKE, useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { useUiStore } from "../../state/ui-store";

const did = vi.hoisted(() => ({ pause: vi.fn(), dismissClip: vi.fn(), backToShorts: vi.fn() }));
vi.mock("../../usecases/control-preview", () => ({ pause: did.pause }));
vi.mock("../../usecases/import-clip", () => ({ dismissClip: did.dismissClip }));
vi.mock("../../usecases/open-short", () => ({ backToShorts: did.backToShorts }));

import { PhoneAsk } from "./PhoneAsk";
import { useLeave } from "./use-leave";

const LONG = "/app/long";
let root: Root;
let router: ReturnType<typeof createBrowserRouter>;
function Editor() {
  const atHome = useIntakeStore((s) => s.away !== null);
  const { leave, asking, answer } = useLeave({ atHome, edited: true, longPath: LONG });
  return createElement("div", null, createElement("button", { id: "arrow", onClick: leave }),
    createElement(PhoneAsk, { question: "startOver", open: asking, onYes: () => { answer(true); }, onNo: () => { answer(false); } }));
}
const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const back = async () => { window.history.back(); await wait(); };
const arrow = async () => { await act(async () => { document.getElementById("arrow")?.click(); await Promise.resolve(); }); await wait(); };
const asked = () => document.querySelector('[data-testid="phone-ask"]') !== null;
const press = async (id: string) => { await act(async () => { document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.click(); await Promise.resolve(); }); await wait(); };
const home = () => useIntakeStore.getState().away === "c";

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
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

it.each([["the arrow", arrow], ["Android's back", back]])("without edits, %s leads Home at once and keeps the clip", async (_, go) => {
  usePreviewStore.setState({ status: "playing" });
  await go();
  expect(home()).toBe(true);
  expect(did.pause).toHaveBeenCalledOnce();
  expect(asked()).toBe(false);
  expect(did.dismissClip).not.toHaveBeenCalled();
  expect(window.location.pathname).toBe("/app");
});

it.each([["the arrow", arrow], ["Android's back", back]])("with edits, %s asks first; only a yes lets go of the clip", async (_, go) => {
  useHistoryStore.setState({ canUndo: true });
  await go();
  expect(asked()).toBe(true);
  expect(home()).toBe(false);
  await press("ask-no");
  await wait(250);
  expect(asked()).toBe(false);
  expect(did.dismissClip).not.toHaveBeenCalled();
  await go();
  await press("ask-yes");
  expect(did.dismissClip).toHaveBeenCalledOnce();
  expect(window.location.pathname).toBe("/app");
});

it("twice quickly, with edits: the question comes and goes, and the clip is still there", async () => {
  useHistoryStore.setState({ canUndo: true });
  window.history.back();
  await wait(10);
  window.history.back();
  await wait(300);
  expect(asked()).toBe(false);
  expect(home()).toBe(false);
  expect(did.dismissClip).not.toHaveBeenCalled();
  expect(window.location.pathname).toBe("/app");
});

it.each([[null], [3]])("an export that runs is not left, whether or not the clip is a list's (%s)", async (open) => {
  await act(async () => { useShortsStore.setState({ open: open as never }); useExportStore.setState({ status: "rendering" }); await Promise.resolve(); });
  await wait();
  await back();
  await back();
  expect(window.location.pathname).toBe("/app");
  expect(home()).toBe(false);
  expect(useUiStore.getState().toasts.map(({ message }) => message)).toContain(messages.editor.availableAfterExport);
  expect(did.backToShorts).not.toHaveBeenCalled();
});

it.each([["the arrow", arrow], ["Android's back", back]])("a short of a list: %s leads to the list, without a question, and lets go of it once", async (_, go) => {
  useHistoryStore.setState({ canUndo: true });
  await act(async () => { useShortsStore.setState({ open: 3 }); await Promise.resolve(); });
  await wait();
  await go();
  expect(window.location.pathname).toBe(LONG);
  expect(document.getElementById("list")).not.toBeNull();
  expect(asked()).toBe(false);
  expect(did.backToShorts).toHaveBeenCalledOnce();
});
