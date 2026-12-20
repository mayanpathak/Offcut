// @vitest-environment jsdom
// The picker (v6.8implementation §1.4, §12; P398) over stand-ins for the box
// and the changes: the two steps, the start and the fit as they are handed on,
// a clip that cannot be played, "Change", and how it closes.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { broll } from "../../copy/broll";
import type { BoxItem, BrollSpot } from "../../state/broll-store";

const box = vi.hoisted(() => ({ added: [] as unknown[], file: undefined as Blob | undefined }));
vi.mock("../../usecases/asset-box", () => ({
  NAME_CHARS: 40,
  loadBox: () => Promise.resolve(),
  addToBox: () => Promise.resolve(box.added),
  cancelAdding: vi.fn(),
  deleteItem: vi.fn(),
  nameItem: vi.fn(),
  shortsUsing: vi.fn(),
  fileOf: () => Promise.resolve(box.file),
}));
const change = vi.hoisted(() => ({ addBroll: vi.fn(() => Promise.resolve()), changeBroll: vi.fn(() => Promise.resolve()) }));
vi.mock("../../usecases/edit-broll", () => ({ ...change, defaultFit: (item: BoxItem) => (item.picture ? "whole" : "cover") }));

const { BrollPicker } = await import("./BrollPicker");
const { useBrollStore } = await import("../../state/broll-store");

const item = (id: string, more: Record<string, unknown> = {}): BoxItem =>
  ({ id, picture: false, width: 1280, height: 720, rotation: "r0", duration: 12_000, bytes: 9, label: id, thumb: new Blob(), addedAt: 1, ...more }) as unknown as BoxItem;
const SPOT = { at: { kind: "words", start: 3, end: 7 }, words: "the city at night", span: { start: 1_000, end: 3_500 } } as unknown as BrollSpot;
const first = useBrollStore.getState();
let host: HTMLElement;
let root: Root;

