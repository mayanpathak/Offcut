// @vitest-environment jsdom
// App (docs/app P515, P517, P518): the question at the gate, and one video from its work to the editor: never a list, opened
// once by itself, a card of its own when it failed.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { phoneWords } from "../../copy/phone-words";
import { shortsCopy } from "../../copy/shorts";
import { useClipStore } from "../../state/clip-store";
import { NO_INTAKE, useIntakeStore } from "../../state/phone-intake-store";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";

const words = phoneWords.oneVideo;
const did = vi.hoisted(() => ({
  can: true, one: true, room: true, came: true, start: vi.fn(() => Promise.resolve()), choose: vi.fn(), copy: vi.fn(() => Promise.resolve()),
  open: vi.fn(() => Promise.resolve("opened")), retry: vi.fn(() => Promise.resolve()), cancel: vi.fn(() => Promise.resolve()),
  part: async (id: string) => { const react = await import("react"); return () => react.createElement("section", { "data-testid": id }); },
}));
vi.mock("../../usecases/one-video", () => ({ canBeOneVideo: () => did.can, roomForOneVideo: () => Promise.resolve(did.room), startOneVideo: did.start, chooseOneVideo: did.choose, copyAgain: did.copy, isOneVideo: (id: string | null) => id !== null && did.one }));
vi.mock("../../usecases/open-short", () => ({ openShort: did.open }));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: did.cancel, retryShortAt: did.retry }));
vi.mock("../../usecases/continue-source", () => ({ restoreSource: () => Promise.resolve(), resumeSource: () => Promise.resolve(), continueSource: vi.fn() }));
vi.mock("../components/SourceGate", async () => ({ SourceGate: await did.part("source-gate") }));
vi.mock("../components/SourceProgress", async () => ({ SourceProgress: await did.part("source-progress") }));
vi.mock("../components/SourceTranscript", async () => ({ SourceTranscript: await did.part("source-transcript") }));
vi.mock("./PhoneShorts", async () => ({ PhoneShorts: await did.part("shorts-page") }));
vi.mock("./PhoneSays", () => ({ PhoneSays: () => null }));
vi.mock("./PhoneSignIn", () => ({ PhoneSignIn: () => null }));
vi.mock("./PhoneChrome", () => ({ cameFromOurs: () => did.came }));

import { PhoneLongPage } from "./PhoneLongPage";

let root: Root;
let router: ReturnType<typeof createMemoryRouter>;
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const tap = async (id: string) => { get(id)?.click(); await settle(); };
const row = (state: string, failure?: string) => ({ sourceId: "s1", shortId: 0, clipId: "c", state, kept: false, deleted: false, spec: {}, ...(failure === undefined ? {} : { failure }) }) as never;
const set = async (change: Partial<ReturnType<typeof useSourceStore.getState>>, rows?: never[]) => {
  await act(async () => { if (rows !== undefined) useShortsStore.getState().setRows("s1" as never, rows); useSourceStore.setState(change); await Promise.resolve(); });
  await settle();
};
const gated = (reason = "ready", replaces: object | null = null) => ({ status: "gated", gate: { reason }, info: { duration: 120_000 }, replaces }) as never;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  Object.assign(did, { can: true, one: true, room: true, came: true });
  useSourceStore.setState({ ...useSourceStore.getInitialState(), status: "gated" }, true);
  useShortsStore.setState(useShortsStore.getInitialState(), true);
  useIntakeStore.setState(NO_INTAKE);
  useClipStore.setState({ ...useClipStore.getInitialState(), clipId: "c" as never }, true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  router = createMemoryRouter([{ path: "/app", element: createElement("p", { "data-testid": "home" }) }, { path: "/app/long", element: createElement(PhoneLongPage, { appPath: "/app" }) }], { initialEntries: ["/app", "/app/long"] });
  await act(async () => { root.render(createElement(RouterProvider, { router })); await Promise.resolve(); });
});
afterEach(() => act(async () => { root.unmount(); await Promise.resolve(); }));

it.each(["checking", "signed_out", "unavailable", "storage_low"])("the gate comes first while it says %s", async (reason) => {
  await set(gated(reason));
  expect(get("source-gate")).not.toBeNull();
  expect(get("phone-choice")).toBeNull();
});

it("asks what the recording should become, names the shorts that go, and starts one video once", async () => {
  await set(gated("ready", { count: 3, since: 1 }));
  expect(get("phone-choice")?.textContent).toContain(words.question);
  expect(get("source-replaces")?.textContent).toBe(shortsCopy.replace(3, 1));
  let done = (): void => undefined;
  did.start.mockImplementationOnce(() => new Promise((resolve) => { done = () => { resolve(undefined); }; }));
  await tap("choose-one");
  await tap("choose-one");
  expect(did.start).toHaveBeenCalledOnce();
  await act(async () => { done(); await Promise.resolve(); });
});

