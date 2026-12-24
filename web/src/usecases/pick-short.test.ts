// V6.9 P447 (plan §6.4 "Later batches", D-931, D-932, D-934, D-938; §14.1's row for the pick): a hand-picked
// short through the real `pick-short.ts`, `ask-more.ts`, `rules-plan.ts` and the real stores, with a fake
// database of rows, a plan store as a map, fake workers and a fake queue. **The fake workers answer "Busy" when
// the queue is not paused,** and the network throws when it is touched: no request leaves the device. The row is
// written `queued` with `picked`, after the highest row; the marker is stored before the copy; a refusal of
// the door is handed back and nothing is written; a cancel removes the marker with the row. Made-up sentences.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ShortSpec, Transcript } from "../gen/domain";
import type { PlanRecord, ShortRow, SourceId, SourceRecord } from "../persistence/schema";
import type { AskNote } from "../state/more-store";
import type { ListedShort } from "../state/shorts-store";

type Door = { transcript: unknown; pick: { words: { start: number; end: number }; title?: string; id: number }; duration: number; silence: Float32Array };
type World = {
  disk: ShortRow[];
  calls: string[];
  paused: boolean;
  inHand: Promise<void> | undefined;
  file: { size: number } | undefined;
  copyGate: Promise<void> | undefined;
  door: Door[];
  refuse: string | undefined;
  plans: Map<unknown, PlanRecord>;
  planFails: boolean;
  clips: number;
  aiPlan: boolean;
};
const w = vi.hoisted(
  (): World => ({
    disk: [],
    calls: [],
    paused: false,
    inHand: undefined,
    file: undefined,
    copyGate: undefined,
    door: [],
    refuse: undefined,
    plans: new Map(),
    planFails: false,
    clips: 0,
    aiPlan: true,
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
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES, long_video: true, director: true, shorts_control: true }, { ai_plan: { get: () => w.aiPlan } }) };
});
vi.mock("../persistence/shorts-repo", () => ({
  listBySource: () => Promise.resolve([...w.disk].sort((a, b) => a.shortId - b.shortId)),
  putAfterHighest: (_id: string, rows: ShortRow[]) => {
    const highest = w.disk.reduce((most, row) => Math.max(most, row.shortId), -1);
    const written = rows.map((row, index) => ({ ...row, shortId: highest + 1 + index, spec: { ...row.spec, id: highest + 1 + index } }));
    w.disk.push(...written);
    w.calls.push(`putAfterHighest ${written.map((row) => String(row.shortId)).join(",")}`);
    return Promise.resolve(written);
  },
  removeRow: (_id: string, shortId: number) => {
    w.disk = w.disk.filter((row) => row.shortId !== shortId);
    w.calls.push(`removeRow ${String(shortId)}`);
    return Promise.resolve();
  },
  updateState: () => Promise.resolve(undefined),
}));
vi.mock("../persistence/plans-repo", () => ({
  get: (clipId: unknown) => Promise.resolve(w.plans.get(clipId)),
  put: (clipId: unknown, record: PlanRecord) => {
    if (w.planFails) return Promise.reject(new Error("no room"));
    w.plans.set(clipId, record);
    w.calls.push(`marker ${String(clipId)}`);
    return Promise.resolve();
  },
  remove: (clipId: unknown) => {
    w.plans.delete(clipId);
    w.calls.push(`marker gone ${String(clipId)}`);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/sources-repo", () => ({ get: () => Promise.resolve(RECORD), getMaster: () => Promise.resolve(MASTER) }));
vi.mock("../persistence/opfs", () => ({
  paths: { clipDir: (id: string) => `clips/${id}`, sourceThumb: (id: string, shortId: number) => `sources/${id}/thumbs/${String(shortId)}.jpg` },
  remove: (path: string) => {
    w.calls.push(`remove ${path}`);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/clips-repo", () => ({ hashPrefix: () => Promise.reject(new Error("not asked")) }));
vi.mock("../persistence/link-opfs", () => ({ readMeta: () => Promise.resolve(undefined), videoFile: () => Promise.resolve(undefined) }));
vi.mock("../workers/pool", () => ({
  pool: {
    media: { sourceSilence: () => worker("sourceSilence", { silence: new Float32Array(4) }) },
    render: {
      pickShort: (input: Door) => {
        w.door.push(input);
        return worker("pickShort", w.refuse === undefined ? { short: spec(input.pick.id, input.pick.title) } : { refused: w.refuse });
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
      return { kind: "stopped" };
    }
    const queued = useShortsStore.getState().rows.filter((row) => row.state === "queued");
    for (const row of queued) {
      const next: ListedShort = { ...row, state: "copied" };
      useShortsStore.getState().putRow(next);
    }
    return { kind: "copied", copied: queued.length, failed: 0 };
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
// The request for shorts is another batch's: a pick never reaches it.
vi.mock("./ask-shorts", () => ({
  askShorts: () => {
    w.calls.push("POST /shorts");
    return Promise.reject(new Error("a pick asks nothing"));
  },
}));

const { pickShort } = await import("./pick-short");
const { cancelMore } = await import("./ask-more");
const { stillRulesPlan } = await import("./rules-plan");
const { useMoreStore } = await import("../state/more-store");
const { useShortsStore } = await import("../state/shorts-store");
const { useSourceStore } = await import("../state/source-store");
const { useClipStore } = await import("../state/clip-store");
const { makeWish, notedWish, savedWish } = await import("../state/wish-store");

const SOURCE = "source-1" as SourceId;
const RECORD = { sourceId: SOURCE, sourceBytes: 1000, sourceHashPrefix: "ab", sourceInfo: { duration: 600_000 } } as SourceRecord;
const MASTER = { sentences: [{}, {}, {}], words: [] } as unknown as Transcript;

/** What the door makes of a pick: one place, the rules' source, no reason (the page writes "Picked by you"). */
function spec(id: number, title = "the first words"): ShortSpec {
  const parts = [{ src: { start: 40_000, end: 70_000 }, role: "body" }];
  return { id, title, style: "story", why: "", assembly: { source_duration: 600_000, parts }, ranges: [], source: { kind: "rules" } } as unknown as ShortSpec;
}
function old(id: number): ShortRow {
  return { sourceId: SOURCE, shortId: id, spec: { ...spec(id), source: { kind: "model" } }, clipId: `old-${String(id)}`, state: "ready", kept: false, deleted: false } as unknown as ShortRow;
}
const phase = () => useMoreStore.getState().phase;
const busy = () => w.calls.filter((call) => call.startsWith("BUSY"));
const NOTE: AskNote = { asked: 8, got: 2, leftOutLength: 0, leftOutHave: 0, topic: null, why: "answered" };

function ready(rows: ShortRow[]): void {
  w.disk = [...rows];
  useShortsStore.getState().setRows(SOURCE, rows);
  useSourceStore.setState({ status: "shorts_ready", sourceId: SOURCE, transcript: MASTER });
}
/** The batch's own end: the queue started again. */
const ended = (): Promise<void> => vi.waitFor(() => expect(w.calls.at(-1)).toBe("resume"));

const fetched = vi.fn(() => Promise.reject(new Error("the network was touched")));

beforeEach(() => {
  Object.assign(w, { disk: [], calls: [], paused: false, inHand: undefined, file: { size: 1000 }, copyGate: undefined, door: [], refuse: undefined, planFails: false, clips: 0, aiPlan: true });
  w.plans.clear();
  fetched.mockClear();
  vi.stubGlobal("fetch", fetched);
  useShortsStore.getState().clear();
  useShortsStore.getState().setLater(false);
  useMoreStore.setState({ phase: { kind: "idle" }, waits: false, given: null });
  useSourceStore.setState({ status: "idle", sourceId: null, transcript: null });
  useClipStore.setState({ status: "idle" });
  makeWish(SOURCE, false);
  notedWish(SOURCE, NOTE);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a short picked by hand (P447)", () => {
  it("is a later batch: the queue paused first, the door, the row after the highest, the marker, then the copy and the queue", async () => {
    ready([old(0), old(1), old(4)]);
    expect(await pickShort({ first: 120, last: 191 }, "")).toBe("made");
    await ended();
    expect(w.calls).toEqual(["pause asked", "paused", "sourceSilence", "pickShort", "putAfterHighest 5", "marker new-1", "copy", "bed", "resume"]);
    expect(busy()).toEqual([]);
    const row = useShortsStore.getState().rows.find((r) => r.shortId === 5);
    expect(row).toMatchObject({ picked: true, state: "copied", clipId: "new-1", kept: false, deleted: false });
    expect(row?.spec.source).toEqual({ kind: "rules" });
    expect(w.disk.find((r) => r.shortId === 5)).toMatchObject({ picked: true, state: "queued" });
    // The old rows as they were.
    expect(useShortsStore.getState().rows.filter((r) => r.shortId !== 5)).toEqual([old(0), old(1), old(4)]);
    expect(phase()).toEqual({ kind: "done" });
  });

  it("hands the door the picked words half-open, the id after the highest row, the source's length, and no title when none was typed", async () => {
    ready([old(0), old(1)]);
    await pickShort({ first: 120, last: 191 }, "   ");
    await ended();
    expect(w.door).toHaveLength(1);
    expect(w.door[0]?.pick).toEqual({ words: { start: 120, end: 192 }, id: 2 });
    expect(w.door[0]?.duration).toBe(600_000);
    expect(w.door[0]?.transcript).toBe(MASTER);
  });

  it("hands a typed title on, without the spaces around it", async () => {
    ready([]);
    await pickShort({ first: 0, last: 50 }, "  My own title ");
    await ended();
    expect(w.door[0]?.pick).toEqual({ words: { start: 0, end: 51 }, title: "My own title", id: 0 });
    expect(useShortsStore.getState().rows[0]?.spec.title).toBe("My own title");
  });

  it("no request leaves the device", async () => {
    ready([old(0)]);
    await pickShort({ first: 120, last: 191 }, "A title");
    await ended();
    expect(fetched).not.toHaveBeenCalled();
    expect(w.calls).not.toContain("POST /shorts");
  });

  it("stores the marker before the queue can prepare the short: the plan record is the rules', and empty", async () => {
    ready([old(0)]);
    await pickShort({ first: 120, last: 191 }, "");
    // "made" is said once the row and the marker are stored; the copy has not started.
    expect(w.calls).not.toContain("copy");
    expect(w.plans.get("new-1")).toMatchObject({ source: "rules" });
    expect(await stillRulesPlan("new-1" as never)).toBe(true);
    await ended();
  });

  it("with the AI plan off no marker is written, and the short is made all the same", async () => {
    w.aiPlan = false;
    ready([old(0)]);
    expect(await pickShort({ first: 120, last: 191 }, "")).toBe("made");
    await ended();
    expect(w.plans.size).toBe(0);
    expect(useShortsStore.getState().rows.find((r) => r.shortId === 1)).toMatchObject({ picked: true, state: "copied" });
  });

  it("leaves the list's note as it was: a pick is not a request", async () => {
    ready([old(0)]);
    await pickShort({ first: 120, last: 191 }, "");
    await ended();
    expect(savedWish(SOURCE)?.note).toEqual(NOTE);
  });

  it.each(["too_short", "too_long", "too_few_words", "outside"] as const)("a refusal of the door (%s) is handed back, and nothing is written", async (why) => {
    w.refuse = why;
    ready([old(0)]);
    expect(await pickShort({ first: 120, last: 191 }, "")).toBe(why);
    await ended();
    expect(w.calls).toEqual(["pause asked", "paused", "sourceSilence", "pickShort", "resume"]);
    expect(w.disk).toEqual([old(0)]);
    expect(w.plans.size).toBe(0);
    expect(phase()).toEqual({ kind: "idle" });
    expect(savedWish(SOURCE)?.note).toEqual(NOTE);
  });

  it("is not started while the gate holds: no worker is called", async () => {
    ready([old(0)]);
    useShortsStore.getState().setOpen(0);
    expect(await pickShort({ first: 120, last: 191 }, "")).toBe("held");
    expect(w.calls).toEqual([]);
    useShortsStore.getState().setOpen(null);
    useSourceStore.setState({ status: "copying_parts" });
    expect(await pickShort({ first: 120, last: 191 }, "")).toBe("held");
    expect(w.calls).toEqual([]);
  });

  it("waits for the short in hand before the door is asked", async () => {
    let release = (): void => undefined;
    w.inHand = new Promise<void>((resolve) => {
      release = resolve;
    });
    ready([old(0)]);
    const picked = pickShort({ first: 120, last: 191 }, "");
    await vi.waitFor(() => expect(w.calls).toEqual(["pause asked"]));
    expect(useMoreStore.getState().waits).toBe(true);
    release();
    expect(await picked).toBe("made");
    await ended();
    expect(busy()).toEqual([]);
  });

  it("a cancel in the copy removes the row, its folder and the marker record", async () => {
    let release = (): void => undefined;
    w.copyGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    ready([old(0)]);
    expect(await pickShort({ first: 120, last: 191 }, "")).toBe("made");
    await vi.waitFor(() => expect(w.calls).toContain("copy"));
    expect(w.plans.has("new-1")).toBe(true);
    const cancelled = cancelMore();
    release();
    await cancelled;
    await ended();
    expect(w.plans.size).toBe(0);
    expect(w.calls).toContain("marker gone new-1");
    expect(w.calls).toContain("remove clips/new-1");
    expect(w.disk).toEqual([old(0)]);
    expect(useShortsStore.getState().rows).toEqual([old(0)]);
    expect(phase()).toEqual({ kind: "idle" });
  });

  it("a marker that cannot be stored takes the pick back: no row is left to ask the AI by itself", async () => {
    w.planFails = true;
    ready([old(0)]);
    expect(await pickShort({ first: 120, last: 191 }, "")).toBe("held");
    expect(w.disk).toEqual([old(0)]);
    expect(useShortsStore.getState().rows).toEqual([old(0)]);
    expect(w.calls).not.toContain("copy");
    expect(phase()).toEqual({ kind: "failed", why: "copy" });
  });

  it("without the file in hand the new short waits for the video, as every later batch", async () => {
    w.file = undefined;
    ready([old(0)]);
    expect(await pickShort({ first: 120, last: 191 }, "")).toBe("made");
    await ended();
    expect(phase()).toEqual({ kind: "need_file", rows: 1 });
    expect(w.calls).not.toContain("copy");
    expect(w.plans.has("new-1")).toBe(true);
  });
});
