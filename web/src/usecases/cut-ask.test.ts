// @vitest-environment jsdom
// V6.10 (P557, D-1108): the mark of a request for more shorts, over its whole life, with the real batch
// (`ask-more.ts`) over fake storage and workers. Each `page()` is a page loaded again: new modules, the
// same `sessionStorage` and `localStorage`.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ShortSpec, Transcript } from "../gen/domain";
import type { ShortRow, SourceId, SourceRecord } from "../persistence/schema";
import { ASKING_KEY } from "./cut-ask";

const SOURCE = "source-1" as SourceId;
const RECORD = { sourceId: SOURCE, sourceBytes: 1000, sourceHashPrefix: "ab", sourceInfo: { duration: 600_000 } } as SourceRecord;
const MASTER = { sentences: [{}], words: [] } as unknown as Transcript;

type World = { disk: unknown[]; outcome: unknown; asking: (() => Promise<void> | void) | undefined; seen: string[]; putFails: boolean };
/** `asking` runs while the AI answers; `seen` says whether the mark stood when the request left and when the copy began. */
const w = vi.hoisted((): World => ({ disk: [], outcome: undefined, asking: undefined, seen: [], putFails: false }));
const marked = (): boolean => sessionStorage.getItem("offcut.asking") !== null;

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, shorts_control: true, director: true, long_video: true } };
});
vi.mock("../persistence/shorts-repo", () => ({
  listBySource: () => Promise.resolve(w.disk),
  putAfterHighest: (_id: unknown, rows: unknown[]) => {
    if (w.putFails) {
      return Promise.reject(new Error("quota"));
    }
    w.disk.push(...rows);
    return Promise.resolve(rows);
  },
  removeRow: () => Promise.resolve(),
}));
vi.mock("../persistence/sources-repo", () => ({ get: () => Promise.resolve(RECORD), getMaster: () => Promise.resolve(MASTER) }));
vi.mock("../persistence/opfs", () => ({ remove: () => Promise.resolve(), paths: { clipDir: () => "c", sourceThumb: () => "t" } }));
vi.mock("../persistence/clips-repo", () => ({ hashPrefix: () => Promise.resolve("ab") }));
vi.mock("../persistence/link-opfs", () => ({ readMeta: () => Promise.resolve(undefined), videoFile: () => Promise.resolve(undefined) }));
vi.mock("../workers/pool", () => ({ pool: { cancel: () => Promise.resolve(), media: {}, render: {} } }));
vi.mock("./prepare-shorts", () => ({ pauseShorts: () => Promise.resolve(), shortsRunning: () => false }));
vi.mock("./run-source-pipeline", () => ({ fileInHand: () => ({ size: 1000 }), resumeShorts: () => Promise.resolve() }));
vi.mock("./copy-short-parts", () => ({
  copySourceShorts: () => {
    w.seen.push(`copy ${marked() ? "marked" : "clear"}`);
    return Promise.resolve({ kind: "copied", copied: 1, failed: 0 });
  },
}));
vi.mock("./source-bed", () => ({ sourceBedRead: () => Promise.resolve() }));
vi.mock("./import-clip", () => ({ newClipId: () => "new-1" }));
vi.mock("./ask-shorts", () => ({
  askShorts: async () => {
    w.seen.push(`ask ${marked() ? "marked" : "clear"}`);
    await w.asking?.();
    return w.outcome;
  },
}));

/** The page loaded (again), on a ready list of `rows`, with what the device holds of the wish. */
async function page(rows: ShortRow[] = []) {
  vi.resetModules();
  const more = await import("./ask-more");
  const cut = await import("./cut-ask");
  const wish = await import("../state/wish-store");
  const { useSourceStore } = await import("../state/source-store");
  const { useShortsStore } = await import("../state/shorts-store");
  const { useMoreStore } = await import("../state/more-store");
  wish.restoreWish(SOURCE);
  useSourceStore.setState({ status: "shorts_ready", sourceId: SOURCE, transcript: MASTER });
  useShortsStore.getState().setRows(SOURCE, rows);
  return { ...more, ...cut, wish, phase: () => useMoreStore.getState().phase.kind };
}
const row = (state: ShortRow["state"]): ShortRow => ({ sourceId: SOURCE, shortId: 0, spec: { assembly: { parts: [] } }, clipId: "c", state, kept: false, deleted: false }) as unknown as ShortRow;
const note = { asked: 1, got: 1, leftOutLength: 0, leftOutHave: 0, topic: null, why: "answered" };
const spec = { id: 1, assembly: { parts: [] } } as unknown as ShortSpec;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
  Object.assign(w, { disk: [], outcome: { answered: true, shorts: [spec], note }, asking: undefined, seen: [], putFails: false });
});

