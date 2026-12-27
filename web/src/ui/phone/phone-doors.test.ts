// @vitest-environment jsdom
// App (docs/app P479; §9.8): the five starts of an export on a phone, each by its own button and through the real
// `start-export.ts`, end on the one ready screen: Export, the last free export's "Export it", "Faster: 720p", "Try again"
// and the kept file. The worker, the disk and the account are stood for.
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  up720: false, token: "", renders: [] as string[], fail: false, hold: null as Promise<void> | null, reads: null as ((signal: AbortSignal) => Promise<void>) | null, track: vi.fn(),
  exportClip: (_: { exportId: string }): Promise<unknown> => Promise.resolve(_),
  file: () => new File(["film"], "stored.mp4"),
}));
vi.mock("../../config/features", () => ({ FEATURES: { finished_look: true } }));
vi.mock("../../analytics/client", () => ({ track: m.track }));
vi.mock("../../platform/phone", async (real) => ({ ...(await real<object>()), upright720Only: () => m.up720 }));
vi.mock("../../platform/phone-share", () => ({ canShareFile: () => true, shareFile: vi.fn() }));
vi.mock("../../platform/wake-lock", () => ({ holdAwake: () => ({ release: () => undefined }) }));
vi.mock("../../workers/pool", async () => {
  const { WorkerCallError } = await vi.importActual<typeof import("../../workers/rpc")>("../../workers/rpc");
  const plan = () => ({ kind: m.token.includes("creator") ? "creator" : "free", video_bitrate: 8, audio_bitrate: 1 });
  m.exportClip = async ({ exportId }) => {
    m.renders.push(exportId);
    await m.hold;
    if (m.fail) throw new WorkerCallError({ code: "E_MUX", stage: "mux", retryable: true } as never);
    return { opfsPath: `exports/${exportId}.mp4`, summary: { voice_cleaned: true, captions_emphasized: 1, visual_moments: 2 }, stageTimings: [] };
  };
  return {
    WorkerCallError, whenFree: (call: () => unknown) => call(), whenReleased: (call: () => unknown) => call(),
    pool: { restartWorker: () => undefined, render: {
      exportProfile: () => Promise.resolve(plan()), exportProfile720: () => Promise.resolve(plan()),
    } },
  };
});
vi.mock("../../usecases/control-preview", () => ({ lockForExport: () => Promise.resolve(), unlockAfterExport: () => undefined, reloadPreview: () => Promise.resolve() }));
vi.mock("../../usecases/frame-clip", () => ({ holdReadForExport: () => undefined, readWholeForExport: (_: unknown, signal: AbortSignal) => m.reads?.(signal) ?? Promise.resolve() }));
vi.mock("../../usecases/frame-unread", () => ({ unreadAsPartial: () => Promise.resolve() }));
vi.mock("../../usecases/export-sound", () => ({ soundKeyOf: () => Promise.resolve(undefined), soundForExport: () => Promise.resolve({ fallback: false }), exportEntry: () => m.exportClip }));
vi.mock("../../usecases/export-brolls", () => ({ brollsWhole: () => true }));
vi.mock("../../usecases/voice-program", () => ({ programOn: () => false, voiceOf: () => "clean", readVoice: () => Promise.resolve(new Float32Array(4)) }));
vi.mock("../../persistence/opfs", async (real) => ({
  ...(await real<object>()), OpfsError: class extends Error {}, getFile: () => Promise.resolve(m.file()), remove: () => Promise.resolve(), freeBytes: () => Promise.resolve(null), size: () => Promise.resolve(null),
  readProgram: () => Promise.resolve(new Float32Array(4)), readLevel: () => Promise.resolve(new Float32Array(4)),
}));
vi.mock("../../persistence/clips-repo", () => ({ get: () => Promise.resolve(undefined), toBytes: (n: number) => n }));
vi.mock("../../persistence/entitlement-repo", () => ({ get: () => Promise.resolve({ token: m.token, storedAt: 0 }), put: () => Promise.resolve() }));
vi.mock("../../persistence/receipt-outbox", () => ({ enqueue: () => Promise.resolve(), flushOutbox: () => Promise.resolve() }));
vi.mock("../../persistence/render-cache-repo", () => ({ RENDERER_VERSION: 1, cacheKey: () => Promise.resolve("k"), lookup: () => Promise.resolve(undefined), put: () => Promise.resolve(), clear: () => Promise.resolve() }));
vi.mock("./PhoneSignIn", () => ({ PhoneSignIn: () => null }));

