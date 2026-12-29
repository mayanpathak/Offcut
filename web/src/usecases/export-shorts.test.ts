// @vitest-environment jsdom
// V6.4 (D-589, D-590, AQ-6, P265): "Export kept shorts" over fake opening,
// export and entitlement. The kept, ready shorts in list order; one Free
// confirm passed to every export as `lastConfirmed`, so the last-export
// dialog never stalls the batch; Free's count stops it, the rest skipped with
// the upgrade prompt; a failure skipped and retried alone; the folder; the
// pause for one click per short; one export on disk at a time.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ShortSpec } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";
import type { SourceId } from "../workers/protocol";
import { downloadWaiting } from "./export-delivery";
import { beginExport, closeExport, confirmExport, exportingShorts, keptShorts, retryFailed } from "./export-shorts";

type Deliver = (file: File) => Promise<void>;

const m = vi.hoisted(() => ({
  /** What happened, in order: "open 1", "start 1", "delivered 1", "back". */
  log: [] as string[],
  exports: [] as { clipId: string; lastConfirmed: boolean }[],
  plan: null as null | { plan: "free" | "creator"; freeExportsRemaining: number },
  /** Per short: how its open or its export ends. */
  openFails: new Set<number>(),
  exportFails: new Set<number>(),
  /** Free: the count the server holds; at 0 an export ends at the upgrade gate. */
  serverLeft: Infinity,
  picker: false,
  folder: null as null | { name: string },
  saved: [] as string[],
  exportState: { status: "idle", gate: null as string | null },
}));

vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../state/blockers", () => ({ effectiveNow: () => m.plan }));
vi.mock("../platform/save-folder", () => ({
  canChooseFolder: () => m.picker,
  chooseFolder: () => {
    m.log.push("choose");
    return Promise.resolve(m.folder);
  },
  saveInto: (_folder: unknown, name: string) => {
    m.saved.push(name);
    return Promise.resolve();
  },
}));
vi.mock("../state/export-store", () => ({
  useExportStore: { getState: () => m.exportState },
  reset: () => {
    m.exportState = { status: "idle", gate: m.exportState.gate };
  },
  setGate: (gate: string | null) => {
    m.exportState = { ...m.exportState, gate };
  },
}));
vi.mock("./open-short", async () => {
  const clip = await vi.importActual<typeof import("../state/clip-store")>("../state/clip-store");
  const shorts = await vi.importActual<typeof import("../state/shorts-store")>("../state/shorts-store");
  return {
    openShort: (shortId: number) => {
      m.log.push(`open ${String(shortId)}`);
      if (m.openFails.has(shortId)) {
        return Promise.resolve("failed");
      }
      clip.useClipStore.setState({ clipId: `clip-${String(shortId)}` as unknown as ListedShort["clipId"], status: "ready" });
      shorts.useShortsStore.getState().setOpen(shortId);
      return Promise.resolve("opened");
    },
    backToShorts: () => {
      m.log.push("back");
      shorts.useShortsStore.getState().setOpen(null);
      return Promise.resolve();
    },
  };
});
vi.mock("./start-export", () => ({
  startExport: async (clipId: string, o: { lastConfirmed?: boolean; deliver?: Deliver }) => {
    const n = Number(clipId.replace("clip-", ""));
    // The real gate: the last free export asks first unless the batch confirmed it.
    if (m.plan?.plan === "free" && m.serverLeft === 1 && o.lastConfirmed !== true) {
      m.exportState = { status: "idle", gate: "confirm_last" };
      m.log.push(`stalled ${String(n)}`);
      return;
    }
    if (m.plan?.plan === "free" && m.serverLeft <= 0) {
      m.exportState = { status: "idle", gate: "upgrade" };
      return;
    }
    m.exports.push({ clipId, lastConfirmed: o.lastConfirmed === true });
    m.log.push(`start ${String(n)}`);
    if (m.exportFails.has(n)) {
      m.exportState = { status: "failed", gate: null };
      return;
    }
    await o.deliver?.(new File([String(n)], "export.mp4"));
    m.log.push(`delivered ${String(n)}`);
    m.serverLeft -= 1;
    m.exportState = { status: "done", gate: null };
  },
}));

