// @vitest-environment jsdom
// App (docs/app P478): the export's screen in each of its states, on the real stores and with the real kept file: what it
// says, what back does, when the phone is kept awake, and Share and Save from the tap.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { soundCopy } from "../../copy/sound";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { NO_INTAKE, useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { useReadyStore } from "../../state/phone-ready-store";
import { letGoReady, phoneTakes } from "../../usecases/phone-deliver";

const did = vi.hoisted(() => ({
  startExport: vi.fn(() => Promise.resolve()), dismissExport: vi.fn(), cancelJob: vi.fn(() => Promise.resolve()), failureShown: vi.fn(),
  canShare: true, share: vi.fn((): Promise<string> => Promise.resolve("shared")), awake: vi.fn(), letGo: vi.fn(),
}));
vi.mock("../../usecases/start-export", () => ({ startExport: did.startExport, dismissExport: did.dismissExport }));
vi.mock("../../usecases/cancel-job", () => ({ cancelJob: did.cancelJob, failureShown: did.failureShown }));
vi.mock("../../usecases/answer-post-export", () => ({ answerPostExport: vi.fn() }));
vi.mock("../../platform/phone-share", () => ({ canShareFile: () => did.canShare, shareFile: did.share }));
vi.mock("../../platform/wake-lock", () => ({ holdAwake: () => { did.awake(); return { release: did.letGo }; } }));

import { PhoneExport, useExportView, useReadyScreen } from "./PhoneExport";

const words = phoneWords.exporting;
const NAME = "offcut-20261227-0900.mp4";
let root: Root;
function Page() {
  const view = useExportView();
  useReadyScreen();
  return view === null ? createElement("p", { id: "editor" }) : createElement(PhoneExport, { view, shown: true });
}
const wait = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const press = (id: string) => act(async () => { get(id)?.click(); await Promise.resolve(); });
const text = () => document.body.textContent;
const state = () => get("phone-export")?.getAttribute("data-state");
type Exporting = Partial<ReturnType<typeof useExportStore.getState>>;
const now = (exporting: Exporting) => act(async () => { useExportStore.setState(exporting); await Promise.resolve(); });
const back = async () => { window.history.back(); await wait(); };
const finished = async (bytes = 29_000_000, more: Exporting = {}) => {
  await now({ status: "saving" });
  const file = new File(["film"], "stored.mp4");
  Object.defineProperty(file, "size", { value: bytes });
  await act(async () => { phoneTakes(file, NAME); await Promise.resolve(); });
  await now({ status: "done", ...more });
};
const failed = (code: string): Exporting => ({ status: "failed", failure: { code } as never });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  did.canShare = true;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  setPhoneState({ phone: true, inApp: true });
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never, clipInfo: { duration: 28_300 } as never }, true);
  useExportStore.setState(useExportStore.getInitialState(), true);
  useIntakeStore.setState(NO_INTAKE);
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

it("working: what it does now, how far, and never back", async () => {
  await now({ status: "gating", exportId: "e" as never });
  expect([state(), get("export-stage")?.textContent]).toEqual(["working", words.preparing]);
  expect((get("export-cancel") as HTMLButtonElement).disabled).toBe(false);
  await now({ gettingMusic: true });
  expect(get("export-stage")?.textContent).toBe(soundCopy.export.gettingMusic);
  await now({ gettingMusic: false, status: "rendering", done: 40, total: 100 });
  expect(get("export-stage")?.textContent).toBe(words.making);
  expect(text()).toContain(messages.export.percent(40));
  // The phone began the frames again (D-238).
  await now({ done: 5 });
  expect(get("export-progress")?.getAttribute("aria-valuenow")).toBe("40");
  await now({ status: "muxing" });
  expect(get("export-stage")?.textContent).toBe(words.finishing);
  expect(text()).toContain(phoneWords.work.keepOpen);
  // Another export begins at nothing.
  await now({ exportId: "f" as never, status: "rendering", done: 1 });
  expect(get("export-progress")?.getAttribute("aria-valuenow")).toBe("1");
});

it.each([
  ["its end", () => finished()],
  ["a failure", () => now(failed("E_ENCODE_VIDEO"))],
  ["a cancel", () => now({ status: "idle" })],
  ["the screen's own going", () => act(async () => { root.render(null); await Promise.resolve(); })],
])("the phone is kept awake once while it works, and let go at %s", async (_, end) => {
  await now({ status: "gating" });
  await now({ status: "rendering", done: 1, total: 9 });
  expect([did.awake.mock.calls.length, did.letGo.mock.calls.length]).toEqual([1, 0]);
  await end();
  expect([did.awake.mock.calls.length, did.letGo.mock.calls.length]).toEqual([1, 1]);
});

it.each([["Android's back", back], ["Cancel", () => press("export-cancel")]])("%s asks first; 'Keep going' changes nothing, 'Stop' stops it", async (_, ask) => {
  await now({ status: "rendering", done: 1, total: 9 });
  await wait();
  await ask();
  await wait();
  expect(get("phone-ask")?.textContent).toContain(phoneWords.ask.stopExport.title);
  await press("ask-no");
  await wait();
  expect([state(), did.cancelJob.mock.calls.length]).toEqual(["working", 0]);
  await ask();
  await wait();
  await press("ask-yes");
  expect(did.cancelJob).toHaveBeenCalledExactlyOnceWith("export");
});

