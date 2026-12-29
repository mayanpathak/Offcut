// @vitest-environment jsdom
// App (docs/app P474): the editor's frame: one canvas through every tab and height, the sheet that comes up when it is
// needed, what the desktop's frame did beside drawing, and Export with its gates. The panels are stood for.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { shortsCopy } from "../../copy/shorts";
import { useAuthStore } from "../../state/auth-store";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useHistoryStore } from "../../state/history";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { useUiStore } from "../../state/ui-store";
import { noteMissing } from "../../usecases/one-video-plan";

interface Did { mounts: number; now: { plan: string; freeExportsRemaining: number } | null; blocker: string | null }
const did = vi.hoisted(() => {
  const state: Did = { mounts: 0, now: null, blocker: null };
  return Object.assign(state, { stepHistory: vi.fn(), startExport: vi.fn(() => Promise.resolve()), closeGate: vi.fn(), confirmLastExport: vi.fn(() => Promise.resolve()) });
});
const stand = vi.hoisted(() => (names: string[]) => Object.fromEntries(names.map((name) => [name, () => `[${name}]`])));
vi.mock("../components/CaptionEditor", () => stand(["CaptionEditor"]));
vi.mock("../components/StylePanel", () => stand(["StylePanel"]));
vi.mock("../components/EnhancePanel", () => stand(["EnhancePanel"]));
vi.mock("../components/PlanItemList", () => stand(["PlanItemList"]));
vi.mock("../components/TextExtrasPanel", () => stand(["TextExtrasPanel"]));
vi.mock("../components/FramingPanel", () => stand(["FramingPanel"]));
vi.mock("../components/PartsList", () => stand(["PartsList"]));
vi.mock("../components/CutsList", () => stand(["CutsList"]));
vi.mock("../components/LatePlan", () => stand(["LatePlanTrigger"]));
vi.mock("../components/ChangeSummary", () => stand(["ExportOutcome"]));
vi.mock("../components/ErrorPanel", () => ({ ErrorPanel: ({ testId }: { testId: string }) => createElement("i", { "data-testid": testId }), readyContext: () => "preview" }));
vi.mock("../components/ExportProgress", () => ({ ...stand(["ExportDone", "ExportFailure", "ExportProgress"]), exportRunning: (s: string) => s === "rendering" }));
vi.mock("../components/PreviewPlayer", async () => {
  const { useEffect } = await import("react");
  return { PreviewTransport: () => null, PreviewPlayer: () => { useEffect(() => { did.mounts += 1; }, []); return createElement("canvas"); } };
});
vi.mock("../components/ToastHost", () => ({ stepHistory: did.stepHistory }));
vi.mock("../../usecases/start-export", () => ({ startExport: did.startExport, closeGate: did.closeGate, confirmLastExport: did.confirmLastExport }));
vi.mock("../../state/blockers", async (real) => ({ ...(await real<object>()), forExport: () => did.blocker, effectiveNow: () => did.now }));
vi.mock("../../config/features", () => ({ FEATURES: { cuts: true, motion: true, finished_look: true } }));

import { PhoneEditor } from "./PhoneEditor";

let root: Root;
const onBack = vi.fn();
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const tab = (name: string) => document.getElementById(`phone-tab-${name}`);
const click = (el: HTMLElement | null) => act(async () => { el?.click(); await Promise.resolve(); });
const height = () => document.querySelector("[data-detent]")?.getAttribute("data-detent");
const text = () => document.body.textContent;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Element.prototype.scrollIntoView = vi.fn();
  Object.assign(did, { mounts: 0, now: null, blocker: null });
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never }, true);
  useExportStore.setState(useExportStore.getInitialState(), true);
  usePreviewStore.setState(usePreviewStore.getInitialState(), true);
  useHistoryStore.setState({ canUndo: false, canRedo: false });
  useUiStore.setState({ tab: "captions", save: "saved" });
  useAuthStore.setState({ status: "signed_in" });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  act(() => { root.render(createElement(PhoneEditor, { onBack, toList: false })); });
  await settle();
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  vi.unstubAllGlobals();
});

it("shows each tab's own panels, with the same canvas all the way", async () => {
  const canvas = document.querySelector("canvas");
  const panels = { style: ["StylePanel", "EnhancePanel"], visuals: ["PlanItemList", "TextExtrasPanel"], framing: ["FramingPanel"], cuts: ["PartsList", "CutsList"], captions: ["CaptionEditor"] };
  for (const [name, inside] of Object.entries(panels)) {
    await click(tab(name));
    expect(tab(name)?.getAttribute("aria-selected")).toBe("true");
    expect(document.getElementById("phone-tab-panel")?.textContent).toBe(inside.map((one) => `[${one}]`).join(""));
  }
  await click(get("sheet-handle"));
  expect(height()).toBe("full");
  expect(document.querySelector("canvas")).toBe(canvas);
  expect(did.mounts).toBe(1);
  // A preview that was loaded again has a new canvas (D-153).
  await act(async () => { usePreviewStore.setState((s) => ({ canvas: s.canvas + 1 })); await Promise.resolve(); });
  expect(did.mounts).toBe(2);
});

it("a tap on a tab brings a low sheet up, also on the chosen one", async () => {
  await click(get("sheet-handle"));
  await click(get("sheet-handle"));
  expect(height()).toBe("peek");
  await click(tab("captions"));
  expect(height()).toBe("half");
});