const SOURCE = "src-1" as unknown as SourceId;
const row = (n: number, o: Partial<ListedShort> = {}): ListedShort => ({
  sourceId: SOURCE,
  shortId: n,
  spec: {} as unknown as ShortSpec,
  clipId: `clip-${String(n)}` as unknown as ListedShort["clipId"],
  state: "ready",
  kept: true,
  deleted: false,
  ...o,
});
const batch = () => useShortsStore.getState().exporting;
const flush = async () => {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
};

/** Five shorts: 0 not kept, 3 deleted, 4 still preparing; 1, 2 and 5 are exported, in that order. */
function list(): void {
  useShortsStore.getState().setRows(SOURCE, [row(0, { kept: false }), row(1), row(2), row(3, { deleted: true }), row(4, { state: "preparing" }), row(5)]);
}

beforeEach(() => {
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  m.log.length = 0;
  m.exports.length = 0;
  m.saved.length = 0;
  m.openFails.clear();
  m.exportFails.clear();
  m.plan = { plan: "creator", freeExportsRemaining: 0 };
  m.serverLeft = Infinity;
  m.picker = false;
  m.folder = null;
  m.exportState = { status: "idle", gate: null };
  list();
});

afterEach(() => {
  vi.restoreAllMocks();
  useShortsStore.getState().clear();
  useClipStore.setState(useClipStore.getInitialState(), true);
});

/** Runs a click-per-short batch to its end, clicking each "Download short n of m" as it shows. */
async function clickThrough(run: Promise<void>): Promise<void> {
  let done = false;
  void run.then(() => {
    done = true;
  });
  for (let i = 0; i < 50 && !done; i += 1) {
    await flush();
    if (batch()?.phase === "waiting") {
      downloadWaiting();
    }
  }
  await run;
}

describe("the shorts it exports (D-589)", () => {
  it("kept, ready, not deleted, in list order", () => {
    expect(keptShorts(useShortsStore.getState().rows).map((r) => r.shortId)).toEqual([1, 2, 5]);
  });
});

describe("Creator, no folder: a click per short (AQ-6)", () => {
  it("opens, exports and waits for each click in list order; the next export starts only after it", async () => {
    const run = beginExport();
    await flush();
    expect(batch()).toMatchObject({ phase: "waiting", at: 1, shortIds: [1, 2, 5] });
    expect(m.log).toEqual(["open 1", "start 1"]);
    // Nothing more until the click.
    await flush();
    expect(m.log).toEqual(["open 1", "start 1"]);
    expect(downloadWaiting()).toBe(true);
    await flush();
    expect(m.log).toEqual(["open 1", "start 1", "delivered 1", "open 2", "start 2"]);
    expect(batch()).toMatchObject({ phase: "waiting", at: 2 });
    await clickThrough(run);
    expect(m.log).toEqual(["open 1", "start 1", "delivered 1", "open 2", "start 2", "delivered 2", "open 5", "start 5", "delivered 5", "back"]);
    expect(m.exports.every((e) => !e.lastConfirmed)).toBe(true);
    expect(batch()).toMatchObject({ phase: "done", done: 3, failed: [], skipped: 0 });
    expect(exportingShorts()).toBe(false);
  });

  it("one export on disk at a time: each starts only after the one before was delivered", async () => {
    await clickThrough(beginExport());
    const starts = m.log.flatMap((l, i) => (l.startsWith("start") ? [i] : []));
    const deliveries = m.log.flatMap((l, i) => (l.startsWith("delivered") ? [i] : []));
    expect(starts).toHaveLength(3);
    for (let k = 1; k < starts.length; k += 1) {
      expect(deliveries[k - 1]).toBeLessThan(starts[k] ?? -1);
    }
  });
});

describe("the folder (D-590, B6 Q6)", () => {
  it("is asked for in the click that starts the batch; each file is written there under its number", async () => {
    m.picker = true;
    m.folder = { name: "Shorts" };
    await beginExport();
    expect(m.log[0]).toBe("choose");
    expect(m.saved).toHaveLength(3);
    expect(m.saved.map((n) => n.replace(/^offcut-\d{8}-\d{4}-/, ""))).toEqual(["1.mp4", "2.mp4", "3.mp4"]);
    expect(batch()).toMatchObject({ phase: "done", done: 3, folder: "Shorts" });
  });

  it("cancelled: a click per short", async () => {
    m.picker = true;
    m.folder = null;
    const run = beginExport();
    await flush();
    expect(batch()).toMatchObject({ phase: "waiting", at: 1 });
    expect(batch()).not.toHaveProperty("folder");
    await clickThrough(run);
    expect(m.saved).toEqual([]);
  });
});

