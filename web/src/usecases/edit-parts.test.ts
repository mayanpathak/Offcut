// V6.4 (D-587, F-10, P264): removing and restoring a short's part. The real
// update queue, history and voice program over fake workers, storage and
// preview (as edit-cuts.test.ts). A removal builds the map again with the
// removed parts, the scene on it with the part among its applied cuts, the
// program on it; undo and redo; a restore; the last part kept stays; an edit
// without a removal is byte for byte what it was; a dropped clip has no parts.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Assembly, ClipInfo, CutKey, EditPlan, EditState, TimeMap, Transcript } from "../gen/domain";
import { canonicalJson } from "../persistence/render-cache-repo";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { usePreviewStore } from "../state/preview-store";
import type { AppliedCut, RemovedParts } from "../workers/protocol";
import { canRemovePart, removePart, restorePart, withPartRemovals } from "./edit-parts";
import { redo, undo } from "./undo-redo";

const DURATION = 18_000;
const key = (k: string): CutKey => k;
/** Three parts of 6 s each, joined at 6,000 and 12,000. */
const ASSEMBLY = {
  source_duration: 600_000,
  parts: [
    { src: { start: 10_000, end: 16_000 }, role: "hook" },
    { src: { start: 100_000, end: 106_000 }, role: "body" },
    { src: { start: 300_000, end: 306_000 }, role: "payoff" },
  ],
} as unknown as Assembly;
const GAP: AppliedCut = { key: key("gap:3"), kind: "gap", removed: { start: 3_000, end: 3_500 } } as AppliedCut;
/** Part `n` as `buildTimeMap` applies it: its span less a little at each join. */
const PART = (n: number): AppliedCut =>
  ({ key: key(`part:${String(n)}`), kind: "part", removed: { start: n * 6_000 + (n === 0 ? 0 : 40), end: n * 6_000 + 5_960 } }) as AppliedCut;

function mapOf(applied: readonly AppliedCut[]): TimeMap {
  const segments: { kind: "source"; src: { start: number; end: number } }[] = [];
  let at = 0;
  for (const cut of [...applied].sort((a, b) => a.removed.start - b.removed.start)) {
    if (cut.removed.start > at) {
      segments.push({ kind: "source", src: { start: at, end: cut.removed.start } });
    }
    at = cut.removed.end;
  }
  segments.push({ kind: "source", src: { start: at, end: DURATION } });
  return { segments } as unknown as TimeMap;
}

const m = vi.hoisted(() => ({
  built: [] as { removedParts?: RemovedParts }[],
  scenes: [] as { edit: EditState; timeMap: TimeMap; appliedCuts?: unknown[] }[],
  assembled: [] as { call: string; timeMap: TimeMap }[],
}));

vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/opfs", () => ({
  readAudio: () => Promise.resolve(new Float32Array(8).fill(1)),
  readLevel: () => Promise.resolve(new Float32Array(8).fill(2)),
  readProgram: () => Promise.resolve(new Float32Array(8).fill(3)),
  OpfsError: class OpfsError extends Error {
    kind = "io";
  },
}));
vi.mock("./control-preview", () => ({
  pause: () => Promise.resolve(),
  play: () => Promise.resolve(),
  swapAudio: () => undefined,
  scrub: () => Promise.resolve(),
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  const program = (call: string) => (p: { timeMap: TimeMap }) => {
    m.assembled.push({ call, timeMap: p.timeMap });
    return Promise.resolve({ prog48: new Float32Array(4).fill(m.assembled.length), loudness: -14 });
  };
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        buildTimeMap: (p: { removedParts?: RemovedParts }) => {
          m.built.push(p.removedParts === undefined ? {} : { removedParts: p.removedParts });
          const applied = [GAP, ...(p.removedParts?.parts ?? []).map(PART)].sort((a, b) => a.removed.start - b.removed.start);
          return Promise.resolve({ timeMap: mapOf(applied), applied, unplaced: [] });
        },
        setScene: (p: { edit: EditState; timeMap: TimeMap; appliedCuts?: unknown[] }) => {
          m.scenes.push(p);
          return Promise.resolve({ dropped: [], chunks: [] });
        },
      },
      audio: {
        assemble: program("assemble"),
        assembleVoice: program("assembleVoice"),
        assembleCuts: program("assembleCuts"),
      },
    },
  };
});

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const PLAN = { items: [], cuts: [] } as unknown as EditPlan;
const SILENCE = new Float32Array([-60, -20]);
const clip = () => clipStore.useClipStore.getState();
const lastScene = () => m.scenes[m.scenes.length - 1];

