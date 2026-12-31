// @vitest-environment jsdom
// App (docs/app P503): the long page on a phone: which screen stands for which stage, the way Home when there is nothing,
// the words of a problem, and the screen kept awake while a finished list is added to.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { longErrors, longPageDuration } from "../../copy/long";
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import type { SourceStatus } from "../../state/machines/source-machine";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";

const did = vi.hoisted(() => ({ held: 0, restore: vi.fn(() => Promise.resolve()), resume: vi.fn(() => Promise.resolve()), goOn: vi.fn(() => Promise.resolve()), cancel: vi.fn(() => Promise.resolve()),
  /** A screen of the website's, by its name only. */
  part: async (id: string) => { const react = await import("react"); return () => react.createElement("section", { "data-testid": id }); } }));
vi.mock("../../platform/wake-lock", () => ({ holdAwake: () => { did.held += 1; return { release: () => { did.held -= 1; } }; } }));
vi.mock("../../usecases/continue-source", () => ({ restoreSource: did.restore, resumeSource: did.resume, continueSource: did.goOn }));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: did.cancel }));
vi.mock("../components/SourceGate", async () => ({ SourceGate: await did.part("source-gate") }));
vi.mock("../components/SourceProgress", async () => ({ SourceProgress: await did.part("source-progress") }));
vi.mock("../components/SourceTranscript", async () => ({ SourceTranscript: await did.part("source-transcript") }));
vi.mock("../pages/ShortsPage", async () => ({ ShortsPage: await did.part("shorts-page") }));
vi.mock("./PhoneSays", () => ({ PhoneSays: () => null }));
vi.mock("./PhoneSignIn", () => ({ PhoneSignIn: () => null }));

import { PhoneLongPage } from "./PhoneLongPage";

let root: Root;
let router: ReturnType<typeof createMemoryRouter>;
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const source = (change: Partial<ReturnType<typeof useSourceStore.getState>>) => act(async () => { useSourceStore.setState(change); await Promise.resolve(); });
async function draw(status: SourceStatus, change: Partial<ReturnType<typeof useSourceStore.getState>> = {}): Promise<void> {
  useSourceStore.setState({ ...useSourceStore.getInitialState(), status, ...change }, true);
  router = createMemoryRouter([{ path: "/app", element: createElement("p", { "data-testid": "home" }) }, { path: "/app/long", element: createElement(PhoneLongPage, { appPath: "/app" }) }], { initialEntries: ["/app/long"] });
  await act(async () => { root.render(createElement(RouterProvider, { router })); await Promise.resolve(); });
  await settle();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  did.held = 0;
  useShortsStore.setState({ ...useShortsStore.getInitialState() }, true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(() => act(async () => { root.unmount(); await Promise.resolve(); }));

it.each([
  ["probing", "source-gate"], ["gated", "source-gate"], ["extracting_audio", "source-progress"], ["transcribing", "source-progress"], ["paused", "source-progress"], ["awaiting_file", "source-progress"],
  ["transcribed", "source-transcript"], ["directing", "source-directing"], ["copying_parts", "shorts-page"], ["preparing_shorts", "shorts-page"],
] as const)("%s shows %s", async (status, id) => {
  await draw(status);
  expect(get(id)).not.toBeNull();
  expect(router.state.location.pathname).toBe("/app/long");
});

it("a ready list with no short says so, and starts over", async () => {
  await draw("shorts_ready");
  expect(get("shorts-empty")?.textContent).toContain(shortsCopy.empty);
  await act(async () => { get("source-over")?.click(); await Promise.resolve(); });
  expect(router.state.location.pathname).toBe("/app");
});

it("with nothing here it looks on the phone first, then goes Home", async () => {
  await draw("idle");
  expect(did.restore).toHaveBeenCalledOnce();
  expect(router.state.location.pathname).toBe("/app");
});

it("a video found on the phone stays, and one that was let go of leads Home without another look", async () => {
  did.restore.mockImplementationOnce(() => { useSourceStore.setState({ resumable: { sourceId: "s1" as never, stage: "transcribing" } }); return Promise.resolve(); });
  await draw("idle");
  expect(get("source-resume")?.textContent).toBe(messages.long.continueVideo);
  await source({ status: "transcribing", resumable: null });
  await source({ status: "idle" });
  expect(router.state.location.pathname).toBe("/app");
  expect(did.restore).toHaveBeenCalledOnce();
});

it("the moment between 'Continue' and the video's stage is not an empty page", async () => {
  const id = "s-1" as unknown as NonNullable<ReturnType<typeof useSourceStore.getState>["sourceId"]>;
  await draw("idle", { resumable: { sourceId: id, stage: "extracting_audio" } });
  await source({ sourceId: id, resumable: null });
  expect(router.state.location.pathname).toBe("/app/long");
  await source({ status: "awaiting_file" });
  expect(get("source-progress")).not.toBeNull();
});

it("'Continue' on Home is enough: the video goes on by itself", async () => {
  await draw("idle", { resumable: { sourceId: "s1" as never, stage: "transcribing" } });
  expect(did.resume).toHaveBeenCalledOnce();
});

it.each([
  ["failed", { failure: { code: "E_SOURCE_READ" } }, longErrors.E_SOURCE_READ.title, true],
  ["failed", { failure: { code: "REJECT_NO_SPEECH" } }, messages.rejections.REJECT_NO_SPEECH.title, false],
  ["failed", { failure: { code: "AUDIO_QUOTA" } }, "", false],
  ["rejected", { rejected: "REJECT_DURATION" as never }, longPageDuration.title, false],
] as const)("%s says why and offers what can help", async (status, change, title, again) => {
  await draw(status, change);
  expect(get("source-problem")?.textContent).toContain(title);
  expect(get("source-problem")?.querySelector("h2")?.textContent).not.toBe("");
  expect(get("source-again") !== null).toBe(again);
  await act(async () => { get("source-over")?.click(); await Promise.resolve(); });
  expect(did.cancel).toHaveBeenCalledOnce();
});

it("keeps the phone awake while more shorts are asked for or one is made again, and lets go after", async () => {
  await draw("shorts_ready");
  const shorts = (change: object) => act(async () => { useShortsStore.setState(change); await Promise.resolve(); });
  expect(did.held).toBe(0);
  await shorts({ later: true });
  expect(did.held).toBe(1);
  await shorts({ later: false, queue: "running", rows: [{ state: "preparing" }] });
  expect(did.held).toBe(1);
  await shorts({ queue: "done", rows: [{ state: "ready" }] });
  expect(did.held).toBe(0);
  await shorts({ later: true });
  await act(async () => { await router.navigate("/app"); });
  expect(did.held).toBe(0);
});
