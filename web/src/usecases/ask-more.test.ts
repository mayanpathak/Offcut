// V6.9 P444 (plan §6.4 "Later batches", D-927, D-928, D-938, D-939; §14.1's row, the lines that need no second
// file): a later batch on a ready list, through the real `ask-more.ts` and the real stores, with a fake database
// of rows, fake workers and a fake queue. **The fake workers answer "Busy" when the queue is not paused,** so
// every test also proves that no worker is asked while the queue could be using it. P445: the file again (a
// reload with queued rows asks for it; a different file is refused; a link's stored file is taken by itself).
// Every sentence is made up.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ShortSpec, Transcript } from "../gen/domain";
import type { ShortRow, SourceId, SourceRecord } from "../persistence/schema";
import type { AskNote } from "../state/more-store";
import type { ListedShort } from "../state/shorts-store";
import type { WishDraft } from "../state/wish-store";
import type { LaterAsk } from "./ask-shorts";

type Check = { shorts: ShortSpec[]; dropped: never[]; left_out: string[] } | { refused: "Format" };
type World = {
  disk: ShortRow[];
  calls: string[];
  /** The queue: paused by the batch, or free to use the workers. */
  paused: boolean;
  /** The short in hand: `pauseShorts` resolves when this does. */
  inHand: Promise<void> | undefined;
  file: { size: number; hash?: string } | undefined;
  /** P445: the link's folder: what its `meta.json` says, and its stored video. */
  linkMeta: { hashPrefix: string } | undefined;
  linkVideo: { size: number } | undefined;
  copy: { kind: string; copied?: number; failed?: number; neededBytes?: number; detail?: string };
  /** The copy waits here, when set: a cancel can meet it in flight. The AI's answer waits at `aiGate`. */
  copyGate: Promise<void> | undefined;
  aiGate: Promise<void> | undefined;
  check: (asked: { want: number; have: unknown[]; first_id: number }) => Check;
  asked: { want: number; have: unknown[]; first_id: number }[];
  outcome: { answered: boolean; shorts: ShortSpec[]; note: AskNote } | undefined;
  later: LaterAsk | undefined;
  removed: string[];
  clips: number;
  /** P454: the rows' write waits here, when set: a cancel can meet it in flight. */
  putGate: Promise<void> | undefined;
};
const w = vi.hoisted(
  (): World => ({
    disk: [],
    calls: [],
    paused: false,
    inHand: undefined,
    file: undefined,
    linkMeta: undefined,
    linkVideo: undefined,
    copy: { kind: "copied", copied: 0, failed: 0 },
    copyGate: undefined,
    aiGate: undefined,
    check: () => ({ shorts: [], dropped: [], left_out: [] }),
    asked: [],
    outcome: undefined,
    later: undefined,
    removed: [],
    clips: 0,
    putGate: undefined,
  }),
);