describe("Free (D-589, A-9)", () => {
  it("one confirm for the batch, passed to every export: the last-export dialog never stalls it", async () => {
    m.plan = { plan: "free", freeExportsRemaining: 3 };
    m.serverLeft = 3;
    await beginExport();
    expect(batch()).toMatchObject({ phase: "confirm", shortIds: [1, 2, 5], left: 3, skipped: 0 });
    expect(m.log).toEqual([]);
    await clickThrough(confirmExport());
    expect(m.exports.map((e) => e.lastConfirmed)).toEqual([true, true, true]);
    expect(m.log.some((l) => l.startsWith("stalled"))).toBe(false);
    expect(batch()).toMatchObject({ phase: "done", done: 3, skipped: 0 });
    expect(m.exportState.gate).toBeNull();
  });

  it("more kept shorts than exports left: the first ones, the rest skipped with the upgrade prompt", async () => {
    m.plan = { plan: "free", freeExportsRemaining: 1 };
    m.serverLeft = 1;
    await beginExport();
    expect(batch()).toMatchObject({ phase: "confirm", shortIds: [1], skipped: 2, left: 1 });
    await clickThrough(confirmExport());
    expect(m.exports).toEqual([{ clipId: "clip-1", lastConfirmed: true }]);
    expect(batch()).toMatchObject({ phase: "done", done: 1, skipped: 2 });
    expect(m.exportState.gate).toBe("upgrade");
  });

  it("the count reaching 0 under the batch stops it: this short and the rest are skipped", async () => {
    m.plan = { plan: "free", freeExportsRemaining: 3 };
    m.serverLeft = 1;
    await beginExport();
    await clickThrough(confirmExport());
    expect(m.exports.map((e) => e.clipId)).toEqual(["clip-1"]);
    expect(batch()).toMatchObject({ phase: "done", done: 1, skipped: 2, failed: [] });
    expect(m.exportState.gate).toBe("upgrade");
  });

  it("Not now: no batch, nothing exported", async () => {
    m.plan = { plan: "free", freeExportsRemaining: 3 };
    await beginExport();
    closeExport();
    expect(batch()).toBeNull();
    expect(m.exports).toEqual([]);
  });
});

// V6.11 (P591, D-1177): each short of a batch has the room its own opening gives it.
describe("shorts with and without a new background", () => {
  it("each is opened anew before its export, while the batch says that it runs; one that failed is opened again by Try again", async () => {
    const phases: (string | undefined)[] = [];
    const stop = useClipStore.subscribe((now, before) => {
      if (now.clipId !== before.clipId) {
        phases.push(batch()?.phase);
      }
    });
    m.exportFails.add(2);
    await clickThrough(beginExport());
    // What an opening goes by to wait for a new token as long as it takes, and an export to count what it could not show.
    expect(phases).toEqual(["running", "running", "running"]);
    expect(m.log.filter((l) => /^(open|start)/.test(l))).toEqual(["open 1", "start 1", "open 2", "start 2", "open 5", "start 5"]);
    m.exportFails.clear();
    m.log.length = 0;
    await clickThrough(retryFailed());
    stop();
    expect(m.log).toEqual(["open 2", "start 2", "delivered 2", "back"]);
  });
});

describe("a failure (D-589, B6 Q7)", () => {
  it("is recorded and the next short starts; Try again exports only the failed ones", async () => {
    m.openFails.add(2);
    m.exportFails.add(5);
    await clickThrough(beginExport());
    expect(batch()).toMatchObject({ phase: "done", done: 1, failed: [2, 5] });
    expect(m.log).toContain("open 5");
    m.openFails.clear();
    m.exportFails.clear();
    m.log.length = 0;
    await clickThrough(retryFailed());
    expect(m.log.filter((l) => l.startsWith("open"))).toEqual(["open 2", "open 5"]);
    expect(batch()).toMatchObject({ phase: "done", done: 2, failed: [], shortIds: [2, 5] });
  });
});

