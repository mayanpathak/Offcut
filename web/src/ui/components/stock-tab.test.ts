// @vitest-environment jsdom
// The picker's "Stock" tab (v6.8implementation §10, §12, D-864 to D-867; P403)
// over a stand-in for the searches and the downloads: nothing before the person
// asks, the results, each failure's words, Cancel, and the flag.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { broll } from "../../copy/broll";
import type { BrollSpot } from "../../state/broll-store";
import type { StockFound, StockTaken } from "../../usecases/stock";

const flags = vi.hoisted(() => ({ layers: true, stock_broll: true }));
vi.mock("../../config/features", () => ({ FEATURES: flags }));
vi.mock("../../usecases/asset-box", () => ({
  NAME_CHARS: 40,
  loadBox: () => Promise.resolve(true),
  addToBox: vi.fn(),
  cancelAdding: vi.fn(),
  deleteItem: vi.fn(),
  nameItem: vi.fn(),
  shortsUsing: vi.fn(),
  fileOf: () => Promise.resolve(undefined),
}));
vi.mock("../../usecases/edit-broll", () => ({ addBroll: vi.fn(), changeBroll: vi.fn(), defaultFit: () => "cover" }));
interface Fakes {
  findStock: ReturnType<typeof vi.fn<(words: string, signal: AbortSignal) => Promise<StockFound>>>;
  stockPicture: ReturnType<typeof vi.fn<(clip: unknown, signal: AbortSignal) => Promise<Blob | undefined>>>;
  takeStock: ReturnType<typeof vi.fn<(clip: { id: number }, words: string, signal: AbortSignal, onShare: (n: number) => void) => Promise<StockTaken>>>;
}
const stock = vi.hoisted((): Fakes => ({ findStock: vi.fn(), stockPicture: vi.fn(), takeStock: vi.fn() }));
/** Word 4 says something, word 5 does not (QT2). */
vi.mock("../../usecases/search-start", () => ({ startOf: (word: number) => (word === 4 ? "Black Friday sales" : "") }));
vi.mock("../../usecases/stock", async (real) => ({ ...(await real<object>()), ...stock }));

/** The picker as a build with, or without, `stock_broll` has it: a flag is read when a file is loaded. */
async function build(stock_broll: boolean) {
  flags.stock_broll = stock_broll;
  vi.resetModules();
  const { BrollPicker } = await import("./BrollPicker");
  if (stock_broll) {
    await import("./StockTab");
  }
  const { useBrollStore } = await import("../../state/broll-store");
  return { BrollPicker, store: useBrollStore, first: useBrollStore.getState() };
}
const without = await build(false);
const withStock = await build(true);
const { store } = withStock;
const SPOT = { at: { kind: "words", start: 3, end: 7 }, words: "the city, at night", span: { start: 1_000, end: 3_500 } } as unknown as BrollSpot;
const CLIPS = [1, 2, 3].map((id) => ({ id, duration_ms: id * 10_000, width: 1920, height: 1080, bytes: 9, thumb_url: "t", video_url: "v" }));
let host: HTMLElement;
let root: Root;
const revoked = vi.fn();