/** A worker's call: refused while the queue could be using the worker (D-938). */
function worker<T>(name: string, value: T): Promise<T> {
  if (!w.paused) {
    w.calls.push(`BUSY ${name}`);
    return Promise.reject(new Error("Busy"));
  }
  w.calls.push(name);
  return Promise.resolve(value);
}

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, long_video: true, director: true, shorts_control: true } };
});
vi.mock("../persistence/shorts-repo", () => ({
  listBySource: () => Promise.resolve([...w.disk].sort((a, b) => a.shortId - b.shortId)),
  putAfterHighest: (_id: string, rows: ShortRow[]) => {
    const highest = w.disk.reduce((most, row) => Math.max(most, row.shortId), -1);
    const written = rows.map((row, index) => ({ ...row, shortId: highest + 1 + index, spec: { ...row.spec, id: highest + 1 + index } }));
    w.disk.push(...written);
    w.calls.push(`putAfterHighest ${written.map((row) => String(row.shortId)).join(",")}`);
    return (w.putGate ?? Promise.resolve()).then(() => written);
  },
  removeRow: (_id: string, shortId: number) => {
    w.disk = w.disk.filter((row) => row.shortId !== shortId);
    w.calls.push(`removeRow ${String(shortId)}`);
    return Promise.resolve();
  },
  updateState: (_id: string, shortId: number, change: Partial<ShortRow>) => {
    w.disk = w.disk.map((row) => (row.shortId === shortId ? { ...row, ...change } : row));
    return Promise.resolve(undefined);
  },
}));
vi.mock("../persistence/sources-repo", () => ({
  get: () => Promise.resolve(RECORD),
  getMaster: () => Promise.resolve(MASTER),
}));
vi.mock("../persistence/opfs", () => ({
  paths: { clipDir: (id: string) => `clips/${id}`, sourceThumb: (id: string, shortId: number) => `sources/${id}/thumbs/${String(shortId)}.jpg` },
  remove: (path: string) => {
    w.removed.push(path);
    w.calls.push(`remove ${path}`);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/clips-repo", () => ({
  hashPrefix: (file: { hash?: string }) => (file.hash === undefined ? Promise.reject(new Error("NotReadableError")) : Promise.resolve(file.hash)),
}));
vi.mock("../persistence/link-opfs", () => ({
  readMeta: () => Promise.resolve(w.linkMeta),
  videoFile: () => Promise.resolve(w.linkVideo),
}));
vi.mock("../workers/pool", () => ({
  pool: {
    media: { sourceSilence: () => worker("sourceSilence", { silence: new Float32Array(4) }) },
    render: {
      sourceEvents: () => worker("sourceEvents", []),
      shortsFromRules: () => worker("shortsFromRules", { format: 1, source: { kind: "rules" }, shorts: [] }),
      validateShortsAsked: (p: { asked: { want: number; have: unknown[]; first_id: number }; map: number[] }) => {
        w.asked.push(p.asked);
        return worker(`validateShortsAsked map ${p.map.join(",")}`, w.check(p.asked));
      },
    },
    cancel: (kind: string) => {
      w.calls.push(`cancel ${kind}`);
      return Promise.resolve("cancelled");
    },
  },
}));
vi.mock("./prepare-shorts", () => ({
  shortsRunning: () => w.inHand !== undefined,
  pauseShorts: async () => {
    w.calls.push("pause asked");
    await w.inHand;
    w.paused = true;
    w.calls.push("paused");
  },
}));
vi.mock("./run-source-pipeline", () => ({
  fileInHand: () => w.file,
  resumeShorts: () => {
    w.paused = false;
    w.calls.push("resume");
    return Promise.resolve();
  },
}));
vi.mock("./copy-short-parts", () => ({
  copySourceShorts: async (_record: unknown, _file: unknown, signal: AbortSignal) => {
    await worker("copy", null);
    const { useShortsStore } = await import("../state/shorts-store");
    if (w.copyGate !== undefined) {
      await w.copyGate;
    }
    if (signal.aborted) {
      w.calls.push("copy stopped");
      return { kind: "stopped" };
    }
    if (w.copy.kind === "copied") {
      const failed = w.copy.failed ?? 0;
      const queued = useShortsStore.getState().rows.filter((row) => row.state === "queued");
      for (const [index, row] of queued.entries()) {
        const next: ListedShort = index < failed ? { ...row, state: "failed", failure: "E_SOURCE_PART_COPY" } : { ...row, state: "copied" };
        useShortsStore.getState().putRow(next);
      }
      return { kind: "copied", copied: queued.length - failed, failed };
    }
    return w.copy;
  },
}));
vi.mock("./source-bed", () => ({
  sourceBedRead: () => {
    w.calls.push("bed");
    return Promise.resolve(null);
  },
}));
vi.mock("./import-clip", () => ({
  newClipId: () => {
    w.clips += 1;
    return `new-${String(w.clips)}`;
  },
}));
vi.mock("./ask-shorts", () => ({
  askShorts: async (_record: unknown, _master: unknown, draft: WishDraft, _askId: string, _signal: AbortSignal, later: LaterAsk) => {
    w.later = later;
    await worker("shortsRequestAsked", null);
    later.built();
    // The AI answers: the queue runs meanwhile.
    w.calls.push(`POST /shorts ${draft.way} queue ${w.paused ? "paused" : "runs"}`);
    await w.aiGate;
    await later.answered();
    await worker("validateShortsAsked", null);
    return w.outcome;
  },
}));

const { askMore, cancelMore, giveFile, haveOf, moreBlock, restoreMore, retryMore, rulesMore } = await import("./ask-more");
const { useMoreStore } = await import("../state/more-store");
const { useShortsStore } = await import("../state/shorts-store");
const { useSourceStore } = await import("../state/source-store");
const { useClipStore } = await import("../state/clip-store");
const { makeWish, newDraft, savedWish } = await import("../state/wish-store");
const { noteLines } = await import("./ask-note");

const SOURCE = "source-1" as SourceId;
const RECORD = { sourceId: SOURCE, sourceBytes: 1000, sourceHashPrefix: "ab", sourceInfo: { duration: 600_000 } } as SourceRecord;
const MASTER = { sentences: [{}, {}, {}], words: [] } as unknown as Transcript;

/** A short of 20 s that starts at `at` seconds. */
function spec(id: number, at: number, kind: "rules" | "model" = "model"): ShortSpec {
  const parts = [{ src: { start: at * 1000, end: (at + 20) * 1000 }, role: "body" }];
  return { id, title: `short ${String(id)}`, style: "story", why: "", assembly: { source_duration: 600_000, parts }, ranges: [], source: { kind } } as unknown as ShortSpec;
}
/** A row as V6.8 stored it: no mark of this release. */
function old(id: number, at: number, more: Partial<ShortRow> = {}): ShortRow {
  return { sourceId: SOURCE, shortId: id, spec: spec(id, at), clipId: `old-${String(id)}`, state: "ready", kept: false, deleted: false, ...more } as ShortRow;
}
const note = (more: Partial<AskNote> = {}): AskNote => ({ asked: 2, got: 2, leftOutLength: 0, leftOutHave: 0, topic: null, why: "answered", ...more });
const draft = (): WishDraft => ({ ...newDraft(), way: "best", count: 2, topic: "pricing" });
const ids = (rows: readonly { shortId: number }[]): number[] => rows.map((row) => row.shortId);
const phase = () => useMoreStore.getState().phase;
const busy = () => w.calls.filter((call) => call.startsWith("BUSY"));

/** A ready list of `rows`, all of them known to the page, with the file still in hand. */
function ready(rows: ShortRow[], known: ShortRow[] = rows): void {
  w.disk = [...rows];
  useShortsStore.getState().setRows(SOURCE, known);
  useSourceStore.setState({ status: "shorts_ready", sourceId: SOURCE, transcript: MASTER });
}

beforeEach(() => {
  Object.assign(w, {
    disk: [],
    calls: [],
    paused: false,
    inHand: undefined,
    file: { size: 1000 },
    linkMeta: undefined,
    linkVideo: undefined,
    copy: { kind: "copied", copied: 0, failed: 0 },
    copyGate: undefined,
    aiGate: undefined,
    check: () => ({ shorts: [], dropped: [], left_out: [] }),
    asked: [],
    outcome: undefined,
    later: undefined,
    removed: [],
    clips: 0,
    putGate: undefined,
  });
  useShortsStore.getState().clear();
  useShortsStore.getState().setLater(false);
  useShortsStore.getState().setOpening(false);
  useMoreStore.setState({ phase: { kind: "idle" }, waits: false, given: null });
  useSourceStore.setState({ status: "idle", sourceId: null, transcript: null });
  useClipStore.setState({ status: "idle" });
  makeWish(SOURCE, false);
});

describe("the gate (D-938)", () => {
  const free = { status: "shorts_ready", open: null, exporting: null, clip: "idle", phase: { kind: "idle" } } as const;

  it("lets a batch start on a ready list, and while the queue still prepares the first list", () => {
    expect(moreBlock(free)).toBeNull();
    expect(moreBlock({ ...free, status: "preparing_shorts" })).toBeNull();
    expect(moreBlock({ ...free, clip: "processing" })).toBeNull();
    expect(moreBlock({ ...free, phase: { kind: "done", note: note() } })).toBeNull();
  });

  it("holds it back, each time with its reason", () => {
    expect(moreBlock({ ...free, status: "copying_parts" })).toBe("making");
    expect(moreBlock({ ...free, open: 3 })).toBe("open");
    // P454: a short that is being opened, and still waits for the queue, is open to the gate.
    expect(moreBlock({ ...free, opening: true })).toBe("open");
    expect(moreBlock({ ...free, opening: false })).toBeNull();
    expect(moreBlock({ ...free, exporting: { phase: "running", shortIds: [0], skipped: 0, at: 1, done: 0, failed: [] } })).toBe("exporting");
    expect(moreBlock({ ...free, exporting: { phase: "confirm", shortIds: [0], skipped: 0, at: 1, done: 0, failed: [] } })).toBe("exporting");
    expect(moreBlock({ ...free, exporting: { phase: "done", shortIds: [0], skipped: 0, at: 1, done: 1, failed: [] } })).toBeNull();
    expect(moreBlock({ ...free, clip: "importing" })).toBe("clip");
    expect(moreBlock({ ...free, clip: "updating" })).toBe("clip");
    expect(moreBlock({ ...free, phase: { kind: "copying" } })).toBe("making");
    expect(moreBlock({ ...free, phase: { kind: "need_file", rows: 2 } })).toBe("making");
  });

  it("nothing starts while the first list is being copied, a short is open or an export runs", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 100)], note: note() };
    ready([old(0, 10)]);
    useSourceStore.setState({ status: "copying_parts" });
    await askMore(draft());
    await rulesMore();
    useSourceStore.setState({ status: "shorts_ready" });
    useShortsStore.getState().setOpen(0);
    await askMore(draft());
    useShortsStore.getState().setOpen(null);
    useShortsStore.getState().setExporting({ phase: "running", shortIds: [0], skipped: 0, at: 1, done: 0, failed: [] });
    await rulesMore();
    expect(w.calls).toEqual([]);
    expect(ids(w.disk)).toEqual([0]);
    expect(phase()).toEqual({ kind: "idle" });
  });

  it("P454: nothing starts while a short is being opened, from the press on Open to the open short", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 100)], note: note() };
    ready([old(0, 10)]);
    // The press: the short waits for the queue to let go of the one in hand, and `open` is not set yet.
    useShortsStore.getState().setOpening(true);
    await askMore(draft());
    await rulesMore();
    expect(w.calls).toEqual([]);
    expect(ids(w.disk)).toEqual([0]);
    expect(phase()).toEqual({ kind: "idle" });
    // The opening ended without a short open (it failed, or was ignored): a batch may start again.
    useShortsStore.getState().setOpening(false);
    await askMore(draft());
    expect(ids(w.disk)).toEqual([0, 1]);
  });
});

