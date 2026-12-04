// V6.5 (P280a; v6.5implementation D-644, §11): the shorts of a ready list
// whose path the budget left `partial`, read again one at a time: which
// shorts are read and in what order, what stops the run, that the next call
// goes on, and that nothing happens while somebody is at work or with
// `vision` off. P286: a short with no stored path is framed the same way
// (once a page when nothing could be stored), and a poster drawn before its
// short's path came is drawn again, as the queue's resting work.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId } from "../gen/domain";
import type { StoredFrame } from "../persistence/frame-store";
import * as clipStore from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";

const m = vi.hoisted(() => ({
  vision: true,
  queueRuns: false,
  stored: new Map<string, unknown>(),
  records: new Map<string, unknown>(),
  /** The shorts `finishStored` was asked to read, in order, with what it was given. */
  asked: [] as { clipId: string; media: unknown }[],
  /** What `finishStored` answers: one per call, in order; "finished" when none is left. */
  answers: [] as (() => Promise<string>)[],
  reads: [] as string[],
  /** The caller's rule, as `finishStored` was handed it. */
  idle: undefined as (() => boolean) | undefined,
  /** P286: the shorts whose row says their poster is stale, and what was done, in order. */
  stale: new Set<number>(),
  did: [] as string[],
  /** Whether the queue lets resting work start. */
  rests: true,
}));

vi.mock("./frame-clip", () => ({
  visionOn: () => m.vision,
  finishStored: (clipId: string, media: unknown, _signal: AbortSignal, idle: () => boolean) => {
    m.asked.push({ clipId, media });
    m.did.push(`frame:${clipId}`);
    m.idle = idle;
    const next = m.answers.shift();
    return next === undefined ? Promise.resolve("finished") : next();
  },
}));
vi.mock("./prepare-shorts", () => ({
  shortsRunning: () => m.queueRuns,
  whileResting: (signal: AbortSignal, work: (stop: AbortSignal) => Promise<unknown>) => (m.rests ? work(signal).then(() => undefined) : Promise.resolve()),
}));
vi.mock("./redraw-poster", () => ({
  stalePosters: () => Promise.resolve(new Set(m.stale)),
  redrawPoster: (row: { shortId: number }) => {
    m.did.push(`poster:${String(row.shortId)}`);
    m.stale.delete(row.shortId);
    return Promise.resolve(true);
  },
}));
vi.mock("../persistence/frame-store", () => ({
  read: (clipId: string) => {
    m.reads.push(clipId);
    return Promise.resolve(m.stored.get(clipId));
  },
}));
vi.mock("../persistence/clips-repo", () => ({
  get: (clipId: string) => {
    const record = m.records.get(clipId);
    return record === "throws" ? Promise.reject(new Error("no database")) : Promise.resolve(record);
  },
}));

const { finishFraming, forgetLeft } = await import("./frame-existing");

const SOURCE = "source-1" as ListedShort["sourceId"];
const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const NO_CLIP = clipStore.useClipStore.getState();
const PARTIAL: StoredFrame = { keys: [], outcome: "partial", found: [0, 5_000] };

function row(shortId: number, o: Partial<Pick<ListedShort, "state" | "deleted">> = {}): ListedShort {
  return { sourceId: SOURCE, shortId, spec: {}, clipId: clipOf(`clip-${String(shortId)}`), state: "ready", kept: false, deleted: false, ...o } as unknown as ListedShort;
}

/** A short's record, as its preparation stored it. */
function record(shortId: number): void {
  m.records.set(`clip-${String(shortId)}`, {
    clipInfo: { duration: 30_000 + shortId },
    short: { assembly: { parts: [shortId] }, partFiles: [`part-${String(shortId)}`], sourceKey: "kept out of the pass" },
  });
}

/** Five ready shorts with a partial path and a record each. */
function list(count = 5): void {
  const rows: ListedShort[] = [];
  for (let i = 1; i <= count; i += 1) {
    rows.push(row(i));
    m.stored.set(`clip-${String(i)}`, PARTIAL);
    record(i);
  }
  useShortsStore.getState().setRows(SOURCE, rows);
}