/** A ready short on the cuts path with one pause cut; `short: false` is a dropped clip; `parts` its parts. */
function ready(o: { short?: boolean; edit?: Partial<EditState>; parts?: 2 | 3 } = {}): void {
  const initial = clipStore.useClipStore.getInitialState();
  const assembly = o.parts === 2 ? ({ ...ASSEMBLY, parts: ASSEMBLY.parts.slice(0, 2) }) : ASSEMBLY;
  clipStore.useClipStore.setState(
    {
      ...initial,
      status: "ready",
      clipId: CLIP,
      clipInfo: { duration: DURATION } as unknown as ClipInfo,
      transcript: { words: [], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript,
      plan: PLAN,
      timeMap: mapOf([GAP]),
      prog48: new Float32Array(4),
      edit: { ...initial.edit, ...o.edit },
      cuts: { silence: SILENCE, applied: [GAP], ...(o.short !== false && { assembly }) },
    },
    true,
  );
}

beforeEach(() => {
  m.built.length = 0;
  m.scenes.length = 0;
  m.assembled.length = 0;
  history.clear();
  usePreviewStore.setState({ position: undefined });
});

afterEach(() => {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("the edit's part_removals (D-587)", () => {
  it("is sorted, each once, and left out while empty", () => {
    const v5 = clipStore.useClipStore.getInitialState().edit;
    expect(withPartRemovals(v5, [2, 0, 2]).part_removals).toEqual([0, 2]);
    expect(withPartRemovals({ ...v5, part_removals: [1] }, [])).not.toHaveProperty("part_removals");
  });

  it("an edit without a removal stays byte for byte what it was, so it hashes and caches as before", () => {
    const v5 = clipStore.useClipStore.getInitialState().edit;
    const same = withPartRemovals(v5, []);
    expect(same).toEqual(v5);
    expect(canonicalJson(same)).toBe(canonicalJson(v5));
    const v63 = { ...v5, cut_restores: [key("gap:3")], filler_cuts: true } as EditState;
    expect(canonicalJson(withPartRemovals(v63, []))).toBe(canonicalJson(v63));
  });
});

describe("removing a part (D-587, D-516)", () => {
  it("builds the map again with the part removed, the scene and the program on it; one step of the history", async () => {
    ready();
    await removePart(1);
    expect(m.built).toEqual([{ removedParts: { assembly: ASSEMBLY, parts: [1] } }]);
    const map = mapOf([GAP, PART(1)]);
    expect(lastScene()?.timeMap).toEqual(map);
    expect(lastScene()?.appliedCuts).toEqual([GAP, PART(1)]);
    expect(lastScene()?.edit.part_removals).toEqual([1]);
    expect(clip().timeMap).toEqual(map);
    expect(clip().cuts?.applied).toEqual([GAP, PART(1)]);
    // The short's assembly and silence stay with the cuts.
    expect(clip().cuts?.assembly).toBe(ASSEMBLY);
    expect(clip().cuts?.silence).toBe(SILENCE);
    expect(m.assembled).toEqual([{ call: "assembleCuts", timeMap: map }]);
    expect(clip().edit.part_removals).toEqual([1]);
    expect(history.useHistoryStore.getState().past).toHaveLength(1);
  });

  it("undo puts the part back and redo removes it again, each building the map again", async () => {
    ready();
    await removePart(1);
    await undo();
    expect(clip().edit).not.toHaveProperty("part_removals");
    expect(m.built.at(-1)).toEqual({});
    expect(clip().timeMap).toEqual(mapOf([GAP]));
    await redo();
    expect(clip().edit.part_removals).toEqual([1]);
    expect(m.built.at(-1)).toEqual({ removedParts: { assembly: ASSEMBLY, parts: [1] } });
    expect(clip().timeMap).toEqual(mapOf([GAP, PART(1)]));
  });

  it("a second part joins the first, and restoring one keeps the other", async () => {
    ready();
    await removePart(2);
    await removePart(0);
    expect(clip().edit.part_removals).toEqual([0, 2]);
    expect(m.built.at(-1)).toEqual({ removedParts: { assembly: ASSEMBLY, parts: [0, 2] } });
    await restorePart(2);
    expect(clip().edit.part_removals).toEqual([0]);
    expect(m.built.at(-1)).toEqual({ removedParts: { assembly: ASSEMBLY, parts: [0] } });
    await restorePart(0);
    expect(clip().edit).not.toHaveProperty("part_removals");
    expect(m.built.at(-1)).toEqual({});
    expect(history.useHistoryStore.getState().past).toHaveLength(4);
  });

  it("a short keeps at least one part: the last one kept cannot be removed", async () => {
    ready({ parts: 2 });
    expect(canRemovePart(0)).toBe(true);
    await removePart(0);
    expect(canRemovePart(1)).toBe(false);
    await removePart(1);
    expect(clip().edit.part_removals).toEqual([0]);
    expect(m.built).toHaveLength(1);
  });

  it("a part already removed, a part not removed, an unknown part and a dropped clip change nothing", async () => {
    ready({ edit: { part_removals: [1] } });
    await removePart(1);
    await restorePart(0);
    await removePart(7);
    await removePart(-1);
    expect(m.built).toHaveLength(0);
    ready({ short: false });
    expect(canRemovePart(0)).toBe(false);
    await removePart(0);
    expect(m.built).toHaveLength(0);
    expect(history.useHistoryStore.getState().past).toHaveLength(0);
  });

  it("a cut change on a short keeps its removed parts in the map", async () => {
    ready({ edit: { part_removals: [1] } });
    const { restoreCut } = await import("./edit-cuts");
    await restoreCut(key("gap:3"));
    expect(m.built).toEqual([{ removedParts: { assembly: ASSEMBLY, parts: [1] } }]);
  });
});

describe("what removing a part sends (P266, D-592)", () => {
  it("short_action part_deleted, with the open short's style and parts; restoring sends nothing", async () => {
    const { useShortsStore } = await import("../state/shorts-store");
    const client = await import("../analytics/client");
    const tracked = vi.spyOn(client, "track");
    const row = { sourceId: "s1", shortId: 4, clipId: "short-4", state: "ready", kept: false, deleted: false, spec: { style: "explainer", ranges: [{}, {}, {}] } };
    useShortsStore.getState().setRows(row.sourceId as never, [row as never]);
    useShortsStore.getState().setOpen(4);
    ready();
    await removePart(1);
    await restorePart(1);
    expect(tracked.mock.calls.map(([event]) => event)).toEqual([
      { name: "short_action", props: { action: "part_deleted", style: "explainer", parts_bucket: "three" } },
    ]);
    // A part that cannot be removed (the last one kept, or one removed already) sends nothing.
    tracked.mockClear();
    await removePart(9);
    expect(tracked).not.toHaveBeenCalled();
    useShortsStore.getState().clear();
    tracked.mockRestore();
  });
});