describe("P454: what the audit found in a later batch", () => {
  it("what a batch of another video left is not the next list's: the card starts idle and holds nothing back", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200), spec(1, 300)], note: note() };
    w.file = undefined;
    ready([old(0, 10)]);
    await askMore(draft());
    expect(phase()).toEqual({ kind: "need_file", rows: 2 });
    useMoreStore.setState({ given: { sourceId: SOURCE, file: new File(["x"], "old.mp4") } });

    // "Start over", then another video with its own list, in the same visit.
    const next = "source-2" as SourceId;
    w.disk = [];
    useShortsStore.getState().clear();
    useShortsStore.getState().setRows(next, []);
    useSourceStore.setState({ status: "shorts_ready", sourceId: next, transcript: MASTER });
    w.calls.length = 0;
    await restoreMore();
    expect(phase()).toEqual({ kind: "idle" });
    expect(useMoreStore.getState().given).toBeNull();
    expect(useShortsStore.getState().later).toBe(false);
    expect(moreBlock({ status: "shorts_ready", open: null, exporting: null, clip: "idle", phase: phase() })).toBeNull();
    expect(w.calls).toEqual([]);
  });

  it("the same video shown again keeps what its own batch left", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    w.file = undefined;
    ready([old(0, 10)]);
    await askMore(draft());
    expect(phase()).toEqual({ kind: "need_file", rows: 1 });
    await restoreMore();
    expect(phase()).toEqual({ kind: "need_file", rows: 1 });
  });

  it("a cancel that comes while the new rows are being written removes them too", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200), spec(1, 300)], note: note() };
    let written = (): void => undefined;
    w.putGate = new Promise<void>((resolve) => {
      written = resolve;
    });
    ready([old(0, 10)]);
    const batch = askMore(draft());
    await vi.waitFor(() => {
      expect(w.calls).toContain("putAfterHighest 1,2");
    });
    const cancel = cancelMore();
    written();
    await Promise.all([cancel, batch]);
    expect(ids(w.disk)).toEqual([0]);
    expect(ids(useShortsStore.getState().rows)).toEqual([0]);
    expect(w.calls).not.toContain("copy");
    expect(phase()).toEqual({ kind: "idle" });
    expect(w.paused).toBe(false);
  });
});

