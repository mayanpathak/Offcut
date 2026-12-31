// @vitest-environment jsdom
// App (P496): Android's file chooser, left without a file, sends the field's own "cancel", which goes up to the picker's
// dialog. The picker is today's; what keeps it open on a phone is `stay-open.ts`.

import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BrollSpot } from "../../state/broll-store";

vi.mock("../../usecases/asset-box", () => ({
  NAME_CHARS: 40,
  loadBox: () => Promise.resolve(),
  addToBox: vi.fn(),
  cancelAdding: vi.fn(),
  deleteItem: vi.fn(),
  nameItem: vi.fn(),
  shortsUsing: vi.fn(),
  fileOf: () => Promise.resolve(undefined),
}));
vi.mock("../../usecases/edit-broll", () => ({ addBroll: vi.fn(), changeBroll: vi.fn(), defaultFit: () => "cover" }));

const { BrollPicker } = await import("../components/BrollPicker");
const { useBrollStore } = await import("../../state/broll-store");
const { useStayOpen } = await import("./stay-open");

const SPOT = { at: { kind: "words", start: 3, end: 7 }, words: "the city at night", span: { start: 1_000, end: 3_500 } } as unknown as BrollSpot;
const first = useBrollStore.getState();
let host: HTMLElement;
let root: Root;

function Phone() {
  useStayOpen();
  return null;
}
const open = async (phone: boolean): Promise<void> => {
  useBrollStore.setState({ picking: SPOT });
  await act(() => Promise.resolve(root.render(createElement(Fragment, null, phone ? createElement(Phone) : null, createElement(BrollPicker)))));
};
const cancel = (testId: string): Promise<void> =>
  act(() => Promise.resolve(void host.querySelector(`[data-testid="${testId}"]`)?.dispatchEvent(new Event("cancel", { bubbles: testId === "asset-files", cancelable: true }))));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  useBrollStore.setState({ ...first }, true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the picker, when the phone's file chooser is left without a file", () => {
  it("stays open on a phone", async () => {
    await open(true);
    await cancel("asset-files");
    expect(useBrollStore.getState().picking).toBe(SPOT);
  });
  it("still closes on Android's back, which is the dialog's own cancel", async () => {
    await open(true);
    await cancel("broll-picker");
    expect(useBrollStore.getState().picking).toBeNull();
  });
  it("behaves as today without a phone's screens: nothing of ours listens", async () => {
    await open(false);
    await cancel("asset-files");
    expect(useBrollStore.getState().picking).toBeNull();
  });
});