const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const all = (id: string): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const settle = (): Promise<void> => act(() => new Promise<void>((done) => setTimeout(done, 0)));
const click = async (element: HTMLElement | null | undefined): Promise<void> => {
  await act(() => Promise.resolve(element?.click()));
  await settle();
};
const tabs = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>('[role="tab"]')];
const open = async (built = withStock, more: Partial<BrollSpot> = {}): Promise<void> => {
  built.store.setState({ ...built.first, picking: { ...SPOT, ...more } }, true);
  await act(() => Promise.resolve(root.render(createElement(built.BrollPicker))));
  await settle();
};
const openStock = async (): Promise<void> => {
  await open();
  await click(tabs()[1]);
  expect(find("stock-tab")).not.toBeNull();
};
const enter = async (): Promise<void> => {
  // What a browser does for Enter in the field of a form.
  await act(() => Promise.resolve(find("stock-tab")?.querySelector("form")?.requestSubmit()));
  await settle();
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = revoked;
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  vi.clearAllMocks();
  stock.findStock.mockResolvedValue({ clips: CLIPS });
  stock.stockPicture.mockResolvedValue(new Blob(["p"]));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the Stock tab", () => {
  it("with `layers` alone there is no tab, and the box is there as it was", async () => {
    await open(without);
    expect(tabs()).toEqual([]);
    expect(find("asset-box")).not.toBeNull();
    expect(host.textContent).not.toContain("Pixabay");
  });

  it("asks nothing until Enter; then shows each result with its length, and where they are from", async () => {
    await openStock();
    expect((find("stock-words") as HTMLInputElement).value).toBe("the city at night");
    expect(host.textContent).toContain(broll.stock.where);
    expect([stock.findStock, stock.stockPicture].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    await enter();
    expect(stock.findStock.mock.calls.map(([words]) => words)).toEqual(["the city at night"]);
    expect(all("stock-result").map((e) => e.getAttribute("aria-label"))).toEqual(["Video 1, 0:10", "Video 2, 0:20", "Video 3, 0:30"]);
    expect(find("stock-from")?.textContent).toBe("From Pixabay");
    expect(stock.stockPicture).toHaveBeenCalledTimes(3);
  });

  it.each([
    [4, "Black Friday sales"],
    [5, "the city at night"],
  ])("opened on word %i starts with %s (QT2)", async (clicked, words) => {
    await open(withStock, { clicked } as unknown as Partial<BrollSpot>);
    await click(tabs()[1]);
    expect(find("stock-words")).toHaveProperty("value", words);
    expect(stock.findStock).not.toHaveBeenCalled();
  });

  it("the pictures stay while the person looks at their own clips, and are released with the picker", async () => {
    await openStock();
    await enter();
    await click(tabs()[0]);
    expect(find("asset-box")).not.toBeNull();
    expect(revoked).not.toHaveBeenCalled();
    await click(tabs()[1]);
    expect(all("stock-result")).toHaveLength(3);
    expect(stock.findStock).toHaveBeenCalledTimes(1);
    await act(() => Promise.resolve(root.render(null)));
    expect(revoked).toHaveBeenCalledTimes(3);
  });

  it("nothing found, and not available: each in its own words", async () => {
    stock.findStock.mockResolvedValueOnce({ clips: [] }).mockResolvedValueOnce({ unavailable: true });
    await openStock();
    await enter();
    expect(find("stock-line")?.textContent).toBe("Nothing found. Try simpler words.");
    await click(find("stock-search"));
    expect(find("stock-line")?.textContent).toBe("The search got no answer. Press Search again. Your own clips work.");
    expect(find("stock-from")).toBeNull();
  });

  it("a chosen clip shows how much has come; a second click waits; then the next step", async () => {
    let end: (taken: StockTaken) => void = () => undefined;
    stock.takeStock.mockImplementation((_clip, _words, _signal, onShare) => {
      onShare(45);
      return new Promise((resolve) => {
        end = resolve;
      });
    });
    await openStock();
    await enter();
    await click(all("stock-result")[1]);
    expect(find("stock-line")?.textContent).toBe("Getting the clip45%");
    await click(all("stock-result")[0]);
    expect(stock.takeStock.mock.calls.map(([clip, words]) => [clip.id, words])).toEqual([[2, "the city at night"]]);

    const item = { id: "a", picture: false, width: 1, height: 1, rotation: "r0", duration: 20_000, bytes: 9, label: "x", thumb: new Blob(), addedAt: 1, origin: "pixabay" } as never;
    await act(() => {
      store.setState({ items: [item] });
      end({ item });
      return Promise.resolve();
    });
    await settle();
    expect(find("broll-start")).not.toBeNull();
    // The results are there again, without another search.
    await click(find("broll-another"));
    expect(all("stock-result")).toHaveLength(3);
    expect(stock.findStock).toHaveBeenCalledTimes(1);
    // D-865: the item says where it is from in the box too.
    await click(tabs()[0]);
    expect(find("asset-item")?.textContent).toContain("From Pixabay");
  });

  it("Cancel and the picker's end stop the download; a clip that did not come can be chosen again", async () => {
    const signals: AbortSignal[] = [];
    stock.takeStock.mockImplementation((_clip, _words, signal) => {
      signals.push(signal);
      return new Promise(() => undefined);
    });
    await openStock();
    await enter();
    await click(all("stock-result")[0]);
    await click(find("stock-cancel"));
    expect([signals[0]?.aborted, find("stock-line")?.textContent]).toEqual([true, ""]);

    stock.takeStock.mockResolvedValueOnce({ failed: "cut_off" });
    await click(all("stock-result")[0]);
    expect(find("stock-problem")?.textContent).toBe(broll.stock.failed.cut_off);
    stock.takeStock.mockResolvedValueOnce({ refused: "no_room" });
    await click(all("stock-result")[0]);
    expect(find("stock-problem")?.textContent).toBe("Not enough space on this computer.");

    // The clip's own fault, whichever it is: another one helps (QT4).
    for (const refused of ["unreadable", "hdr", "too_long", "too_many_pixels"] as const) {
      stock.takeStock.mockResolvedValueOnce({ refused });
      await click(all("stock-result")[0]);
      expect(find("stock-problem")?.textContent).toBe("This clip can't be used here. Choose another one.");
    }

    await click(all("stock-result")[0]);
    expect(find("stock-problem")).toBeNull();
    await act(() => Promise.resolve(root.render(null)));
    expect(signals[1]?.aborted).toBe(true);
  });
});