describe("Ask for more shorts", () => {
  it("adds rows under the old ones and keeps them; V6.8's stored rows read as they are", async () => {
    const before = [old(0, 10), old(1, 40, { kept: true }), old(2, 70, { deleted: true })];
    w.outcome = { answered: true, shorts: [spec(0, 200), spec(1, 300)], note: note() };
    ready(before);
    const waited: boolean[] = [];
    const stop = useMoreStore.subscribe((state) => {
      if (state.waits) waited.push(true);
    });
    await askMore(draft());
    stop();

    expect(ids(w.disk)).toEqual([0, 1, 2, 3, 4]);
    expect(w.disk.slice(0, 3)).toEqual(before);
    const added = useShortsStore.getState().rows.slice(3);
    expect(added.map((row) => [row.shortId, row.spec.id, row.state, row.clipId])).toEqual([
      [3, 3, "copied", "new-1"],
      [4, 4, "copied", "new-2"],
    ]);
    // D-934: both carry the batch's mark, the same one; neither is a pick.
    expect(added[0]?.ask).toMatch(/^[0-9a-f]{64}$/);
    expect(added[1]?.ask).toBe(added[0]?.ask);
    expect(added.some((row) => row.picked === true)).toBe(false);
    expect(useShortsStore.getState().rows.slice(0, 3)).toEqual(before);
    expect(phase()).toEqual({ kind: "done", note: note() });
    expect(savedWish(SOURCE)?.note).toEqual(note());
    expect(busy()).toEqual([]);
    // With no short in hand the pause is at once: the card never says that it waits.
    expect(waited).toEqual([]);
  });

  it("takes the ids from the database, also when it holds rows the page did not know", async () => {
    const stored = [old(0, 10), old(1, 40), old(2, 70), old(5, 100)];
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    ready(stored, stored.slice(0, 2));
    await askMore(draft());
    expect(ids(w.disk)).toEqual([0, 1, 2, 5, 6]);
    // The rows of another tab were loaded first, and what the list has holds their places too.
    expect(ids(useShortsStore.getState().rows)).toEqual([0, 1, 2, 5, 6]);
    expect(w.later?.have).toHaveLength(4);
    expect(w.later?.firstId).toBe(6);
  });

  it("pauses the queue before its first call to a worker, lets it run while the AI answers, and pauses it again before validating and copying", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    ready([old(0, 10)]);
    await askMore(draft());
    expect(w.calls).toEqual([
      "pause asked",
      "paused",
      "shortsRequestAsked",
      "resume",
      "POST /shorts tell queue runs",
      "pause asked",
      "paused",
      "validateShortsAsked",
      "putAfterHighest 1",
      "copy",
      "bed",
      "resume",
    ]);
    expect(busy()).toEqual([]);
  });

  it("holds Open, the export and Start over back while it asks and copies, and no longer after", async () => {
    let release = (): void => undefined;
    w.copyGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    ready([old(0, 10)]);
    const batch = askMore(draft());
    expect(useShortsStore.getState().later).toBe(true);
    await vi.waitFor(() => {
      expect(phase()).toEqual({ kind: "copying" });
    });
    expect(useShortsStore.getState().later).toBe(true);
    release();
    await batch;
    expect(useShortsStore.getState().later).toBe(false);
  });

  it("started while the queue prepares: the short in hand ends first, and the card says that it waits", async () => {
    let end = (): void => undefined;
    w.inHand = new Promise<void>((resolve) => {
      end = resolve;
    });
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    ready([old(0, 10), old(1, 40, { state: "preparing" })]);
    useSourceStore.setState({ status: "preparing_shorts" });
    const batch = askMore(draft());
    await Promise.resolve();
    await Promise.resolve();
    expect(w.calls).toEqual(["pause asked"]);
    expect(useMoreStore.getState().waits).toBe(true);
    w.inHand = undefined;
    end();
    await batch;
    expect(useMoreStore.getState().waits).toBe(false);
    expect(w.calls.slice(0, 3)).toEqual(["pause asked", "paused", "shortsRequestAsked"]);
    expect(busy()).toEqual([]);
  });

  it("an answer with no short, and a request the AI did not answer, add no row and ask for no file", async () => {
    ready([old(0, 10)]);
    w.outcome = { answered: true, shorts: [], note: note({ got: 0 }) };
    await askMore(draft());
    expect(phase()).toEqual({ kind: "done", note: note({ got: 0 }) });
    w.outcome = { answered: false, shorts: [], note: note({ got: 0, why: "unreachable" }) };
    await askMore(draft());
    expect(savedWish(SOURCE)?.note?.why).toBe("unreachable");
    expect(ids(w.disk)).toEqual([0]);
    expect(w.calls.filter((call) => call === "copy" || call.startsWith("putAfterHighest"))).toEqual([]);
    // The queue runs again after each.
    expect(w.calls.at(-1)).toBe("resume");
    expect(w.paused).toBe(false);
  });

  it("without the file in hand, or with one of another size, the new rows wait for the file", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200), spec(1, 300)], note: note() };
    w.file = undefined;
    ready([old(0, 10)]);
    await askMore(draft());
    expect(phase()).toEqual({ kind: "need_file", rows: 2 });
    expect(w.disk.slice(1).map((row) => row.state)).toEqual(["queued", "queued"]);
    expect(w.calls).not.toContain("copy");
    expect(w.calls.at(-1)).toBe("resume");

    // "Cancel" there removes only the new rows.
    await cancelMore();
    expect(ids(w.disk)).toEqual([0]);
    expect(ids(useShortsStore.getState().rows)).toEqual([0]);
    expect(phase()).toEqual({ kind: "idle" });

    w.file = { size: 999 };
    await askMore(draft());
    expect(phase()).toEqual({ kind: "need_file", rows: 2 });
  });
});