const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const settle = (): Promise<void> => act(() => new Promise<void>((done) => setTimeout(done, 0)));
const click = async (element: HTMLElement | null | undefined): Promise<void> => {
  await act(() => Promise.resolve(element?.click()));
  await settle();
};
const radio = (label: string): HTMLElement | undefined => [...host.querySelectorAll<HTMLElement>('[role="radio"]')].find((e) => e.textContent === label);
const open = async (spot: BrollSpot, ...items: BoxItem[]): Promise<void> => {
  useBrollStore.setState({ items, picking: spot });
  await act(() => Promise.resolve(root.render(createElement(BrollPicker))));
  await settle();
};
const slide = async (to: number): Promise<void> => {
  const slider = find("broll-start") as HTMLInputElement;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(slider, String(to));
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    return Promise.resolve();
  });
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => undefined;
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  vi.clearAllMocks();
  box.added = [];
  box.file = new Blob(["film"]);
  useBrollStore.setState({ ...first }, true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the picker", () => {
  it("is nothing until there are words for it", async () => {
    await act(() => Promise.resolve(root.render(createElement(BrollPicker))));
    expect(host.innerHTML).toBe("");
  });

  it("a clip, its start, its fit, Add", async () => {
    await open(SPOT, item("city"), item("coffee"));
    expect(host.querySelector("h2")?.textContent).toBe("Show over “the city at night”");
    expect(document.activeElement).toBe(find("broll-picker"));
    await click(host.querySelector<HTMLElement>('[data-testid="asset-choose"][aria-label="coffee"]'));
    const slider = find("broll-start") as HTMLInputElement;
    // 12 s of clip over 2.5 s of words: it can start at 9.5 s at the latest.
    expect([slider.max, slider.getAttribute("aria-valuetext")]).toEqual(["9500", "starts at 0 seconds"]);
    expect(document.activeElement).toBe(find("broll-add"));
    expect(find("broll-part")?.querySelector("video")?.getAttribute("src")).toBe("blob:x");
    await slide(4_000);
    expect(slider.getAttribute("aria-valuetext")).toBe("starts at 4 seconds");
    await click(radio(broll.picker.whole));
    await click(find("broll-add"));
    expect(change.addBroll.mock.calls).toEqual([[SPOT, expect.objectContaining({ id: "coffee" }), 4_000, "whole"]]);
    expect(find("broll-picker")).toBeNull();
  });

  it("no slider for a picture, nor for a clip as short as its words", async () => {
    await open(SPOT, item("logo", { picture: true, duration: 0 }), item("short", { duration: 2_000 }));
    await click(host.querySelector<HTMLElement>('[aria-label="logo"]'));
    expect([find("broll-start"), find("broll-part")?.dataset.shows]).toEqual([null, "picture"]);
    expect(radio(broll.picker.whole)?.getAttribute("aria-checked")).toBe("true");
    await click(find("broll-another"));
    await click(host.querySelector<HTMLElement>('[aria-label="short"]'));
    expect(find("broll-start")).toBeNull();
    await click(find("broll-add"));
    expect(change.addBroll.mock.calls[0]?.slice(1)).toEqual([expect.objectContaining({ id: "short" }), 0, "cover"]);
  });

  it("a clip the player cannot show is taken all the same, with its picture there", async () => {
    await open(SPOT, item("odd"));
    await click(host.querySelector<HTMLElement>('[aria-label="odd"]'));
    await act(() => Promise.resolve(find("broll-part")?.querySelector("video")?.dispatchEvent(new Event("error"))));
    expect(find("broll-part")?.dataset.shows).toBe("picture");
    await slide(1_000);
    await click(find("broll-add"));
    expect(change.addBroll.mock.calls[0]?.slice(2)).toEqual([1_000, "cover"]);
  });

  it("a file added here is chosen at once; several are not", async () => {
    await open(SPOT);
    const give = async (...names: string[]): Promise<void> => {
      box.added = names.map((name) => item(name));
      useBrollStore.setState({ items: names.map((name) => item(name)) });
      const event = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: { files: names.map((name) => new File(["x"], name)) } });
      await act(() => Promise.resolve(find("asset-box")?.dispatchEvent(event)));
      await settle();
    };
    await give("a", "b");
    expect(find("broll-add")).toBeNull();
    await give("c");
    expect(find("broll-add")).not.toBeNull();
  });

  it("one chosen from the computer too, though the browser empties the field's list when the field is emptied", async () => {
    await open(SPOT);
    box.added = [item("c")];
    useBrollStore.setState({ items: [item("c")] });
    const field = find("asset-files") as HTMLInputElement;
    const list = [new File(["x"], "c")];
    Object.defineProperty(field, "files", { get: () => list });
    Object.defineProperty(field, "value", { set: () => list.splice(0) });
    await act(() => Promise.resolve(field.dispatchEvent(new Event("change", { bubbles: true }))));
    await settle();
    expect(list).toEqual([]);
    expect(find("broll-add")).not.toBeNull();
  });

  it("Change begins on the clip of the row, as it is, and keeps the row", async () => {
    const changes = { id: "1", at: SPOT.at, asset: { id: "city", start: 3_000 }, fit: "whole", by: "person" } as unknown as BrollSpot["changes"];
    await open({ ...SPOT, changes } as BrollSpot, item("city"), item("coffee"));
    expect([(find("broll-start") as HTMLInputElement).value, radio(broll.picker.whole)?.getAttribute("aria-checked"), find("broll-add")?.textContent]).toEqual(["3000", "true", broll.picker.done]);
    await click(find("broll-another"));
    await click(host.querySelector<HTMLElement>('[aria-label="coffee"]'));
    await click(find("broll-add"));
    expect(change.changeBroll.mock.calls).toEqual([["1", expect.objectContaining({ id: "coffee" }), 0, "cover"]]);
  });

  it("Escape, the cross and a click beside it close it, and nothing is added", async () => {
    for (const way of [
      () => find("broll-picker")?.dispatchEvent(new Event("cancel", { cancelable: true })),
      () => host.querySelector<HTMLElement>(`[aria-label="${broll.picker.close}"]`)?.click(),
      () => find("broll-picker")?.click(),
    ]) {
      await open(SPOT, item("city"));
      await act(() => Promise.resolve(void way()));
      expect(find("broll-picker")).toBeNull();
    }
    expect(change.addBroll).not.toHaveBeenCalled();
  });
});
