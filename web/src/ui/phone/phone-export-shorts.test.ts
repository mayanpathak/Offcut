// @vitest-environment jsdom
// App (docs/app P507, D-1056): the kept shorts on a phone, over the website's own batch: one tap each, share or save, one
// left out, a stop at every moment, Free's one question, the month's limit, and the way back.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { phoneWords } from "../../copy/phone-words";
import { shortsCopy } from "../../copy/shorts";
import type { ShortSpec } from "../../gen/domain";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { type ListedShort, useShortsStore } from "../../state/shorts-store";
import { useUiStore } from "../../state/ui-store";

type Deliver = (file: File) => Promise<void>;
type Plan = { plan: "free" | "creator"; freeExportsRemaining: number };
const did = vi.hoisted(() => ({
  plan: null as Plan | null,
  opened: [] as number[], shared: [] as File[], saved: [] as File[], answer: "shared",
  canShare: true, fails: new Set<number>(), limitAt: 0, held: undefined as (() => void) | undefined, hold: false,
  awake: vi.fn(), letGo: vi.fn(), cancel: vi.fn(),
}));
vi.mock("../../state/blockers", async (real) => ({ ...(await real<typeof import("../../state/blockers")>()), effectiveNow: () => did.plan }));
vi.mock("../../platform/wake-lock", () => ({ holdAwake: () => { did.awake(); return { release: did.letGo }; } }));
vi.mock("../../platform/phone-share", () => ({ canShareFile: () => did.canShare, shareFile: (file: File) => { did.shared.push(file); return Promise.resolve(did.answer); } }));
vi.mock("../../usecases/phone-deliver", async (real) => ({ ...(await real<typeof import("../../usecases/phone-deliver")>()), handToPhone: (file: File) => { did.saved.push(file); } }));
vi.mock("../../usecases/after-brand", () => ({ afterBrand: (go: () => void) => { go(); } }));
vi.mock("../../usecases/open-short", () => ({
  openShort: (id: number) => {
    did.opened.push(id);
    useClipStore.setState({ clipId: `clip-${String(id)}` as unknown as ListedShort["clipId"], status: "ready" });
    useShortsStore.getState().setOpen(id);
    return Promise.resolve("opened");
  },
  backToShorts: () => { useShortsStore.getState().setOpen(null); return Promise.resolve(); },
}));
vi.mock("../../usecases/start-export", () => ({
  closeGate: () => { useExportStore.setState({ gate: null }); },
  startExport: async (clipId: string, o: { deliver: Deliver }) => {
    const n = Number(clipId.replace("clip-", ""));
    if (did.limitAt === n) { useExportStore.setState({ status: "idle", gate: "upgrade" }); return; }
    if (did.fails.has(n)) { useExportStore.setState({ status: "failed" }); return; }
    useExportStore.setState({ status: "rendering" });
    if (did.hold) {
      await new Promise<void>((resolve) => { did.held = resolve; });
      if (useExportStore.getState().status === "idle") return;
    }
    await o.deliver(new File([`short ${String(n)}`], "x.mp4", { type: "video/mp4" }));
    useExportStore.setState({ status: "done" });
  },
}));
vi.mock("../../usecases/cancel-job", () => ({
  cancelJob: (scope: string) => { did.cancel(scope); useExportStore.setState({ status: "idle" }); did.held?.(); return Promise.resolve(); },
}));

import { ExportShortsBar } from "../components/ExportShortsBar";
import { PhoneExportShorts } from "./PhoneExportShorts";