const askedIds = (): string[] => m.asked.map((a) => a.clipId);

beforeEach(() => {
  m.vision = true;
  m.queueRuns = false;
  m.stored.clear();
  m.records.clear();
  m.asked.length = 0;
  m.answers.length = 0;
  m.reads.length = 0;
  m.idle = undefined;
  m.stale.clear();
  m.did.length = 0;
  m.rests = true;
  forgetLeft();
  clipStore.useClipStore.setState(NO_CLIP, true);
  useShortsStore.getState().setRows(SOURCE, []);
  useShortsStore.getState().setOpen(null);
});

describe("finishFraming", () => {
  it("reads again each ready short whose stored path is partial, in list order, one at a time, with its own parts", async () => {
    list(3);
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-1", "clip-2", "clip-3"]);
    // The short's shape and its parts, as a background short: nothing else of its record.
    expect(m.asked[1]?.media).toEqual({ clipInfo: { duration: 30_002 }, short: { assembly: { parts: [2] }, partFiles: ["part-2"] }, mode: "background" });
  });

  it("leaves alone a short that is not ready, is deleted, has a whole path, a path already read again, or no record; one with no file is framed (P286)", async () => {
    useShortsStore.getState().setRows(SOURCE, [
      row(1, { state: "failed" }),
      row(2, { deleted: true }),
      row(3),
      row(4),
      row(5),
      row(6),
      row(7),
      row(8),
      row(9, { state: "preparing" }),
    ]);
    for (let i = 1; i <= 9; i += 1) {
      m.stored.set(`clip-${String(i)}`, PARTIAL);
      record(i);
    }
    m.stored.delete("clip-3");
    m.stored.set("clip-4", { keys: [], outcome: "ok", found: [] } satisfies StoredFrame);
    m.stored.set("clip-5", { ...PARTIAL, late: true, finished: true } satisfies StoredFrame);
    m.records.set("clip-6", { clipInfo: { duration: 1 } });
    m.records.set("clip-7", "throws");
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-3", "clip-8"]);
    // A short that is not ready, or deleted, is not even looked at.
    expect(m.reads).toEqual(["clip-3", "clip-4", "clip-5", "clip-6", "clip-7", "clip-8"]);
  });

  it("stops when something else wants the worker, and the next call goes on from that short", async () => {
    list(4);
    m.answers.push(
      () => Promise.resolve("finished"),
      () => Promise.resolve("halted"),
    );
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-1", "clip-2"]);
    // The first is finished in its file by then; the halted one is read again.
    m.stored.set("clip-1", { ...PARTIAL, late: true, finished: true } satisfies StoredFrame);
    m.asked.length = 0;
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-2", "clip-3", "clip-4"]);
  });

  it("a short that could not be read (left) does not hold the others back, and is not asked twice in one run", async () => {
    list(3);
    m.answers.push(() => Promise.resolve("left"));
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-1", "clip-2", "clip-3"]);
  });

  it.each<[string, () => void]>([
    [
      "a short is open",
      () => {
        useShortsStore.getState().setOpen(2);
      },
    ],
    [
      "the queue is preparing",
      () => {
        m.queueRuns = true;
      },
    ],
    [
      "a clip is in the editor",
      () => {
        clipStore.begin(clipOf("clip-x"), "user");
      },
    ],
    [
      "another list is shown",
      () => {
        useShortsStore.getState().setRows("source-2" as never, [{ ...row(1), sourceId: "source-2" } as never]);
      },
    ],
  ])("does nothing while %s", async (_why, busy) => {
    list(2);
    busy();
    await finishFraming(SOURCE, new AbortController().signal);
    expect(m.asked).toEqual([]);
    expect(m.reads).toEqual([]);
  });

  it("the rule it hands on is its own: the list shown, no short open, the queue at rest, no clip in the editor", async () => {
    list(1);
    await finishFraming(SOURCE, new AbortController().signal);
    const idle = m.idle;
    expect(idle?.()).toBe(true);
    m.queueRuns = true;
    expect(idle?.()).toBe(false);
    m.queueRuns = false;
    useShortsStore.getState().setOpen(1);
    expect(idle?.()).toBe(false);
    useShortsStore.getState().setOpen(null);
    clipStore.begin(clipOf("clip-x"), "user");
    expect(idle?.()).toBe(false);
  });

  it("stops between two shorts at the signal, or when somebody starts work", async () => {
    list(3);
    const job = new AbortController();
    m.answers.push(() => {
      job.abort();
      return Promise.resolve("finished");
    });
    await finishFraming(SOURCE, job.signal);
    expect(askedIds()).toEqual(["clip-1"]);

    m.asked.length = 0;
    m.answers.push(() => {
      useShortsStore.getState().setOpen(3);
      return Promise.resolve("finished");
    });
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-1"]);
  });

  it("a second call while a run is going is the same run", async () => {
    list(2);
    let release: (answer: string) => void = () => undefined;
    m.answers.push(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        }),
    );
    const first = finishFraming(SOURCE, new AbortController().signal);
    const second = finishFraming(SOURCE, new AbortController().signal);
    expect(second).toBe(first);
    await vi.waitFor(() => {
      expect(m.asked).toHaveLength(1);
    });
    release("finished");
    await first;
    expect(askedIds()).toEqual(["clip-1", "clip-2"]);
    // Once it has ended, a call is a new run.
    expect(finishFraming(SOURCE, new AbortController().signal)).not.toBe(first);
  });

  it("P286: a short made before V6.5 (no stored path) is framed, as a background short with its own parts", async () => {
    list(2);
    m.stored.clear();
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-1", "clip-2"]);
    expect(m.asked[0]?.media).toEqual({ clipInfo: { duration: 30_001 }, short: { assembly: { parts: [1] }, partFiles: ["part-1"] }, mode: "background" });
  });

  it("P286: a short with no path for which nothing could be stored is not asked again on this page; a partial one is", async () => {
    list(2);
    m.stored.delete("clip-1");
    m.answers.push(
      () => Promise.resolve("left"),
      () => Promise.resolve("left"),
    );
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-1", "clip-2"]);
    await finishFraming(SOURCE, new AbortController().signal);
    expect(askedIds()).toEqual(["clip-1", "clip-2", "clip-2"]);
  });

  it("P286: a poster drawn before its short's path came is drawn again, after the short is framed and before the next", async () => {
    list(3);
    // The first is framed now and marked by it; the third's path is whole, and its mark is from the queue.
    m.stored.set("clip-3", { keys: [], outcome: "ok", found: [] } satisfies StoredFrame);
    m.stale.add(3);
    m.answers.push(() => {
      m.stale.add(1);
      return Promise.resolve("finished");
    });
    await finishFraming(SOURCE, new AbortController().signal);
    expect(m.did).toEqual(["frame:clip-1", "poster:1", "frame:clip-2", "poster:3"]);
  });

  it("P286: no poster is drawn after a halt, or when the queue does not rest", async () => {
    list(2);
    m.stale.add(1);
    m.stale.add(2);
    m.answers.push(() => Promise.resolve("halted"));
    await finishFraming(SOURCE, new AbortController().signal);
    expect(m.did).toEqual(["frame:clip-1"]);
    m.did.length = 0;
    m.rests = false;
    await finishFraming(SOURCE, new AbortController().signal);
    expect(m.did).toEqual(["frame:clip-1", "frame:clip-2"]);
    expect([...m.stale]).toEqual([1, 2]);
  });

  it("with `vision` off nothing is read and nothing is asked", async () => {
    list(3);
    m.vision = false;
    await finishFraming(SOURCE, new AbortController().signal);
    expect(m.reads).toEqual([]);
    expect(m.asked).toEqual([]);
  });

  it("a store that cannot be read ends the run quietly", async () => {
    list(2);
    m.answers.push(() => Promise.reject(new Error("the worker is gone")));
    await expect(finishFraming(SOURCE, new AbortController().signal)).resolves.toBeUndefined();
  });
});