describe("what a batch says (P266, D-589, D-592)", () => {
  it("each export says from_short; each short exported sends short_action exported, with its style and parts", async () => {
    const exporter = await import("./start-export");
    const client = await import("../analytics/client");
    const started = vi.spyOn(exporter, "startExport");
    const tracked = vi.spyOn(client, "track");
    useShortsStore
      .getState()
      .setRows(SOURCE, [
        row(1, { spec: { style: "trivia", ranges: [{}, {}] } as unknown as ShortSpec }),
        row(2, { spec: { style: "hook", ranges: [{}] } as unknown as ShortSpec }),
      ]);
    await clickThrough(beginExport());
    expect(started.mock.calls.map(([, o]) => o?.fromShort)).toEqual([true, true]);
    expect(tracked.mock.calls.map(([event]) => event)).toEqual([
      { name: "short_action", props: { action: "exported", style: "trivia", parts_bucket: "two" } },
      { name: "short_action", props: { action: "exported", style: "hook", parts_bucket: "one" } },
    ]);
  });

  it("a short that failed to export sends no short_action", async () => {
    const client = await import("../analytics/client");
    const tracked = vi.spyOn(client, "track");
    m.exportFails.add(1);
    useShortsStore.getState().setRows(SOURCE, [row(1)]);
    await clickThrough(beginExport());
    expect(tracked.mock.calls.filter(([event]) => event.name === "short_action")).toEqual([]);
  });
});

// --- V6.6b QT22: a batch of "Faster: 720p", with the finished look, for a Creator ---
const flags: Record<string, unknown> = vi.hoisted(() => ({}));
vi.mock("../config/features", async () => {
  const actual = await vi.importActual<typeof import("../config/features")>("../config/features");
  Object.assign(flags, actual.FEATURES, { finished_look: false });
  return { ...actual, FEATURES: flags };
});

describe("\"Faster: 720p\" (V6.6b QT22)", () => {
  afterEach(() => {
    flags.finished_look = false;
  });

  async function fasterIn(folder: boolean): Promise<(boolean | undefined)[]> {
    const exporter = await import("./start-export");
    const started = vi.spyOn(exporter, "startExport");
    m.picker = folder;
    m.folder = folder ? { name: "Shorts" } : null;
    await clickThrough(beginExport(undefined, true));
    return started.mock.calls.map(([, o]) => o?.faster);
  }

  it("with the look, a Creator's batch asks each export at 720p and names each file -720p", async () => {
    flags.finished_look = true;
    expect(await fasterIn(true)).toEqual([true, true, true]);
    expect(m.saved.map((n) => n.replace(/^offcut-\d{8}-\d{4}-/, ""))).toEqual(["1-720p.mp4", "2-720p.mp4", "3-720p.mp4"]);
    expect(batch()).toMatchObject({ phase: "done", done: 3, faster: true });
  });

  it("without the look the choice is not taken: the batch of before", async () => {
    expect(await fasterIn(true)).toEqual([undefined, undefined, undefined]);
    expect(m.saved.map((n) => n.replace(/^offcut-\d{8}-\d{4}-/, ""))).toEqual(["1.mp4", "2.mp4", "3.mp4"]);
    expect(batch()).not.toHaveProperty("faster");
  });

  it("on Free it is not taken: Free is 720p already", async () => {
    flags.finished_look = true;
    m.plan = { plan: "free", freeExportsRemaining: 5 };
    m.serverLeft = 5;
    const exporter = await import("./start-export");
    const started = vi.spyOn(exporter, "startExport");
    await beginExport(undefined, true);
    expect(batch()).not.toHaveProperty("faster");
    await clickThrough(confirmExport());
    expect(started.mock.calls.map(([, o]) => o?.faster)).toEqual([undefined, undefined, undefined]);
  });

  it("Try again keeps the batch's size", async () => {
    flags.finished_look = true;
    m.exportFails.add(5);
    expect(await fasterIn(false)).toEqual([true, true, true]);
    m.exportFails.clear();
    const exporter = await import("./start-export");
    vi.restoreAllMocks();
    const again = vi.spyOn(exporter, "startExport");
    await clickThrough(retryFailed());
    expect(again.mock.calls.map(([, o]) => o?.faster)).toEqual([true]);
    expect(batch()).toMatchObject({ phase: "done", done: 1, faster: true });
  });
});

