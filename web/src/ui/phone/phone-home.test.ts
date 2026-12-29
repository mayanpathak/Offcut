// @vitest-environment jsdom
// App (docs/app P471): Home as a person finds it: the two fields, the lost recording, the card with what is really there,
// the screens' coming and going. The way in itself is `phone-intake.test.ts`' matter.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { useCapabilityStore } from "../../state/capability-store";
import { useClipStore } from "../../state/clip-store";
import { useHistoryStore } from "../../state/history";
import { NO_INTAKE, useIntakeStore } from "../../state/phone-intake-store";
import { type ListedShort, useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";

const way = vi.hoisted(() => ({ takeVideo: vi.fn(), takeSample: vi.fn(), homeShown: vi.fn(), kept: false, lost: false, over: undefined as "working" | "open" | undefined, opened: vi.fn(), back: vi.fn(), letGo: vi.fn(), goOn: vi.fn() }));
vi.mock("../../usecases/phone-intake", async (real) => ({
  canTake: (await real<typeof import("../../usecases/phone-intake")>()).canTake,
  takeVideo: way.takeVideo, takeSample: way.takeSample, homeShown: way.homeShown, letGo: way.letGo, goOn: way.goOn,
  workIsKept: () => Promise.resolve(way.kept), recordingLost: () => way.lost, closedOver: () => way.over, recordingOpened: way.opened, recordingBack: way.back,
}));

import { homeCard, type HomeFacts } from "./home-card";
import { IntakeSheets, refusalWords } from "./IntakeSheets";
import { PhoneHome } from "./PhoneHome";
import { ScreenLayer } from "./ScreenLayer";

let root: Root;
const words = phoneWords.home;
const onContinue = vi.fn();
const draw = (what: Parameters<Root["render"]>[0]) => act(async () => { root.render(what); await new Promise((r) => setTimeout(r, 10)); });
const home = () => draw(createElement(PhoneHome, { onAccount: () => undefined, onContinue }));
const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`[data-testid="${id}"]`);
const row = (over: Partial<ListedShort> = {}) => ({ shortId: 1, state: "ready", kept: false, deleted: false, spec: { title: "The first one" }, ...over }) as unknown as ListedShort;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  way.kept = false;
  way.lost = false;
  way.over = undefined;
  useCapabilityStore.setState({ status: "supported" });
  useClipStore.setState({ status: "idle" });
  useSourceStore.setState({ status: "idle", resumable: null });
  useShortsStore.setState({ rows: [], open: null });
  useHistoryStore.setState({ canUndo: false });
  useIntakeStore.setState(NO_INTAKE);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  vi.unstubAllGlobals();
});

it("Record asks for the camera and takes videos only; Choose has today's list", async () => {
  await home();
  const record = get<HTMLInputElement>("record-input");
  expect(record?.getAttribute("accept")).toBe("video/*");
  expect(record?.hasAttribute("capture")).toBe(true);
  expect(record?.getAttribute("capture")).toBe("");
  expect(get("choose-input")?.getAttribute("accept")).toBe("video/mp4,video/quicktime,.mp4,.mov");
  expect(get("choose-input")?.hasAttribute("capture")).toBe(false);
});

it("takes a chosen video and empties the field, so that the same one can be chosen again", async () => {
  await home();
  const field = get<HTMLInputElement>("choose-input");
  const film = new File(["x"], "a.mp4");
  let value = "C:\\fakepath\\a.mp4";
  if (field === null) throw new Error("no field");
  Object.defineProperty(field, "files", { value: [film] });
  Object.defineProperty(field, "value", { get: () => value, set: (v: string) => { value = v; } });
  await act(async () => { field.dispatchEvent(new Event("change", { bubbles: true })); await Promise.resolve(); });
  expect(way.takeVideo).toHaveBeenCalledExactlyOnceWith(film);
  expect(value).toBe("");
});

it("marks the camera before it opens, and takes the mark away when it was left without a video", async () => {
  await home();
  const field = get<HTMLInputElement>("record-input");
  const click = vi.spyOn(field as HTMLInputElement, "click").mockImplementation(() => { expect(way.opened).toHaveBeenCalledOnce(); });
  await act(async () => { get("record")?.click(); await Promise.resolve(); });
  expect(click).toHaveBeenCalledOnce();
  field?.dispatchEvent(new Event("cancel"));
  expect(way.back).toHaveBeenCalledOnce();
});

