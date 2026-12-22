// @vitest-environment jsdom
// The AI's suggestions below the rows of B-roll (v6.8implementation D-880, §12;
// P407), over stand-ins for the scene's answers and the search, with the real
// picker and Stock tab: when one is shown, how many, the click that is the
// person's search (nothing goes to Pixabay before it), undo, an export, and the
// flag.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Broll, BrollAt, BrollIdea, EditState } from "../../gen/domain";
import type { StockFound } from "../../usecases/stock";

const flags = vi.hoisted(() => ({ layers: true, stock_broll: true }));
vi.mock("../../config/features", () => ({ FEATURES: flags }));
interface Fakes {
  report: unknown;
  reports: number;
  rooms: BrollAt[];
  refuse: (at: BrollAt) => boolean;
  noAnswer: boolean;
}
const m = vi.hoisted((): Fakes => ({ report: null, reports: 0, rooms: [], refuse: () => false, noAnswer: false }));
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
vi.mock("../../usecases/own-assets", () => ({ assetsKept: () => Promise.resolve(true) }));
const went = vi.hoisted(() => ({ pause: vi.fn(() => Promise.resolve()), scrub: vi.fn(() => Promise.resolve()) }));
vi.mock("../../usecases/control-preview", () => went);
vi.mock("../../usecases/edit-broll", () => ({
  SHOW_MS: 40,
  addBroll: vi.fn(),
  changeBroll: vi.fn(),
  changeHere: vi.fn(),
  removeBroll: vi.fn(),
  setBrollFit: vi.fn(),
  switchBroll: vi.fn(),
  defaultFit: () => "cover",
  textOf: ({ start }: { start: number }) => ({ 2: "a cup of coffee", 6: "the gym", 9: "the city at night" })[start] ?? "",
  brollReport: () => {
    m.reports += 1;
    return Promise.resolve(m.report);
  },
  roomFor: (at: BrollAt) => {
    m.rooms.push(at);
    if (m.noAnswer) {
      return Promise.resolve(null);
    }
    return Promise.resolve(m.refuse(at) ? { refused: "over_visual" } : { span: { start: at.start * 1_000, end: at.start * 1_000 + 2_000 } });
  },
}));
const stock = vi.hoisted(() => ({
  findStock: vi.fn<(words: string, signal: AbortSignal) => Promise<StockFound>>(),
  stockPicture: vi.fn(() => Promise.resolve(undefined)),
  takeStock: vi.fn(),
}));
vi.mock("../../usecases/stock", async (real) => ({ ...(await real<object>()), ...stock }));

/** The tab as a build with, or without, `stock_broll` has it: a flag is read when a file is loaded. */
async function build(stock_broll: boolean) {
  flags.stock_broll = stock_broll;
  vi.resetModules();
  const { BrollRows } = await import("./BrollRows");
  const stores = {
    broll: (await import("../../state/broll-store")).useBrollStore,
    clip: (await import("../../state/clip-store")).useClipStore,
    preview: (await import("../../state/preview-store")).usePreviewStore,
  };
  return { BrollRows, stores, first: { broll: stores.broll.getState(), clip: stores.clip.getState(), preview: stores.preview.getState() } };
}
const without = await build(false);
const withStock = await build(true);

const at = (start: number): BrollAt => ({ kind: "words", start, end: start + 2 }) as unknown as BrollAt;
const idea = (start: number, search: string): BrollIdea => ({ at: at(start), search });
const row = (id: string, start: number, by: "ai" | "person", more: object = {}): Broll =>
  ({ id, at: at(start), asset: { id: `of-${id}`, picture: false }, fit: "cover", by, ...more }) as unknown as Broll;
const EDIT = { word_edits: {}, event_overrides: {} } as unknown as EditState;
const IDEAS = [idea(2, "coffee cup"), idea(6, "gym workout"), idea(9, "city night")];

let host: HTMLElement;
let root: Root;
const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const all = (id: string): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const settle = async (): Promise<void> => {
  // A lazy part loads in a few ticks the first time.
  for (let i = 0; i < 20; i += 1) {
    await act(() => new Promise<void>((done) => setTimeout(done, 0)));
  }
};
const click = async (element: HTMLElement | null | undefined): Promise<void> => {
  await act(() => Promise.resolve(element?.click()));
  await settle();
};
const asked = (): string[] => all("broll-idea").map((li) => li.textContent);

