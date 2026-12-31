// @vitest-environment jsdom
// App (docs/app P523; D-1026, §12.3b): the export of one video: how long it takes is said before it starts, its screens speak of
// a video, a file too large for Android's sheet is saved, and one that failed can be started again. A short is asked nothing.
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const did = vi.hoisted(() => ({ start: vi.fn(() => Promise.resolve()), confirm: vi.fn(() => Promise.resolve()), canShare: true, now: { plan: "creator", freeExportsRemaining: 0 } }));
vi.mock("../../config/features", () => ({ FEATURES: { director: true } }));
vi.mock("../../usecases/start-export", () => ({ startExport: did.start, confirmLastExport: did.confirm, closeGate: vi.fn(), downloadAgain: vi.fn(), dismissExport: vi.fn() }));
vi.mock("../../usecases/cancel-job", () => ({ cancelJob: vi.fn(), failureShown: vi.fn() }));
vi.mock("../../usecases/answer-post-export", () => ({ answerPostExport: vi.fn() }));
vi.mock("../../platform/phone-share", () => ({ canShareFile: () => did.canShare, shareFile: vi.fn() }));
vi.mock("../../platform/wake-lock", () => ({ holdAwake: () => ({ release: () => undefined }) }));
vi.mock("../../state/blockers", async (real) => ({ ...(await real<object>()), effectiveNow: () => did.now, forExport: () => null }));
vi.mock("./PhoneSignIn", () => ({ PhoneSignIn: () => null }));

import { phoneWords } from "../../copy/phone-words";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { useReadyStore } from "../../state/phone-ready-store";
import { useShortsStore } from "../../state/shorts-store";
import { exportMinutes } from "../../usecases/one-video";
import { letGoReady, phoneTakes } from "../../usecases/phone-deliver";
import { PhoneExport, useExportView, useReadyScreen } from "./PhoneExport";
import { KeptShort, PhoneExportButton } from "./PhoneExportButton";

const words = phoneWords.oneVideo;
let root: Root;
function Page() {
  useReadyScreen();
  const view = useExportView();
  return createElement(Fragment, null, createElement(PhoneExportButton), createElement(KeptShort), view === null ? null : createElement(PhoneExport, { view, shown: true }));
}
const wait = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const press = async (id: string) => { act(() => { get(id)?.click(); }); await wait(); };
const now = (exporting: Partial<ReturnType<typeof useExportStore.getState>>) => act(async () => { useExportStore.setState(exporting); await Promise.resolve(); });
const finished = async (bytes: number) => {
  await now({ status: "saving" });
  const file = new File(["film"], "stored.mp4");
  Object.defineProperty(file, "size", { value: bytes });
  act(() => { phoneTakes(file, "offcut.mp4"); });
  await now({ status: "done" });
};
/** One row of `ms` for the source: longer than any short, it is one video; the kept choice is gone. */
const open = (ms: number) => { act(() => { useShortsStore.setState({ sourceId: "s", open: 0, rows: [{ sourceId: "s", shortId: 0, spec: { assembly: { parts: [{ src: { start: 0, end: ms } }] } } }] } as never); useClipStore.setState({ clipInfo: { duration: ms } } as never); }); };

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  Object.assign(did, { canShare: true, now: { plan: "creator", freeExportsRemaining: 0 } });
  localStorage.clear();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  setPhoneState({ phone: true, inApp: true });
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never }, true);
  useExportStore.setState(useExportStore.getInitialState(), true);
  useShortsStore.setState(useShortsStore.getInitialState(), true);
  useReadyStore.setState({ ready: null, kept: null });
  open(170_000);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  act(() => { root.render(createElement(Page)); });
  await wait();
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  await wait(40);
  letGoReady();
  setPhoneState(PHONE_OFF);
  vi.unstubAllGlobals();
});

it("about how long: from the length after the cuts, rounded up", () => {
  expect([91_000, 120_000, 170_000, 178_000, 240_000, 300_000, 20_000].map(exportMinutes)).toEqual([4, 5, 7, 7, 10, 12, 1]);
  expect([words.takes(1), words.takes(6)]).toEqual(["This takes about 1 minute. Keep Offcut open.", "This takes about 6 minutes. Keep Offcut open."]);
});

it("one video: the time is said first; 'Not now' starts nothing, 'Export it' starts it once", async () => {
  await press("export");
  expect(get("phone-ask")?.textContent).toContain(`${phoneWords.ask.exportVideo.title}${words.takes(7)}`);
  expect(did.start).not.toHaveBeenCalled();
  await press("ask-no");
  await wait(700);
  expect([did.start.mock.calls.length, get("ask-yes")]).toEqual([0, null]);
  await press("export");
  await press("ask-yes");
  expect(did.start.mock.calls).toEqual([["c"]]);
});

it("a short starts at once, as before", async () => {
  open(60_000);
  await press("export");
  expect([did.start.mock.calls.length, get("ask-yes")]).toEqual([1, null]);
});

it("the last free export asks its own question alone, with the time in it", async () => {
  did.now = { plan: "free", freeExportsRemaining: 1 };
  await press("export");
  // `start-export.ts` puts its question.
  expect([did.start.mock.calls.length, get("ask-yes")]).toEqual([1, null]);
  await now({ gate: "confirm_last" });
  await wait();
  expect(document.querySelectorAll('[data-testid="ask-yes"]')).toHaveLength(1);
  expect(get("phone-ask")?.textContent).toContain(`${phoneWords.ask.lastExport.body} ${words.takes(7)}`);
  await press("ask-yes");
  expect(did.confirm).toHaveBeenCalledTimes(1);
});

it("its screens speak of a video, with its length as on the video; too large for Android's sheet: Save alone, and why", async () => {
  await now({ status: "rendering", exportId: "e" as never, done: 1, total: 100 });
  expect(get("phone-export")?.textContent).toContain(words.exporting);
  did.canShare = false;
  await now({ summary: { sound_fallback: "music" } as never });
  await finished(88_000_000);
  expect(document.querySelector("[data-missed]")?.textContent).toBe(words.voiceAlone);
  expect([get("export-ready")?.textContent, get("export-too-large")?.textContent, get("export-share")]).toEqual([words.ready, words.tooLarge, null]);
  expect(get("phone-export")?.textContent).toContain("2:50 · 88 MB");
  expect(document.body.textContent).not.toMatch(/\bshorts?\b/iu);
  await press("export-finish");
  expect(get("export-kept")?.textContent).toContain(words.ready);
  // The file is at hand: nothing to wait for, so nothing is asked.
  await press("export");
  expect([did.start.mock.calls.length, get("ask-yes")]).toEqual([1, null]);
});

it("the export stopped: it can be started again", async () => {
  await now({ status: "failed", failure: { code: "E_MUX" } as never });
  expect(get("export-failed")?.textContent).toBe(`${phoneWords.exporting.failed}${phoneWords.exporting.failedBody}`);
  await press("export-again");
  expect(did.start.mock.calls).toEqual([["c"]]);
});