it("back before the job has begun asks at once, and 'Stop' stops it at once (D-1095)", async () => {
  await now({ status: "gating" });
  await wait();
  await back();
  expect(get("phone-ask")?.textContent).toContain(phoneWords.ask.stopExport.title);
  let stopped = (): void => undefined;
  did.cancelJob.mockReturnValueOnce(new Promise<undefined>((resolve) => { stopped = () => { resolve(undefined); }; }));
  await press("ask-yes");
  expect(did.cancelJob).toHaveBeenCalledExactlyOnceWith("export");
  expect([(get("export-cancel") as HTMLButtonElement).disabled, get("export-stage")?.textContent]).toEqual([true, words.stopping]);
  await now({ status: "idle" });
  await act(async () => { stopped(); await Promise.resolve(); });
  expect(state()).toBeUndefined();
});

it.each([[0, "img"], [499, "img"], [500, "canvas"], [9000, "canvas"]])("the picture of a video that stands at %i ms: in the blurred opening the sharp first one (%s)", async (position, shown) => {
  URL.createObjectURL = vi.fn(() => "blob:first");
  URL.revokeObjectURL = vi.fn();
  HTMLCanvasElement.prototype.getContext = vi.fn(function (this: HTMLCanvasElement) { return { canvas: this, drawImage: vi.fn(), getImageData: () => ({ data: [9, 9, 9, 255] }) }; }) as never;
  const video = document.body.appendChild(document.createElement("canvas"));
  video.dataset["testid"] = "preview-canvas";
  usePreviewStore.setState({ position: position as never });
  useIntakeStore.setState({ picture: new Blob(["first"]) });
  await now({ status: "gating", exportId: "e" as never });
  await wait();
  const own = document.querySelector('[data-testid="phone-export"] canvas')?.hasAttribute("data-drawn");
  expect([own, document.querySelector('[data-testid="phone-export"] img') !== null]).toEqual(shown === "canvas" ? [true, false] : [false, true]);
  video.remove();
});

it("'Stop' said to an export that then fails by itself stops nothing later", async () => {
  await now({ status: "gating" });
  await press("export-cancel");
  await wait();
  await press("ask-yes");
  await now(failed("E_ENCODE_VIDEO"));
  expect(state()).toBe("failed");
  await now({ status: "rendering", done: 1, total: 9 });
  expect(did.cancelJob).toHaveBeenCalledTimes(1);
});

it("a file that is being saved cannot be stopped: Cancel is off and back is quiet", async () => {
  await now({ status: "saving" });
  await wait();
  expect((get("export-cancel") as HTMLButtonElement).disabled).toBe(true);
  await back();
  expect(state()).toBe("working");
  expect(get("ask-yes")).toBeNull();
});

it("ready: length and size, Share from the tap with the short's name, Save once, Done back to the editor", async () => {
  await finished();
  expect([state(), get("export-ready")?.textContent]).toEqual(["ready", words.ready]);
  expect(text()).toContain("28 seconds · 29 MB");
  act(() => { get("export-share")?.click(); });
  expect(did.share).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: NAME, type: "video/mp4" }));
  await wait();
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  const saved: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const later = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); await Promise.resolve(); });
  await press("export-save");
  await press("export-save");
  expect(saved).toEqual([NAME]);
  expect(text()).toContain(words.look);
  // Chrome's own window may have been cancelled: later, and not before, another copy can be asked for.
  await later(4900);
  expect(get("export-save")?.textContent).toBe(words.saved);
  await later(200);
  expect([get("export-save")?.textContent, text().includes(words.look)]).toEqual([words.saveAgain, true]);
  await press("export-save");
  expect([saved.length, get("export-save")?.textContent]).toEqual([2, words.saved]);
  vi.useRealTimers();
  await press("export-finish");
  expect(document.getElementById("editor")).not.toBeNull();
  expect(useReadyStore.getState().ready).toBeNull();
});

it("two quick taps on Share open one sheet; one that Android refuses gives Save its place", async () => {
  let answer: (said: string) => void = () => undefined;
  did.share.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
  await finished();
  await press("export-share");
  await press("export-share");
  expect(did.share).toHaveBeenCalledOnce();
  await act(async () => { answer("failed"); await Promise.resolve(); });
  expect(get("export-share")).toBeNull();
  expect(get("export-too-large")?.textContent).toBe(words.tooLarge);
});

it("a short that is too large to share offers Save alone, and says why", async () => {
  did.canShare = false;
  await finished(300_000_000);
  expect(get("export-share")).toBeNull();
  expect(get("export-too-large")?.textContent).toBe(words.tooLarge);
  expect(get("export-save")).not.toBeNull();
});

it("what could not be done has no tick; back is Done", async () => {
  await finished(29_000_000, { summary: { sound_fallback: "voice" } as never });
  expect(document.querySelector("[data-missed]")?.textContent).toBe(soundCopy.export.voiceAlone);
  expect(document.querySelector("[data-missed] svg")).toBeNull();
  await wait();
  await back();
  expect(document.getElementById("editor")).not.toBeNull();
});

it("failed: plain words, the reason only where it helps, Try again and the way back", async () => {
  await now(failed("E_MUX"));
  expect(state()).toBe("failed");
  expect(get("export-failed")?.textContent).toBe(`${words.failed}${words.failedBody}`);
  expect(did.failureShown).toHaveBeenCalledOnce();
  await now(failed("E_STORAGE_QUOTA"));
  expect(get("export-failed")?.textContent).toContain(messages.errors.E_STORAGE_QUOTA.body);
  await press("export-again");
  expect(did.startExport).toHaveBeenCalledExactlyOnceWith("c");
  await press("export-close");
  expect(did.dismissExport).toHaveBeenCalledOnce();
  await wait();
  await back();
  expect(did.dismissExport).toHaveBeenCalledTimes(2);
});