describe("the copy of a later batch", () => {
  it("is made with the queue paused, and the queue starts again after a copy that failed", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    for (const [copy, why] of [
      [{ kind: "storage_low", neededBytes: 5 }, "no_room"],
      [{ kind: "file_unreadable", detail: "moved" }, "file"],
      [{ kind: "copied", failed: 1 }, "copy"],
    ] as const) {
      w.copy = copy;
      w.calls = [];
      ready([old(0, 10)]);
      useMoreStore.setState({ phase: { kind: "idle" } });
      await askMore(draft());
      expect(phase()).toEqual({ kind: "failed", why });
      expect(w.calls.slice(-2)).toEqual(["copy", "resume"]);
      expect(w.paused).toBe(false);
      expect(useShortsStore.getState().later).toBe(false);
    }
    expect(busy()).toEqual([]);
  });

  it("'Try again' queues the shorts that could not be cut and copies once more, in the same order", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    w.copy = { kind: "copied", failed: 1 };
    ready([old(0, 10), old(1, 40, { state: "failed", failure: "E_SOURCE_PART_COPY" })]);
    await askMore(draft());
    expect(useShortsStore.getState().rows.map((row) => row.state)).toEqual(["ready", "failed", "failed"]);

    w.copy = { kind: "copied", failed: 0 };
    w.calls = [];
    await retryMore();
    // P445: what a copy left in a short's folder is never trusted: the folder goes before the short is cut again.
    expect(w.calls).toEqual(["pause asked", "paused", "remove clips/new-1", "copy", "bed", "resume"]);
    // The first list's own failed short is not this batch's: it stays as it was.
    expect(useShortsStore.getState().rows.map((row) => row.state)).toEqual(["ready", "failed", "copied"]);
    expect(phase().kind).toBe("done");
  });
});