describe("the mark's life (D-1108)", () => {
  it("stands before the request leaves, with its source, and is gone once the rows are written, before the copy", async () => {
    const { askMore, wish, phase } = await page();
    w.asking = () => {
      expect(JSON.parse(sessionStorage.getItem(ASKING_KEY) ?? "null")).toEqual({ sourceId: SOURCE, at: expect.any(Number) as number });
    };
    await askMore(wish.newDraft());
    expect(w.seen).toEqual(["ask marked", "copy clear"]);
    expect(phase()).toBe("done");
    expect(marked()).toBe(false);
  });

  it.each([
    ["an answer with no short", () => (w.outcome = { answered: true, shorts: [], note })],
    ["the AI not reached", () => (w.outcome = { answered: false, shorts: [], note: { ...note, why: "unreachable" } })],
    ["a request that throws", () => (w.asking = () => Promise.reject(new Error("worker")))],
    ["rows that cannot be stored", () => (w.putFails = true)],
  ])("goes at an end without rows: %s", async (_, set) => {
    set();
    const { askMore, wish } = await page();
    await askMore(wish.newDraft());
    expect(w.seen).toEqual(["ask marked"]);
    expect(marked()).toBe(false);
  });

  it("goes at a cancel", async () => {
    const { askMore, cancelMore, wish } = await page();
    w.asking = () => cancelMore();
    await askMore(wish.newDraft());
    expect(w.seen).toEqual(["ask marked"]);
    expect(marked()).toBe(false);
  });

  it("the rules' batch asks nothing and sets none; one held back sets none", async () => {
    const { laterBatch, askMore, wish } = await page();
    await laterBatch("copying", () => {
      w.seen.push(marked() ? "marked" : "clear");
      return Promise.resolve({ shorts: [], request: false });
    });
    expect(w.seen).toEqual(["clear"]);
    const { useShortsStore } = await import("../state/shorts-store");
    useShortsStore.getState().setOpen(0);
    await askMore(wish.newDraft());
    expect(marked()).toBe(false);
  });
});

describe("after a reload (D-1108)", () => {
  /** The page is loaded again while the AI answers: the first page's promise never ends. */
  async function reloadWhileAsking(rows: ShortRow[] = [], before?: (wish: Awaited<ReturnType<typeof page>>["wish"]) => void) {
    const first = await page();
    before?.(first.wish);
    let id: string | undefined;
    const left = new Promise<void>((asked) => {
      w.asking = () => {
        id = first.wish.askIdFor(SOURCE, "hash of the body");
        asked();
        return new Promise<void>(() => undefined);
      };
    });
    void first.askMore(first.wish.newDraft());
    await left;
    return { id, again: await page(rows) };
  }

  it("the mark is found once: a return from Settings on the same page reads nothing", async () => {
    const { again } = await reloadWhileAsking([row("ready")]);
    expect(again.cutAsk(SOURCE)).toBe(true);
    expect(again.cutAsk(SOURCE)).toBe(false);
  });

  it("the same body asked again keeps the first request's id, also when nobody had touched the form", async () => {
    const { id, again } = await reloadWhileAsking([row("ready")]);
    expect(id).toMatch(/^[0-9a-f]{64}$/u);
    expect(again.wish.askIdFor(SOURCE, "hash of the body")).toBe(id);
    expect(again.wish.askIdFor(SOURCE, "another body")).not.toBe(id);
  });

  it("the wish as it was is on the device", async () => {
    const { again } = await reloadWhileAsking([], (wish) => wish.editWish(SOURCE, { topic: "pricing", count: 2 }));
    expect(again.wish.savedWish(SOURCE)?.draft).toMatchObject({ topic: "pricing", count: 2, touched: true });
  });

  it("rows still queued ask for the video themselves: nothing is said, and the mark goes", async () => {
    const { again } = await reloadWhileAsking([row("ready"), row("queued")]);
    expect(again.cutAsk(SOURCE)).toBe(false);
    expect(marked()).toBe(false);
  });

  it("another video's mark says nothing", async () => {
    const { again } = await reloadWhileAsking();
    expect(again.cutAsk("source-2")).toBe(false);
  });

  it("a batch running on this page is no reload: a return from Settings reads nothing", async () => {
    const { askMore, cutAsk, wish } = await page();
    w.asking = () => {
      expect(marked()).toBe(true);
      expect(cutAsk(SOURCE)).toBe(false);
    };
    await askMore(wish.newDraft());
    expect(w.seen).toContain("ask marked");
  });
});

describe("a storage that is no use (§6.6)", () => {
  it.each(["not json", "{}", "null", '{"sourceId":7,"at":1}', '{"sourceId":"source-1"}'])("what is not a mark is none: %s", async (text) => {
    sessionStorage.setItem(ASKING_KEY, text);
    expect((await page()).cutAsk(SOURCE)).toBe(false);
  });

  it("a storage that throws is no mark, and the batch goes on", async () => {
    const refuse = (): never => {
      throw new DOMException("denied", "SecurityError");
    };
    const { askMore, cutAsk, unmarkAsking, wish, phase } = await page();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(refuse);
    expect(cutAsk(SOURCE)).toBe(false);
    expect(() => unmarkAsking()).not.toThrow();
    w.asking = undefined;
    w.seen.length = 0;
    vi.spyOn(Storage.prototype, "getItem").mockReturnValue(null);
    await askMore(wish.newDraft());
    expect(phase()).toBe("done");
  });
});