import { phoneWords } from "../../copy/phone-words";
import { useAuthStore } from "../../state/auth-store";
import { useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { useExportStore } from "../../state/export-store";
import { NO_INTAKE, useIntakeStore } from "../../state/phone-intake-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { useReadyStore } from "../../state/phone-ready-store";
import { letGoReady, readyFile } from "../../usecases/phone-deliver";
import { PhoneExport, useExportView, useReadyScreen } from "./PhoneExport";
import { KeptShort, PhoneExportButton } from "./PhoneExportButton";

let root: Root;
function Page() {
  useReadyScreen();
  const view = useExportView();
  return createElement(Fragment, null, createElement(PhoneExportButton), createElement(KeptShort), view === null ? null : createElement(PhoneExport, { view, shown: true }));
}
const wait = (ms = 25) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const press = async (id: string) => { await act(async () => { get(id)?.click(); await Promise.resolve(); }); await wait(); };
const state = () => get("phone-export")?.getAttribute("data-state");
/** The last second of December 2026, in UTC. */
const DECEMBER = Date.UTC(2027, 0, 1) / 1000 - 1;
const on = async (plan: "free" | "creator", left = 3) => {
  const now = Math.floor(Date.now() / 1000);
  const token = `${btoa(JSON.stringify({ v: 1, sub: "me", plan, free_exports_remaining: left, period_end: DECEMBER, iat: now, exp: now + 86_400 }))}.${plan}`;
  m.token = token;
  await act(async () => { const { setToken } = await import("../../state/entitlement-store"); setToken(token); });
};
const isReady = () => { expect([state(), readyFile()?.name.endsWith(".mp4"), get("export-share") !== null, get("export-save") !== null]).toEqual(["ready", true, true, true]); };

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(m, { up720: false, renders: [], fail: false, hold: null, reads: null });
  m.track.mockClear();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  // The reason of a button that waits is a popover, which jsdom has not.
  HTMLElement.prototype.showPopover = vi.fn();
  HTMLElement.prototype.hidePopover = vi.fn();
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  setPhoneState({ phone: true, inApp: true });
  useAuthStore.setState({ status: "signed_in" });
  useClipStore.setState({ ...useClipStore.getInitialState(), status: "ready", clipId: "c" as never, clipInfo: { duration: 28_000 } as never, transcript: { words: [] } as never, plan: { items: [], cuts: [] } as never, timeMap: { segments: [] } }, true);
  useExportStore.setState(useExportStore.getInitialState(), true);
  useEntitlementStore.setState(useEntitlementStore.getInitialState(), true);
  useReadyStore.setState({ ready: null, kept: null });
  useIntakeStore.setState(NO_INTAKE);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  await on("creator");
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

it("Export ends on the ready screen; a second tap meanwhile starts nothing", async () => {
  let go = (): void => undefined;
  m.hold = new Promise((r) => { go = r; });
  await press("export");
  expect(state()).toBe("working");
  await press("export");
  await press("export-faster");
  expect(m.renders).toHaveLength(1);
  go();
  await wait();
  isReady();
  expect(m.renders).toHaveLength(1);
});

it("the last free export is asked for; 'Export it' ends on the ready screen", async () => {
  await on("free", 1);
  await press("export");
  expect([state(), m.renders.length]).toEqual([undefined, 0]);
  expect(get("phone-ask")?.textContent).toContain(phoneWords.ask.lastExport.title);
  await press("ask-yes");
  isReady();
});

it("'Faster: 720p' ends on the ready screen, its file named so", async () => {
  await press("export-faster");
  isReady();
  expect(readyFile()?.name).toMatch(/-720p\.mp4$/);
});

it("'Try again' after a failure ends on the ready screen", async () => {
  m.fail = true;
  await press("export");
  expect(state()).toBe("failed");
  m.fail = false;
  await press("export-again");
  isReady();
});

it("after Done the kept file leads to the same screen without a new export, while the short is as it was", async () => {
  await press("export");
  await press("export-finish");
  expect(state()).toBeUndefined();
  await press("export-kept");
  isReady();
  expect(m.renders).toHaveLength(1);
  await press("export-finish");
  await act(async () => { useClipStore.setState((s) => ({ edit: { ...s.edit, crop_offset: 0.1 } })); await Promise.resolve(); });
  expect(get("export-kept")).toBeNull();
});

it("'Faster: 720p' is not offered on Free, nor where every export is 720p", async () => {
  expect(get("export-faster")).not.toBeNull();
  await on("free");
  expect(get("export-faster")).toBeNull();
  m.up720 = true;
  await on("creator");
  expect(get("export-faster")).toBeNull();
});

it("with no free export left it says when they come back, without a price, and starts nothing", async () => {
  await on("free", 0);
  await press("export");
  const said = get("phone-tell")?.textContent ?? "";
  expect(said).toContain("You have used this month's 3 free exports");
  expect(said).toContain("They come back on 1 January.");
  expect(said).not.toMatch(/\$|Creator/);
  await press("tell-close");
  expect(useExportStore.getState().gate).toBeNull();
  expect([state(), m.renders.length]).toEqual([undefined, 0]);
});

it("'Stop' in an export's first seconds, while the clip is still being read: the editor again, and nothing was drawn (D-1095)", async () => {
  // The read ends when it hears of the stop, as the real one does; the pool has no `cancel` here, so none may be asked for.
  m.reads = (signal) => new Promise((resolve) => { signal.addEventListener("abort", () => { resolve(); }, { once: true }); });
  await press("export");
  expect([state(), useExportStore.getState().status]).toEqual(["working", "gating"]);
  await press("export-cancel");
  await press("ask-yes");
  expect([state(), useExportStore.getState().status, m.renders.length]).toEqual([undefined, "idle", 0]);
  expect(m.track).toHaveBeenCalledWith({ name: "job_cancelled", props: { stage: "render_encode" } });
  // And the next one goes its whole way.
  m.reads = null;
  await press("export");
  isReady();
});
