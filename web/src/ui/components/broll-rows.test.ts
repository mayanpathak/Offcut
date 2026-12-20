// @vitest-environment jsdom
// The rows of B-roll (v6.8implementation §1.4, §12, D-854, D-861; P399) over
// stand-ins for the box, the report and the changes: each state of a row, what
// its controls ask for, and the two single lines outside the editor.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { broll } from "../../copy/broll";
import type { Broll, EditState } from "../../gen/domain";
import type { BoxItem } from "../../state/broll-store";

vi.mock("../../config/features", async (original) => {
  const real = await original<typeof import("../../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, layers: true } };
});
interface Fakes {
  boxRead: boolean;
  kept: boolean;
  report: unknown;
  reports: number;
}
const m = vi.hoisted((): Fakes => ({ boxRead: true, kept: true, report: null, reports: 0 }));
vi.mock("../../usecases/asset-box", () => ({ loadBox: () => Promise.resolve(m.boxRead) }));
vi.mock("../../usecases/own-assets", () => ({ assetsKept: () => Promise.resolve(m.kept) }));
const went = vi.hoisted(() => ({ pause: vi.fn(() => Promise.resolve()), scrub: vi.fn(() => Promise.resolve()) }));
vi.mock("../../usecases/control-preview", () => went);
const change = vi.hoisted(() => ({
  changeHere: vi.fn(() => Promise.resolve()),
  removeBroll: vi.fn(() => Promise.resolve()),
  setBrollFit: vi.fn(() => Promise.resolve()),
  switchBroll: vi.fn(() => Promise.resolve()),
}));
vi.mock("../../usecases/edit-broll", () => ({
  ...change,
  SHOW_MS: 40,
  textOf: ({ start }: { start: number }) => (start === 2 ? "the city at night" : "a cup of coffee"),
  brollReport: () => {
    m.reports += 1;
    return Promise.resolve(m.report);
  },
}));
vi.mock("./BrollPicker", () => ({ BrollPicker: () => "the picker" }));

const { BrollRows } = await import("./BrollRows");
const { BatchBrollLine, ClipsStayLine } = await import("./BrollNotes");
const { useSpeakerHidden } = await import("../hooks/use-broll-report");
const { useBrollStore } = await import("../../state/broll-store");
const { useClipStore } = await import("../../state/clip-store");
const { usePreviewStore } = await import("../../state/preview-store");
const { useShortsStore } = await import("../../state/shorts-store");

const EDIT = { word_edits: {}, event_overrides: {} } as unknown as EditState;
const row = (id: string, start: number, more: Record<string, unknown> = {}): Broll =>
  ({ id, at: { kind: "words", start, end: start + 1 }, asset: { id: `of-${id}`, picture: false }, fit: "cover", by: "person", ...more }) as unknown as Broll;
const item = (id: string, label: string): BoxItem => ({ id: `of-${id}`, label, picture: false, thumb: new Blob() }) as unknown as BoxItem;
const placed = (id: string, start: number): object => ({ id, span: { start, end: start + 2_000 }, fit: "cover", by: "person" });
const first = { broll: useBrollStore.getState(), clip: useClipStore.getState(), preview: usePreviewStore.getState(), shorts: useShortsStore.getState() };
let host: HTMLElement;
let root: Root;

const all = (id: string): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const settle = (): Promise<void> => act(() => new Promise<void>((done) => setTimeout(done, 5)));
const click = async (element: HTMLElement | null | undefined): Promise<void> => {
  await act(() => Promise.resolve(element?.click()));
  await settle();
};
const edit = async (...rows: Broll[]): Promise<void> => {
  await act(() => Promise.resolve(useClipStore.setState({ edit: { ...EDIT, ...(rows.length > 0 && { broll: rows }) } })));
  await settle();
};
const render = async (what: Parameters<typeof createElement>[0]): Promise<void> => {
  await act(() => Promise.resolve(root.render(createElement(what))));
  await settle();
};
const whys = (): (string | null)[] => all("broll-why").map((line) => line.textContent);

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => undefined;
  vi.clearAllMocks();
  Object.assign(m, { boxRead: true, kept: true, report: { placed: [], refused: [], ai_most: 0 }, reports: 0 });
  useBrollStore.setState(first.broll, true);
  useShortsStore.setState(first.shorts, true);
  usePreviewStore.setState({ ...first.preview, status: "paused" }, true);
  const words = [0, 1, 2, 3].map((i) => ({ text: String(i), start_ms: i * 1_000, end_ms: i * 1_000 + 900 }));
  useClipStore.setState({ ...first.clip, status: "ready", transcript: { words }, edit: EDIT } as never, true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the rows", () => {
  it("nothing, and nothing asked, for a short without B-roll", async () => {
    await render(BrollRows);
    expect(host.innerHTML).toBe("");
    expect(m.reports).toBe(0);
  });

  it("in time order: the words, the clip's name, and no reason when it is shown", async () => {
    m.report = { placed: [placed("b", 1_000), placed("a", 2_000)], refused: [], ai_most: 0 };
    useBrollStore.setState({ items: [item("a", "New York"), item("b", "")] });
    await edit(row("a", 2), row("b", 1));
    await render(BrollRows);
    const text = all("broll-row").map((line) => line.textContent);
    expect(text[0]).toContain("“a cup of coffee” · Video");
    expect(text[1]).toContain("“the city at night” · New York");
    expect(all("broll-row").map((line) => line.dataset.shown)).toEqual(["true", "true"]);
    expect(whys()).toEqual([]);
  });

  it("says why one is not shown, and undo brings it back", async () => {
    m.report = { placed: [], refused: [{ id: "a", why: "not_played" }], ai_most: 0 };
    useBrollStore.setState({ items: [item("a", "New York")] });
    await edit(row("a", 2));
    await render(BrollRows);
    expect(whys()).toEqual([broll.noRoom.not_played]);
    m.report = { placed: [placed("a", 2_000)], refused: [], ai_most: 0 };
    await edit(row("a", 2));
    expect(whys()).toEqual([]);
    expect(all("broll-row")[0]?.dataset.shown).toBe("true");
  });

  it("a clip that is gone: said only once the box was read; switched off: no reason", async () => {
    m.report = { placed: [placed("a", 2_000)], refused: [{ id: "b", why: "too_short" }], ai_most: 0 };
    m.boxRead = false;
    await edit(row("a", 2), row("b", 1, { off: true }));
    await render(BrollRows);
    expect(whys()).toEqual([]);
    m.boxRead = true;
    useBrollStore.setState({ items: [item("b", "coffee")] });
    await act(() => Promise.resolve(root.render(null)));
    await render(BrollRows);
    expect(whys()).toEqual(["1 clip is missing. You are shown instead."]);
    expect(host.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("false");
  });

  it("its controls: go there, off, Change, the other fit, Remove with the focus kept in the list", async () => {
    m.report = { placed: [placed("a", 2_000)], refused: [], ai_most: 0 };
    useBrollStore.setState({ items: [item("a", "New York")] });
    await edit(row("a", 2));
    await render(BrollRows);
    await click(host.querySelector<HTMLElement>("li button"));
    expect(went.scrub).toHaveBeenCalledWith(2_040);
    await click(host.querySelector<HTMLElement>('[role="switch"]'));
    expect(change.switchBroll).toHaveBeenCalledWith("a", false);
    await click(all("broll-change")[0]);
    expect(change.changeHere).toHaveBeenCalledWith("a");
    expect(all("broll-fit")[0]?.textContent).toBe("Show the whole picture");
    await click(all("broll-fit")[0]);
    expect(change.setBrollFit).toHaveBeenCalledWith("a", "whole");
    await click(all("broll-remove")[0]);
    expect(change.removeBroll).toHaveBeenCalledWith("a");
    expect(document.activeElement).toBe(all("broll-rows")[0]);
  });

  it("during an export nothing can be changed", async () => {
    usePreviewStore.setState({ status: "locked" });
    useBrollStore.setState({ items: [item("a", "New York")] });
    await edit(row("a", 2));
    await render(BrollRows);
    for (const id of ["broll-change", "broll-fit", "broll-remove"]) {
      await click(all(id)[0]);
    }
    await click(host.querySelector<HTMLElement>('[role="switch"]'));
    expect(Object.values(change).every((call) => call.mock.calls.length === 0)).toBe(true);
  });

  it("the picker opens here for Change only", async () => {
    await edit(row("a", 2));
    await render(BrollRows);
    const spot = { at: row("a", 2).at, words: "x", span: undefined };
    await act(() => Promise.resolve(useBrollStore.getState().pick(spot)));
    expect(host.textContent).not.toContain("the picker");
    await act(() => Promise.resolve(useBrollStore.getState().pick({ ...spot, changes: row("a", 2) })));
    await settle();
    expect(host.textContent).toContain("the picker");
  });
});

describe("what else depends on a B-roll", () => {
  it("the speaker is hidden exactly while one is on screen", async () => {
    m.report = { placed: [placed("a", 2_000)], refused: [], ai_most: 0 };
    const Probe = (): string => String(useSpeakerHidden());
    await edit(row("a", 2));
    await render(Probe);
    for (const [at, hidden] of [[1_999, "false"], [2_000, "true"], [3_999, "true"], [4_000, "false"]] as const) {
      await act(() => Promise.resolve(usePreviewStore.setState({ position: at } as never)));
      expect(host.textContent).toBe(hidden);
    }
  });

  it("under a batch: how many shorts show the speaker instead, gone with the batch", async () => {
    await render(BatchBrollLine);
    expect(host.textContent).toBe("");
    await act(() => Promise.resolve(useShortsStore.setState({ exporting: { phase: "running" } } as never)));
    await act(() => Promise.resolve(useBrollStore.getState().fellBack(1)));
    expect(host.textContent).toBe(broll.missingIn(1));
    await act(() => Promise.resolve(useBrollStore.getState().fellBack(1)));
    expect(host.textContent).toContain("In 2 shorts");
    await act(() => Promise.resolve(useShortsStore.setState({ exporting: null })));
    expect(host.textContent).toBe("");
    expect(useBrollStore.getState().fell).toBe(0);
  });

  it("by Sign out: only when there are clips", async () => {
    await render(ClipsStayLine);
    expect(host.textContent).toBe("Your clips stay on this computer.");
    m.kept = false;
    await act(() => Promise.resolve(root.render(null)));
    await render(ClipsStayLine);
    expect(host.textContent).toBe("");
  });
});