it("'Shorts' goes on to the gate, as today; so does a recording that cannot stay whole", async () => {
  await set(gated());
  await tap("choose-shorts");
  expect(did.choose).toHaveBeenCalledWith("shorts");
  expect(get("source-gate")).not.toBeNull();
  expect(did.start).not.toHaveBeenCalled();
});

it("a recording that cannot stay whole meets the gate alone", async () => {
  did.can = false;
  await set(gated());
  expect(get("source-gate")).not.toBeNull();
});

it("without room it says so and does not start, and Shorts can still be chosen", async () => {
  did.room = false;
  await set(gated());
  expect(get("phone-choice")?.textContent).toContain(words.noRoom);
  await tap("choose-one");
  expect(did.start).not.toHaveBeenCalled();
  expect((get("choose-shorts") as HTMLButtonElement).disabled).toBe(false);
});

it.each(["directing", "copying_parts", "preparing_shorts"] as const)("%s: its own work screen, no list, no wish card", async (status) => {
  await set({ status, sourceId: "s1" as never }, [row("preparing")]);
  expect(get("one-video-work")?.textContent).toContain(words.making);
  expect(get("shorts-page")).toBeNull();
  expect(get("phone-long")?.hasAttribute("data-one-video")).toBe(true);
  expect(did.open).not.toHaveBeenCalled();
});

it("opens by itself once it is ready, never before, and once", async () => {
  await set({ status: "preparing_shorts", sourceId: "s1" as never }, [row("ready")]);
  expect(did.open).not.toHaveBeenCalled();
  await set({ status: "shorts_ready" });
  expect(did.open).toHaveBeenCalledExactlyOnceWith(0);
  expect(router.state.location.pathname).toBe("/app");
  expect(router.state.historyAction).toBe("POP");
});

it("a page opened by its address goes to the editor all the same", async () => {
  did.came = false;
  await set({ status: "shorts_ready", sourceId: "s1" as never }, [row("ready")]);
  expect(router.state.location.pathname).toBe("/app");
  expect(router.state.historyAction).toBe("REPLACE");
});

it("a person who went Home while it opened stays there, with the video behind Continue", async () => {
  let opened: (outcome: string) => void = () => undefined;
  did.open.mockImplementationOnce(() => new Promise((resolve) => { opened = resolve; }));
  await set({ status: "shorts_ready", sourceId: "s1" as never }, [row("ready")]);
  await act(() => router.navigate(-1));
  await act(async () => { opened("opened"); await Promise.resolve(); });
  expect(useIntakeStore.getState().away).toBe("c");
  expect(router.state.location.pathname).toBe("/app");
});

it("a video that could not be prepared has its card, and 'Try again' prepares it", async () => {
  await set({ status: "shorts_ready", sourceId: "s1" as never }, [row("failed", "E_INTERNAL")]);
  expect(get("one-video-failed")?.textContent).toContain(words.failed);
  // A screen reader hears the alert, and never "ready" before it is (P525).
  const said = () => document.querySelector('[aria-live="polite"]')?.textContent;
  expect(said()).toBe("");
  await set({}, [row("preparing")]);
  expect(said()).toBe(words.making);
  await set({}, [row("failed", "E_INTERNAL")]);
  await tap("one-video-again");
  expect(did.retry).toHaveBeenCalledWith(0);
  await set({}, [row("ready")]);
  expect(did.open).toHaveBeenCalledOnce();
});

it("one whose copy failed asks for the video again; 'Start over' lets go of it", async () => {
  await set({ status: "shorts_ready", sourceId: "s1" as never }, [row("failed", "E_SOURCE_PART_COPY")]);
  expect(get("one-video-again")?.textContent).toBe(words.chooseAgain);
  const field = get("one-video-file") as HTMLInputElement;
  const file = new File(["v"], "v.mp4");
  Object.defineProperty(field, "files", { value: [file] });
  await act(async () => { field.dispatchEvent(new Event("change", { bubbles: true })); await Promise.resolve(); });
  expect(did.copy).toHaveBeenCalledWith(file);
  expect(did.retry).not.toHaveBeenCalled();
  await tap("source-over");
  expect(did.cancel).toHaveBeenCalledOnce();
  expect(router.state.location.pathname).toBe("/app");
});