describe("a cancel (D-938)", () => {
  it("removes only the new rows and their files: first the rows, then the media worker, then the folders once more", async () => {
    let release = (): void => undefined;
    w.copyGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const before = [old(0, 10), old(1, 40)];
    w.outcome = { answered: true, shorts: [spec(0, 200), spec(1, 300)], note: note() };
    ready(before);
    const batch = askMore(draft());
    await vi.waitFor(() => {
      expect(phase()).toEqual({ kind: "copying" });
    });
    w.calls = [];
    const cancel = cancelMore();
    // The list loses the new rows at once.
    expect(ids(useShortsStore.getState().rows)).toEqual([0, 1]);
    await vi.waitFor(() => {
      expect(w.calls).toContain("cancel media");
    });
    release();
    await Promise.all([cancel, batch]);

    expect(w.calls).toEqual([
      "removeRow 2",
      "remove sources/source-1/thumbs/2.jpg",
      "removeRow 3",
      "remove sources/source-1/thumbs/3.jpg",
      "remove clips/new-1",
      "remove clips/new-2",
      "cancel media",
      "copy stopped",
      "remove clips/new-1",
      "remove clips/new-2",
      "resume",
    ]);
    expect(w.disk).toEqual(before);
    expect(useShortsStore.getState().rows).toEqual(before);
    expect(w.removed.some((path) => path.includes("old-") || path.endsWith("/0.jpg") || path.endsWith("/1.jpg"))).toBe(false);
    expect(phase()).toEqual({ kind: "idle" });
    expect(useShortsStore.getState().later).toBe(false);
  });

  it("while the AI answers: no row, no worker stopped, and the queue goes on", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    let answer = (): void => undefined;
    w.aiGate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    ready([old(0, 10)]);
    const batch = askMore(draft());
    await vi.waitFor(() => {
      expect(w.calls).toContain("POST /shorts tell queue runs");
    });
    const cancel = cancelMore();
    answer();
    await Promise.all([cancel, batch]);
    expect(ids(w.disk)).toEqual([0]);
    expect(w.calls).not.toContain("cancel media");
    expect(w.calls).not.toContain("copy");
    expect(phase()).toEqual({ kind: "idle" });
    expect(w.paused).toBe(false);
  });
});