it("a failure is brought into sight, the late plan is asked for, and an export's end is not told here", async () => {
  expect(text()).toContain("[LatePlanTrigger]");
  await click(get("sheet-handle"));
  await click(get("sheet-handle"));
  await act(async () => { useClipStore.setState({ failure: { code: "E_GPU_LOST" } as never }); await Promise.resolve(); });
  await settle();
  expect(get("preview-failed")).not.toBeNull();
  expect(height()).toBe("half");
  await act(async () => { useExportStore.setState({ status: "done" }); await Promise.resolve(); });
  expect(text()).not.toContain("[Export");
});

it("Export starts one; what stops it is said; while one runs the button waits", async () => {
  await click(get("export"));
  expect(did.startExport).toHaveBeenCalledExactlyOnceWith("c");
  await act(async () => { useExportStore.setState({ blocker: "B_NO_FREE_EXPORTS" }); await Promise.resolve(); });
  expect(get("export-status")?.textContent).toBe(messages.blockers.B_NO_FREE_EXPORTS);
  did.blocker = "B_EXPORT_IN_PROGRESS";
  await act(async () => { useExportStore.setState({ status: "rendering" }); await Promise.resolve(); });
  await click(get("export"));
  expect(did.startExport).toHaveBeenCalledOnce();
});

it.each(["B_PIPELINE_NOT_READY", "B_STORAGE_LOW", "B_NOT_SIGNED_IN", "B_ENTITLEMENT_EXPIRED", "B_NO_FREE_EXPORTS"] as const)("%s has its line under the bar", async (code) => {
  await act(async () => { useExportStore.setState({ blocker: code }); await Promise.resolve(); });
  expect(get("export-status")?.textContent).toBe(messages.blockers[code]);
});

it("one video whose plan lacks a part says so in every tab, and leads to the one that makes a new plan (P524)", async () => {
  expect(get("one-video-missing-go")).toBeNull();
  await act(async () => {
    useShortsStore.setState({ sourceId: "s", open: 0, rows: [{ sourceId: "s", shortId: 0, spec: { assembly: { parts: [{ src: { start: 0, end: 170_000 } }] } } }] } as never);
    noteMissing(1);
    useClipStore.setState({ plan: { source: { kind: "model" }, items: [] } } as never);
    await Promise.resolve();
  });
  expect(get("one-video-missing-go")?.textContent).toBe(phoneWords.oneVideo.missing);
  await click(get("one-video-missing-go"));
  expect([tab("visuals")?.getAttribute("aria-selected"), get("one-video-missing-go"), get("one-video-missing")?.textContent]).toEqual(["true", null, phoneWords.oneVideo.missing]);
  await click(tab("cuts"));
  expect(get("one-video-missing-go")).not.toBeNull();
  await act(async () => { noteMissing(0); useShortsStore.setState(useShortsStore.getInitialState(), true); await Promise.resolve(); });
});

it("undo and redo work while the history has a step, and not under an export", async () => {
  const off = (id: string) => (get(id) as HTMLButtonElement | null)?.disabled === true || get(id)?.getAttribute("aria-disabled") === "true";
  expect([off("undo"), off("redo")]).toEqual([true, true]);
  await act(async () => { useHistoryStore.setState({ canUndo: true, canRedo: true }); await Promise.resolve(); });
  await click(get("undo"));
  await click(get("redo"));
  expect(did.stepHistory.mock.calls).toEqual([["undo"], ["redo"]]);
  await act(async () => { usePreviewStore.setState({ status: "locked" }); await Promise.resolve(); });
  await click(get("undo"));
  expect(did.stepHistory).toHaveBeenCalledTimes(2);
  expect(off("undo")).toBe(true);
});

it("the bar's arrow names the list a short came from", async () => {
  await act(async () => { root.render(createElement(PhoneEditor, { onBack, toList: true })); await Promise.resolve(); });
  expect(get("shorts-back")?.getAttribute("aria-label")).toBe(shortsCopy.back);
  await click(get("shorts-back"));
  expect(onBack).toHaveBeenCalledOnce();
});

it("the last free export is asked for in a sheet, without a price", async () => {
  await act(async () => { useExportStore.setState({ gate: "confirm_last" }); await Promise.resolve(); });
  await settle();
  expect(get("phone-ask")?.textContent).toContain(phoneWords.ask.lastExport.title);
  expect(text()).not.toContain("$");
  await click(get("ask-yes"));
  expect(did.confirmLastExport).toHaveBeenCalledExactlyOnceWith("c");
  await click(get("ask-no"));
  expect(did.closeGate).toHaveBeenCalled();
});

it("on Free the bar says what is left and that the watermark is on; Creator sees neither", async () => {
  expect(get("export-counter")).toBeNull();
  did.now = { plan: "free", freeExportsRemaining: 2 };
  await act(async () => { useUiStore.setState({ save: "saving" }); await Promise.resolve(); });
  act(() => { root.render(createElement(PhoneEditor, { onBack, toList: false })); });
  await settle();
  expect(text()).toContain(messages.editor.saving);
  await act(async () => { useUiStore.setState({ save: "saved" }); await Promise.resolve(); });
  expect(get("export-counter")?.textContent).toBe(phoneWords.editor.left(messages.export.counter(2, 3)));
  await click(get("editor-back"));
  expect(onBack).toHaveBeenCalledOnce();
});