let root: Root;
const words = phoneWords.kept;
const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const get = (id: string): HTMLElement => {
  const found = find(id);
  if (found === null) throw new Error(`no ${id}`);
  return found;
};
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const tap = async (id: string): Promise<void> => { act(() => { get(id).click(); }); await settle(); };
const row = (n: number): ListedShort => ({
  sourceId: "s" as unknown as ListedShort["sourceId"], shortId: n, clipId: `clip-${String(n)}` as unknown as ListedShort["clipId"],
  spec: { title: `Title ${String(n)}`, style: "hook", ranges: [{}] } as unknown as ShortSpec, state: "ready", kept: true, deleted: false,
});
const phase = () => useShortsStore.getState().exporting?.phase;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.clearAllMocks();
  Object.assign(did, { plan: { plan: "creator", freeExportsRemaining: 0 }, opened: [], shared: [], saved: [], answer: "shared", canShare: true, fails: new Set(), limitAt: 0, held: undefined, hold: false });
  setPhoneState({ ...PHONE_OFF, phone: true });
  useExportStore.setState({ ...useExportStore.getInitialState() }, true);
  useClipStore.setState({ ...useClipStore.getInitialState() }, true);
  useUiStore.setState({ ...useUiStore.getInitialState() }, true);
  useShortsStore.setState({ ...useShortsStore.getInitialState(), rows: [row(1), row(2), row(3)] }, true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  await act(async () => { root.render(createElement(MemoryRouter, null, createElement(PhoneExportShorts))); await Promise.resolve(); });
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  setPhoneState(PHONE_OFF);
});

it("three kept shorts: each waits for its tap, and Save goes on to the next", async () => {
  await tap("shorts-export-start");
  expect(get("kept-ready").textContent).toBe(words.ready(1, 3));
  expect(did.opened).toEqual([1]);
  // P531 (the audit's 5.2): awake while the short was made, and let go while it waits for the tap.
  expect(phase()).toBe("waiting");
  expect([did.awake.mock.calls.length, did.letGo.mock.calls.length]).toEqual([1, 1]);
  await tap("shorts-export-download");
  expect(get("kept-ready").textContent).toBe(words.ready(2, 3));
  await tap("shorts-export-download");
  await tap("shorts-export-download");
  expect(did.saved.map((f) => f.name.replace(/^offcut-\d{8}-\d{4}/u, ""))).toEqual(["-1.mp4", "-2.mp4", "-3.mp4"]);
  expect(await did.saved[1]?.text()).toBe("short 2");
  expect(useUiStore.getState().toasts.at(-1)?.message).toBe(phoneWords.exporting.look);
  expect(get("kept-done").textContent).toBe(words.saved(3));
  await tap("shorts-export-close");
  expect(useShortsStore.getState().exporting).toBeNull();
  // One hold for each short that was made, each let go: none is left at the end.
  expect([did.awake.mock.calls.length, did.letGo.mock.calls.length]).toEqual([3, 3]);
});

it("the last one saved can be saved again, while the next is made and at the end (Chrome's own question was cancelled)", async () => {
  useShortsStore.setState({ rows: [row(1), row(2)] });
  await tap("shorts-export-start");
  expect(find("kept-save-again")).toBeNull();
  did.hold = true;
  await tap("shorts-export-download");
  expect(get("kept-save-again").textContent).toBe(words.saveAgain(1));
  await tap("kept-save-again");
  expect(await did.saved[1]?.text()).toBe("short 1");
  await act(async () => { did.held?.(); await Promise.resolve(); });
  await settle();
  expect(find("kept-save-again")).toBeNull();
  await tap("shorts-export-download");
  expect(get("kept-save-again").textContent).toBe(words.saveAgain(2));
  await tap("kept-save-again");
  expect(await did.saved[3]?.text()).toBe("short 2");
  expect(get("kept-done").textContent).toBe(words.saved(2));
});

it("Share gets the finished file and stays, so the same short can be saved too; it counts once", async () => {
  useShortsStore.setState({ rows: [row(1), row(2)] });
  await tap("shorts-export-start");
  await tap("kept-share");
  expect(await did.shared[0]?.text()).toBe("short 1");
  expect(did.opened).toEqual([1]);
  expect(get("kept-next").textContent).toBe(words.next);
  await tap("shorts-export-download");
  expect(did.opened).toEqual([1, 2]);
  expect(get("kept-next").textContent).toBe(words.skip);
  await tap("kept-share");
  expect(get("kept-next").textContent).toBe(words.finish);
  await tap("kept-next");
  expect(get("kept-done").textContent).toBe(words.saved(2));
});

it("a sheet that was closed counts nothing; one the phone refuses leaves Save", async () => {
  did.answer = "dismissed";
  await tap("shorts-export-start");
  await tap("kept-share");
  expect(get("kept-next").textContent).toBe(words.skip);
  did.answer = "failed";
  await tap("kept-share");
  expect(find("kept-share")).toBeNull();
  expect(document.body.textContent).toContain(phoneWords.exporting.tooLarge);
});