describe("the rules' batch (D-939)", () => {
  /** The rules' three moments, less those the list has a short on (the validator's step 4). */
  const rules = (asked: { have: unknown[]; first_id: number }): Check => {
    const taken = new Set((asked.have as { start: number }[]).map((span) => span.start));
    const fresh = [100, 200, 300].filter((at) => !taken.has(at * 1000));
    return { shorts: fresh.map((at, index) => spec(asked.first_id + index, at, "rules")), dropped: [], left_out: [] };
  };

  it("its ids follow the list's, what the list has is left out, and no request is made", async () => {
    w.check = rules;
    ready([old(0, 10), old(1, 200)]);
    await rulesMore();
    expect(w.calls).toEqual([
      "pause asked",
      "paused",
      "sourceSilence",
      "sourceEvents",
      "shortsFromRules",
      "validateShortsAsked map 0,1,2",
      "putAfterHighest 2,3",
      "copy",
      "bed",
      "resume",
    ]);
    // No wish, no part, ten wanted, the list's places and the id after the highest row.
    expect(w.asked).toEqual([
      {
        want: 10,
        have: [
          { start: 200_000, end: 220_000 },
          { start: 10_000, end: 30_000 },
        ],
        first_id: 2,
      },
    ]);
    expect(w.disk.slice(2).map((row) => [row.shortId, row.spec.assembly.parts[0]?.src.start, row.spec.source.kind])).toEqual([
      [2, 100_000, "rules"],
      [3, 300_000, "rules"],
    ]);
    expect(busy()).toEqual([]);
  });

  it("a second press adds nothing: the note says that the list has these moments, and no file is asked for", async () => {
    w.check = rules;
    ready([]);
    await rulesMore();
    expect(ids(w.disk)).toEqual([0, 1, 2]);
    expect(noteLines(savedWish(SOURCE)?.note ?? note())).toEqual([]);

    w.calls = [];
    w.file = undefined;
    await rulesMore();
    expect(ids(w.disk)).toEqual([0, 1, 2]);
    expect(phase().kind).toBe("done");
    const said = savedWish(SOURCE)?.note;
    expect(said === null || said === undefined ? [] : noteLines(said)).toEqual([{ key: "have" }]);
    expect(w.calls).not.toContain("copy");
    expect(w.calls.at(-1)).toBe("resume");
  });

  it("a deleted short is not a place the person has; at most 60 places are sent, the newest first", () => {
    const many = Array.from({ length: 70 }, (_, index) => old(index, index * 30, { deleted: index === 69 }));
    const have = haveOf(many);
    expect(have).toHaveLength(60);
    expect(have[0]).toEqual({ start: 68 * 30_000, end: 68 * 30_000 + 20_000 });
  });
});