it("says where a lost recording is", async () => {
  way.lost = true;
  await home();
  expect(document.querySelector('[role="status"]')?.textContent).toBe(words.lost);
  expect(document.body.textContent).not.toContain(words.limits);
});

it.each([["working", words.closedWorking], ["open", words.closedOpen]] as const)("says that a clip was lost when the page was closed over it (%s)", async (over, said) => {
  way.over = over;
  await home();
  expect(document.querySelector('[role="status"]')?.textContent).toBe(said);
});

it("opens no chooser while a video is in work, and shows the work", async () => {
  useSourceStore.setState({ status: "transcribing" });
  await home();
  const click = vi.spyOn(get<HTMLInputElement>("choose-input") as HTMLInputElement, "click");
  await act(async () => { get("choose")?.click(); get("record")?.click(); await Promise.resolve(); });
  expect(click).not.toHaveBeenCalled();
  expect(way.opened).not.toHaveBeenCalled();
  expect(get("choose")?.getAttribute("aria-disabled")).toBe("true");
  expect(get("home-card")?.textContent).toContain(words.longWorking);
  await act(async () => { get("home-continue")?.click(); await Promise.resolve(); });
  expect(onContinue).toHaveBeenCalledWith("long");
});

it.each([["choose", "choose-input"], ["record", "record-input"]])("another video over an edited one asks first, and a yes only opens the chooser (%s)", async (button, field) => {
  useClipStore.setState({ status: "ready" });
  useHistoryStore.setState({ canUndo: true });
  await home();
  const click = vi.spyOn(get<HTMLInputElement>(field) as HTMLInputElement, "click").mockImplementation(() => undefined);
  const tap = (id: string) => act(async () => { get(id)?.click(); await new Promise((r) => setTimeout(r, 10)); });
  await tap(button);
  expect(get("phone-ask")?.textContent).toContain(phoneWords.ask.startOver.body);
  await tap("ask-no");
  expect(click).not.toHaveBeenCalled();
  expect(way.opened).not.toHaveBeenCalled();
  await tap(button);
  await tap("ask-yes");
  expect(click).toHaveBeenCalledOnce();
  expect(useClipStore.getState().status).toBe("ready");
});

it.each([["no edits", false, null], ["a list's short, which keeps its own", true, 3]])("asks nothing with %s", async (_, canUndo, open) => {
  useClipStore.setState({ status: "ready" });
  useHistoryStore.setState({ canUndo });
  useShortsStore.setState({ open });
  await home();
  const click = vi.spyOn(get<HTMLInputElement>("choose-input") as HTMLInputElement, "click").mockImplementation(() => undefined);
  await act(async () => { get("choose")?.click(); await Promise.resolve(); });
  expect(click).toHaveBeenCalledOnce();
  expect(get("phone-ask")).toBeNull();
});

it("a new person sees the sample; kept work keeps its place free instead", async () => {
  way.kept = true;
  await home();
  expect(get("home-sample")).toBeNull();
  // The work that was being read stands: its card.
  await act(async () => { useShortsStore.setState({ rows: [row()] }); useSourceStore.setState({ status: "shorts_ready" }); await Promise.resolve(); });
  expect(get("home-card")?.textContent).toContain("The first one");
  expect(get("home-card")?.textContent).toContain(words.shorts(1));
  // "Start over" on the list: nothing is kept any more.
  way.kept = false;
  await act(async () => { useSourceStore.setState({ status: "idle" }); useShortsStore.setState({ rows: [] }); await new Promise((r) => setTimeout(r, 10)); });
  expect(get("home-sample")).not.toBeNull();
  await act(async () => { get("try-sample")?.click(); await Promise.resolve(); });
  expect(way.takeSample).toHaveBeenCalledOnce();
});

it("a list, then a short clip, then Home: the clip's card, and once it is let go of the list is asked for", async () => {
  useClipStore.setState({ status: "ready" });
  await home();
  expect(way.homeShown).not.toHaveBeenCalled();
  expect(get("home-card")?.textContent).toContain(words.ready);
  await act(async () => { useClipStore.setState({ status: "idle" }); await Promise.resolve(); });
  expect(way.homeShown).toHaveBeenCalledOnce();
});