async function show(edit: Partial<EditState>, built = withStock): Promise<void> {
  const { stores, first } = built;
  stores.broll.setState(first.broll, true);
  stores.preview.setState({ ...first.preview, status: "paused" }, true);
  stores.clip.setState({ ...first.clip, status: "ready", edit: { ...EDIT, ...edit } }, true);
  await act(() => Promise.resolve(root.render(createElement(built.BrollRows))));
  await settle();
}
const setEdit = async (edit: Partial<EditState>): Promise<void> => {
  await act(() => Promise.resolve(withStock.stores.clip.setState({ edit: { ...EDIT, ...edit } })));
  await settle();
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  vi.clearAllMocks();
  m.report = { placed: [], refused: [], ai_most: 3 };
  m.reports = 0;
  m.rooms = [];
  m.refuse = () => false;
  m.noAnswer = false;
  stock.findStock.mockResolvedValue({ clips: [] });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the AI's suggestions", () => {
  it("below the rows, in the AI's order, each as its words; nothing goes to Pixabay", async () => {
    await show({ broll: [row("mine", 0, "person")], broll_ideas: IDEAS });
    expect(all("broll-row")).toHaveLength(1);
    expect(asked()).toEqual([
      "Show something over “a cup of coffee”?Find a clip on Pixabay",
      "Show something over “the gym”?Find a clip on Pixabay",
      "Show something over “the city at night”?Find a clip on Pixabay",
    ]);
    // The rows' list first, then the suggestions'.
    expect(find("broll-rows")?.compareDocumentPosition(find("broll-ideas") as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(stock.findStock).not.toHaveBeenCalled();
  });

  it("shown with no B-roll at all", async () => {
    await show({ broll_ideas: [IDEAS[0] as BrollIdea] });
    expect(find("broll-rows")).toBeNull();
    expect(asked()).toHaveLength(1);
  });

  it("not where its words have a B-roll, even one switched off, and the scene is not asked for those", async () => {
    await show({ broll: [row("mine", 2, "person"), row("ai", 6, "ai", { off: true })], broll_ideas: IDEAS });
    expect(asked()).toEqual(["Show something over “the city at night”?Find a clip on Pixabay"]);
    expect(m.rooms).toEqual([at(9)]);
  });

  it("not where the scene finds no room", async () => {
    m.refuse = ({ start }) => start === 6;
    await show({ broll_ideas: IDEAS });
    expect(asked()).toHaveLength(2);
    expect(asked().join(" ")).not.toContain("the gym");
  });

  it("at most the AI's number less the B-rolls it placed", async () => {
    m.report = { placed: [], refused: [], ai_most: 2 };
    await show({ broll: [row("ai", 0, "ai")], broll_ideas: IDEAS });
    expect(asked()).toEqual(["Show something over “a cup of coffee”?Find a clip on Pixabay"]);
  });

  it("no answer: not shown; during an export nothing is asked, and after it they are asked again", async () => {
    m.noAnswer = true;
    await show({ broll_ideas: IDEAS });
    expect(find("broll-ideas")).toBeNull();
    m.noAnswer = false;
    const before = m.reports;
    await act(() => Promise.resolve(withStock.stores.preview.setState({ status: "locked" })));
    await settle();
    expect(m.reports).toBe(before);
    expect(find("broll-ideas")).toBeNull();
    await act(() => Promise.resolve(withStock.stores.preview.setState({ status: "paused" })));
    await settle();
    expect(asked()).toHaveLength(3);
  });

  it("\"Find a clip on Pixabay\" opens the picker on Stock with the search made, once", async () => {
    await show({ broll_ideas: IDEAS });
    expect(stock.findStock).not.toHaveBeenCalled();
    await click(all("broll-idea-find")[1]);
    expect(went.pause).toHaveBeenCalled();
    expect(withStock.stores.broll.getState().picking).toMatchObject({ at: at(6), words: "the gym", span: { start: 6_000 }, search: "gym workout" });
    // The picker is a lazy part too: it loads in more ticks than `settle` waits when the run is busy (P411).
    await vi.waitFor(() => {
      expect(find("broll-picker")).not.toBeNull();
    });
    const selected = [...host.querySelectorAll<HTMLElement>('[role="tab"]')].find((tab) => tab.getAttribute("aria-selected") === "true");
    expect(selected?.textContent).toBe("Stock");
    // The tab is a part of its own, loaded as it opens.
    await vi.waitFor(() => {
      expect(find("stock-tab")).not.toBeNull();
    });
    await settle();
    expect(stock.findStock).toHaveBeenCalledTimes(1);
    expect(stock.findStock.mock.calls[0]?.[0]).toBe("gym workout");
    expect(find("stock-words")).toHaveProperty("value", "gym workout");
  });

  it("the clip chosen hides it; undo brings it back", async () => {
    await show({ broll_ideas: IDEAS });
    await setEdit({ broll: [row("chosen", 6, "person")], broll_ideas: IDEAS });
    expect(asked().join(" ")).not.toContain("the gym");
    await setEdit({ broll_ideas: IDEAS });
    expect(asked()).toHaveLength(3);
  });

  it("during an export its button waits, as the rows' do", async () => {
    await show({ broll_ideas: IDEAS });
    await act(() => Promise.resolve(withStock.stores.preview.setState({ status: "locked" })));
    await settle();
    await click(all("broll-idea-find")[0]);
    expect(withStock.stores.broll.getState().picking).toBeNull();
  });

  it("without `stock_broll` there are none, and the scene is not asked", async () => {
    await show({ broll_ideas: IDEAS }, without);
    expect(find("broll-ideas")).toBeNull();
    expect(host.textContent).toBe("");
    expect(m.reports).toBe(0);
    expect(m.rooms).toEqual([]);
  });
});