it("a skipped short is not saved, and is not counted", async () => {
  await tap("shorts-export-start");
  await tap("kept-next");
  await tap("shorts-export-download");
  await tap("kept-next");
  expect(did.saved).toHaveLength(1);
  expect(get("kept-done").textContent).toBe(words.saved(1));
});

it("no room for the copy: Save does not go on by itself, for the file is still being read", async () => {
  const copy = vi.spyOn(File.prototype, "arrayBuffer").mockRejectedValue(new Error("no room"));
  await tap("shorts-export-start");
  await tap("shorts-export-download");
  copy.mockRestore();
  expect(did.saved).toHaveLength(1);
  expect(did.opened).toEqual([1]);
  await tap("kept-next");
  expect(did.opened).toEqual([1, 2]);
});

it("Cancel is asked about; No goes on, Yes stops this short and every one after it", async () => {
  did.hold = true;
  await tap("shorts-export-start");
  await tap("export-cancel");
  expect(get("phone-ask").textContent).toContain(phoneWords.ask.stopKept.body);
  await tap("ask-no");
  expect(did.cancel).not.toHaveBeenCalled();
  await tap("export-cancel");
  await tap("ask-yes");
  expect(did.cancel).toHaveBeenCalledWith("export");
  expect(did.saved).toHaveLength(0);
  expect(useShortsStore.getState().exporting).toBeNull();
});

it("Android's back asks too while a short waits; Yes lets it go and makes no other", async () => {
  await tap("shorts-export-start");
  await settle();
  await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 30)); });
  await tap("ask-yes");
  expect(did.saved).toHaveLength(0);
  expect(phase()).toBeUndefined();
});

it("one that fails does not stop the others, and is tried again alone", async () => {
  did.fails.add(2);
  await tap("shorts-export-start");
  await tap("shorts-export-download");
  await tap("shorts-export-download");
  expect(get("kept-failed").textContent).toBe(words.failed(1));
  did.fails.clear();
  await tap("shorts-export-retry");
  expect(did.opened).toEqual([1, 2, 3, 2]);
  await tap("shorts-export-download");
  expect(get("kept-done").textContent).toBe(words.saved(3));
});

it("Free: the count, one question for all, and what the month's limit left out, with no price", async () => {
  did.plan = { plan: "free", freeExportsRemaining: 2 };
  act(() => { useShortsStore.setState({ rows: [row(1), row(2), row(3)] }); useExportStore.setState({ upgradeOffer: false }); });
  act(() => { root.render(createElement(MemoryRouter, null, createElement(PhoneExportShorts))); });
  expect(find("shorts-export-faster")).toBeNull();
  await tap("shorts-export-start");
  expect(phase()).toBe("confirm");
  expect(get("phone-ask").textContent).toContain(shortsCopy.export.confirmFree(2, 2));
  await tap("ask-yes");
  await tap("shorts-export-download");
  await tap("shorts-export-download");
  expect(find("kept-limit")).not.toBeNull();
  expect(document.body.textContent).not.toContain("$");
  await tap("shorts-export-close");
  // A short opened next is not met by the limit's sheet.
  expect(useExportStore.getState().gate).toBeNull();
});

it("Free with none left: it is said, and nothing is asked or made", async () => {
  did.plan = { plan: "free", freeExportsRemaining: 0 };
  act(() => { useShortsStore.setState({ rows: [row(1), row(2)] }); });
  await tap("shorts-export-start");
  expect(useShortsStore.getState().exporting).toBeNull();
  expect(find("phone-tell")).not.toBeNull();
});

it("nothing kept: no button; and the website's own bar draws nothing on a phone, and stands on a computer", async () => {
  act(() => { useShortsStore.setState({ rows: [{ ...row(1), kept: false }] }); });
  expect(find("kept-bar")).toBeNull();
  act(() => { useShortsStore.setState({ rows: [row(1)] }); root.render(createElement(MemoryRouter, null, createElement(ExportShortsBar))); });
  expect(find("shorts-export-start")).toBeNull();
  setPhoneState(PHONE_OFF);
  act(() => { root.render(createElement(MemoryRouter, null, createElement(ExportShortsBar, { key: "computer" }))); });
  await settle();
  expect(find("shorts-export-start")).not.toBeNull();
});