it("the card shows what is there and promises nothing that is gone", () => {
  const facts: HomeFacts = { clip: "idle", clipMs: undefined, source: "idle", resumable: false, rows: [] };
  expect(homeCard(facts)).toBeNull();
  expect(homeCard({ ...facts, source: "rejected" })).toBeNull();
  expect(homeCard({ ...facts, clip: "ready", clipMs: 27_400 })).toMatchObject({ line: `27 seconds · ${words.ready}`, working: false, to: "clip" });
  expect(homeCard({ ...facts, clip: "processing", source: "shorts_ready", rows: [row()] })).toMatchObject({ working: true, to: "clip" });
  expect(homeCard({ ...facts, clip: "failed" })).toMatchObject({ line: words.stopped });
  expect(homeCard({ ...facts, resumable: true })).toMatchObject({ line: words.longWaiting, to: "long" });
  expect(homeCard({ ...facts, source: "paused" })).toMatchObject({ line: words.longPaused });
  // A removed short, or one that failed, is not the one shown.
  expect(homeCard({ ...facts, source: "shorts_ready", rows: [row({ deleted: true }), row({ state: "failed" }), row({ posterPath: "p.jpg" })] })).toMatchObject({ line: words.shorts(1), posterPath: "p.jpg" });
  expect(homeCard({ ...facts, source: "shorts_ready" })).toMatchObject({ title: words.longTitle });
});

it("one video is never called shorts (P518)", () => {
  const facts: HomeFacts = { clip: "idle", clipMs: undefined, source: "transcribing", resumable: false, rows: [], one: true };
  const { making } = phoneWords.oneVideo;
  expect(homeCard(facts)).toEqual({ title: words.opened, line: making, working: true, to: "long" });
  expect(homeCard({ ...facts, source: "shorts_ready", rows: [row({ posterPath: "p.jpg" })] })).toEqual({ title: words.opened, line: words.ready, working: false, to: "long", posterPath: "p.jpg" });
  expect(homeCard({ ...facts, source: "shorts_ready", rows: [row({ state: "failed" })] })).toMatchObject({ line: words.stopped, to: "long" });
  expect(homeCard({ ...facts, clip: "processing" })).toMatchObject({ line: making, to: "clip" });
});

it("a refused video says why in a sheet, once each line; no captions offers the same video again", async () => {
  expect(refusalWords("REJECT_RESOLUTION")).toBe(messages.rejections.REJECT_RESOLUTION);
  expect(refusalWords("NO_SUCH")).toBe(messages.errors.E_INTERNAL);
  useIntakeStore.setState({ step: "refused", code: "REJECT_DURATION" });
  await draw(createElement(IntakeSheets));
  const said = get("intake-sheet")?.textContent ?? "";
  expect(said.split("45 minutes")).toHaveLength(2);
  await act(async () => { get("intake-close")?.click(); await Promise.resolve(); });
  expect(way.letGo).toHaveBeenCalledOnce();
  await act(async () => { useIntakeStore.setState({ step: "no_captions", code: null }); await Promise.resolve(); });
  expect(get("intake-sheet")?.textContent).toContain(words.noCaptions.body);
  await act(async () => { get("intake-again")?.click(); await Promise.resolve(); });
  expect(way.goOn).toHaveBeenCalledOnce();
});

it("a screen that is away cannot be reached, and is taken down after it left unless it is kept", async () => {
  const both = (first: boolean) => draw([
    createElement(ScreenLayer, { key: "a", shown: first, side: "left", children: createElement("i", { id: "a" }) }),
    createElement(ScreenLayer, { key: "b", shown: !first, side: "right", keep: true, children: createElement("i", { id: "b" }) }),
  ]);
  const layer = (id: string) => document.getElementById(id)?.parentElement;
  await both(true);
  expect(layer("a")?.hasAttribute("data-shown")).toBe(true);
  expect(layer("b")?.hasAttribute("inert")).toBe(true);
  await both(false);
  expect(layer("a")?.hasAttribute("inert")).toBe(true);
  await act(() => new Promise((r) => setTimeout(r, 520)));
  expect(document.getElementById("a")).toBeNull();
  expect(layer("b")?.hasAttribute("data-shown")).toBe(true);
  await both(true);
  expect(document.getElementById("a")).not.toBeNull();
  expect(document.getElementById("b")).not.toBeNull();
});