describe("the file again (P445, D-929)", () => {
  /** A ready list as a reload in the middle of a later batch leaves it: the first two shorts, and two new rows still queued. */
  const reloaded = (): ShortRow[] => {
    const rows = [old(0, 10), old(1, 40), old(2, 200, { state: "queued", ask: "batch", clipId: "new-a" as never }), old(3, 300, { state: "queued", ask: "batch", clipId: "new-b" as never })];
    w.file = undefined;
    ready(rows);
    return rows;
  };
  const same = { size: 1000, hash: "ab" } as unknown as File;

  it("a reload with queued rows asks for the file, and calls no worker", async () => {
    reloaded();
    await restoreMore();
    expect(phase()).toEqual({ kind: "need_file", rows: 2 });
    expect(w.calls).toEqual([]);
    expect(useShortsStore.getState().later).toBe(false);
  });

  it("nothing is asked on a list with no row of a later batch, or while the first list is still being copied", async () => {
    w.file = undefined;
    ready([old(0, 10), old(1, 40, { state: "copied" })]);
    await restoreMore();
    ready([old(0, 10, { state: "queued" }), old(1, 40, { state: "queued" })]);
    useSourceStore.setState({ status: "copying_parts" });
    await restoreMore();
    expect(phase()).toEqual({ kind: "idle" });
    expect(w.calls).toEqual([]);
  });

  it("the same video given again: the queued rows are copied over whatever an interrupted copy left, in the batch's order", async () => {
    reloaded();
    await restoreMore();
    expect(await giveFile(same)).toBe("taken");
    expect(w.calls).toEqual(["pause asked", "paused", "remove clips/new-a", "remove clips/new-b", "copy", "bed", "resume"]);
    expect(useShortsStore.getState().rows.map((row) => row.state)).toEqual(["ready", "ready", "copied", "copied"]);
    expect(phase().kind).toBe("done");
    expect(busy()).toEqual([]);
  });

  it("a different file is refused, and the rows go on waiting", async () => {
    reloaded();
    await restoreMore();
    for (const other of [{ size: 999, hash: "ab" }, { size: 1000, hash: "cd" }, { size: 1000 }]) {
      expect(await giveFile(other as unknown as File)).toBe("different");
    }
    expect(phase()).toEqual({ kind: "need_file", rows: 2 });
    expect(w.calls).toEqual([]);
    expect(w.disk.slice(2).map((row) => row.state)).toEqual(["queued", "queued"]);
  });

  it("a file given when no row waits is ignored", async () => {
    ready([old(0, 10)]);
    expect(await giveFile(same)).toBe("ignored");
    expect(w.calls).toEqual([]);
  });

  it("a cancel while waiting for the file removes only the new rows", async () => {
    const rows = reloaded();
    await restoreMore();
    await cancelMore();
    expect(w.disk).toEqual(rows.slice(0, 2));
    expect(ids(useShortsStore.getState().rows)).toEqual([0, 1]);
    expect(w.removed).toEqual(["sources/source-1/thumbs/2.jpg", "sources/source-1/thumbs/3.jpg", "clips/new-a", "clips/new-b"]);
    expect(w.calls).not.toContain("cancel media");
    expect(phase()).toEqual({ kind: "idle" });
  });

  it("a link's stored file is taken by itself after a reload, with no question", async () => {
    reloaded();
    w.linkMeta = { hashPrefix: "ab" };
    w.linkVideo = { size: 1000 };
    await restoreMore();
    expect(w.calls).toEqual(["pause asked", "paused", "remove clips/new-a", "remove clips/new-b", "copy", "bed", "resume"]);
    expect(phase().kind).toBe("done");
  });

  it("and in the same visit, when the link's file is not in hand", async () => {
    w.outcome = { answered: true, shorts: [spec(0, 200)], note: note({ asked: 1, got: 1 }) };
    w.file = undefined;
    w.linkMeta = { hashPrefix: "ab" };
    w.linkVideo = { size: 1000 };
    ready([old(0, 10)]);
    await askMore(draft());
    expect(phase().kind).toBe("done");
    expect(w.calls).toContain("copy");
  });

  it("the link folder of another video, or one that is not whole, is not this source's file: the card asks", async () => {
    reloaded();
    w.linkMeta = { hashPrefix: "zz" };
    w.linkVideo = { size: 1000 };
    await restoreMore();
    expect(phase()).toEqual({ kind: "need_file", rows: 2 });
    useMoreStore.setState({ phase: { kind: "idle" } });
    w.linkMeta = { hashPrefix: "ab" };
    w.linkVideo = undefined;
    await restoreMore();
    expect(phase()).toEqual({ kind: "need_file", rows: 2 });
    expect(w.calls).toEqual([]);
  });
});
