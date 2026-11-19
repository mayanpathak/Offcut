// V6.3 (§12.8, D-516, D-541, P236): the review's cut changes. The real update
// queue, history and voice program over fake workers, storage and preview.
// A restore, its undo and its redo build the map again from memory, the scene
// on it with its applied cuts, the program on it; restoring every cut gives
// the identity (P238's case 3); the filler switch; a regenerated plan makes
// the map again; `Level` is assembled on the cut map (the bug P235 found).
// A V5 edit, and a clip off the cuts path, are as V6.2 left them.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, CutKey, EditPlan, EditState, TimeMap, Transcript } from "../gen/domain";
import { canonicalJson } from "../persistence/render-cache-repo";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { usePreviewStore } from "../state/preview-store";
import type { AppliedCut } from "../workers/protocol";
import { restoreAllCuts } from "./dev-faults";
import { removeCut, restoreCut, setFillerCuts, withFillers, withRestores } from "./edit-cuts";
import { replacePlan, sameMoment, update } from "./review-update";
import { redo, undo } from "./undo-redo";
import { holdVoice, programOn } from "./voice-program";

const DURATION = 20_000;
const key = (k: string): CutKey => k;
/** The plan's cuts, each as `buildTimeMap` places it: a lead, two pauses, a filler. */
const LEAD: AppliedCut = { key: key("lead"), kind: "lead", removed: { start: 0, end: 1_000 } } as AppliedCut;
const GAP_A: AppliedCut = { key: key("gap:5000"), kind: "gap", removed: { start: 5_000, end: 6_000 } } as AppliedCut;
const GAP_B: AppliedCut = { key: key("gap:9000"), kind: "gap", removed: { start: 9_000, end: 11_000 } } as AppliedCut;
const FILLER: AppliedCut = { key: key("words:30"), kind: "words", removed: { start: 14_000, end: 14_500 } } as AppliedCut;

/** The map that plays what `applied` did not remove. */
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

type Built = { restores: readonly string[]; fillers: boolean; plan: unknown };
const m = vi.hoisted(() => ({
  built: [] as Built[],
  scenes: [] as { edit: EditState; timeMap: TimeMap; appliedCuts?: unknown[] }[],
  assembled: [] as { call: string; voice: string; marker: number; timeMap: TimeMap }[],
  swapped: [] as Float32Array[],
  scrubbed: [] as number[],
  sceneFails: false,
  reads: 0,
}));

vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../persistence/opfs", () => ({
  // Each stored voice is marked: out48 1, lvl48 2, prog48 3.
  readAudio: () => {
    m.reads += 1;
    return Promise.resolve(new Float32Array(8).fill(1));
  },
  readLevel: () => Promise.resolve(new Float32Array(8).fill(2)),
  readProgram: () => Promise.resolve(new Float32Array(8).fill(3)),
  OpfsError: class OpfsError extends Error {
    kind = "io";
  },
}));
vi.mock("./control-preview", () => ({
  pause: () => Promise.resolve(),
  play: () => Promise.resolve(),
  swapAudio: (prog48: Float32Array) => {
    m.swapped.push(prog48);
  },
  scrub: (ms: number) => {
    m.scrubbed.push(ms);
    return Promise.resolve();
  },
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  const program = (call: string) => (p: { voice?: string; voice48?: Float32Array; out48?: Float32Array; timeMap: TimeMap }) => {
    m.assembled.push({ call, voice: p.voice ?? "clean", marker: (p.voice48 ?? p.out48)?.[0] ?? 0, timeMap: p.timeMap });
    return Promise.resolve({ prog48: new Float32Array(4).fill(m.assembled.length), loudness: -14 });
  };
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        buildTimeMap: (p: { restores: string[]; fillers: boolean; plan: unknown }) => {
          m.built.push({ restores: p.restores, fillers: p.fillers, plan: p.plan });
          const applied = [LEAD, GAP_A, GAP_B, ...(p.fillers ? [FILLER] : [])].filter((c) => !p.restores.includes(c.key));
          return Promise.resolve({ timeMap: mapOf(applied), applied, unplaced: [] });
        },
        setScene: (p: { edit: EditState; timeMap: TimeMap; appliedCuts?: unknown[] }) => {
          if (m.sceneFails) {
            return Promise.reject(new rpc.WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false }));
          }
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
const CUT_MAP = mapOf([LEAD, GAP_A, GAP_B]);
const clip = () => clipStore.useClipStore.getState();
const lastScene = () => m.scenes[m.scenes.length - 1];

/** A ready clip on the cuts path, its map with the lead and the two pauses cut; `cuts: false` is off the path. */
function ready(o: { cuts?: boolean; edit?: Partial<EditState> } = {}): void {
  const initial = clipStore.useClipStore.getInitialState();
  clipStore.useClipStore.setState(
    {
      ...initial,
      status: "ready",
      clipId: CLIP,
      clipInfo: { duration: DURATION } as unknown as ClipInfo,
      transcript: { words: [], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript,
      plan: PLAN,
      timeMap: o.cuts === false ? mapOf([]) : CUT_MAP,
      prog48: new Float32Array(4),
      edit: { ...initial.edit, ...o.edit },
      ...(o.cuts !== false && { cuts: { silence: SILENCE, applied: [LEAD, GAP_A, GAP_B] } }),
    },
    true,
  );
}

beforeEach(() => {
  m.built.length = 0;
  m.scenes.length = 0;
  m.assembled.length = 0;
  m.swapped.length = 0;
  m.scrubbed.length = 0;
  m.sceneFails = false;
  m.reads = 0;
  history.clear();
  usePreviewStore.setState({ position: undefined });
});

afterEach(() => {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("the edit's cut fields (D-541)", () => {
  it("restores are sorted (a < b), each once", () => {
    const edit = withRestores(clipStore.useClipStore.getInitialState().edit, [key("lead"), key("gap:9000"), key("gap:5000"), key("lead")]);
    expect(edit.cut_restores).toEqual(["gap:5000", "gap:9000", "lead"]);
  });

  it("an empty set and a switch off are left out of the edit", () => {
    const edit = withFillers(withRestores({ ...clipStore.useClipStore.getInitialState().edit, cut_restores: [key("lead")], filler_cuts: true }, []), false);
    expect(edit).not.toHaveProperty("cut_restores");
    expect(edit).not.toHaveProperty("filler_cuts");
    expect(withFillers(edit, true).filler_cuts).toBe(true);
  });

  it("a V5 edit stays byte for byte what it was, so it hashes and caches as before", () => {
    const v5 = clipStore.useClipStore.getInitialState().edit;
    const same = withFillers(withRestores(v5, []), false);
    expect(same).toEqual(v5);
    expect(canonicalJson(same)).toBe(canonicalJson(v5));
    expect(Object.keys(same).sort()).toEqual(Object.keys(v5).sort());
  });
});

describe("restoring a cut (D-516)", () => {
  it("builds the map again from memory, the scene on it, the program on it; one step of the history", async () => {
    ready();
    await restoreCut(key("gap:9000"));
    expect(m.built).toEqual([{ restores: ["gap:9000"], fillers: false, plan: PLAN }]);
    const map = mapOf([LEAD, GAP_A]);
    expect(lastScene()?.timeMap).toEqual(map);
    expect(lastScene()?.appliedCuts).toEqual([LEAD, GAP_A]);
    expect(clip().timeMap).toEqual(map);
    expect(clip().cuts?.applied).toEqual([LEAD, GAP_A]);
    expect(clip().cuts?.silence).toBe(SILENCE);
    // The clean voice (out48, marker 1) spliced on the new map; swapped into the preview.
    expect(m.assembled).toEqual([{ call: "assembleCuts", voice: "clean", marker: 1, timeMap: map }]);
    expect(m.swapped).toHaveLength(1);
    expect(clip().prog48).toBe(m.swapped[0]);
    expect(clip().edit.cut_restores).toEqual(["gap:9000"]);
    expect(history.useHistoryStore.getState().past).toHaveLength(1);
  });

  it("a key already restored, or a cut not restored, changes nothing", async () => {
    ready({ edit: { cut_restores: [key("lead")] } });
    await restoreCut(key("lead"));
    await removeCut(key("gap:5000"));
    await setFillerCuts(false);
    expect(m.built).toEqual([]);
    expect(history.useHistoryStore.getState().past).toHaveLength(0);
  });

  it("undo and redo take the restore back and forth, the map with it", async () => {
    ready();
    await restoreCut(key("gap:5000"));
    await undo();
    expect(clip().edit).not.toHaveProperty("cut_restores");
    expect(clip().timeMap).toEqual(CUT_MAP);
    expect(clip().cuts?.applied).toEqual([LEAD, GAP_A, GAP_B]);
    await redo();
    expect(clip().edit.cut_restores).toEqual(["gap:5000"]);
    expect(clip().timeMap).toEqual(mapOf([LEAD, GAP_B]));
    expect(m.built.map((b) => b.restores)).toEqual([["gap:5000"], [], ["gap:5000"]]);
    expect(m.assembled.map((a) => a.call)).toEqual(["assembleCuts", "assembleCuts", "assembleCuts"]);
  });

  it("removeCut cuts a restored key again", async () => {
    ready({ edit: { cut_restores: [key("gap:5000"), key("lead")] } });
    await removeCut(key("lead"));
    expect(clip().edit.cut_restores).toEqual(["gap:5000"]);
    expect(m.built[0]?.restores).toEqual(["gap:5000"]);
  });

  it("a paused preview stays on the same moment of the recording", async () => {
    ready();
    // 6.0 s of the program on CUT_MAP is 6.0 + 1.0 (the lead) + 1.0 (the pause at 5-6 s) = 8.0 s of the recording.
    usePreviewStore.setState({ position: 6_000 as never });
    await restoreCut(key("lead"));
    // With the lead kept, 8.0 s of the recording plays at 8.0 - 1.0 (the pause at 5-6 s) = 7.0 s.
    expect(m.scrubbed).toEqual([7_000]);
  });

  it("a scene that fails leaves the clip on its map and edit", async () => {
    ready();
    m.sceneFails = true;
    await restoreCut(key("lead"));
    expect(clip().edit).not.toHaveProperty("cut_restores");
    expect(clip().timeMap).toEqual(CUT_MAP);
    expect(m.assembled).toEqual([]);
    expect(m.swapped).toEqual([]);
  });
});

describe("the voice held in memory (P236a, CP2b-3)", () => {
  it("restores read the stored voice once; each gets a copy of its own", async () => {
    // Another clip's voice replaces whatever this clip held.
    holdVoice("other" as unknown as typeof CLIP, "clean", new Float32Array(8).fill(9));
    ready();
    await restoreCut(key("lead"));
    await restoreCut(key("gap:5000"));
    await undo();
    expect(m.reads).toBe(1);
    expect(m.assembled.map((a) => a.marker)).toEqual([1, 1, 1]);
  });

  it("a voice the pipeline held is read from memory, not storage", async () => {
    ready();
    holdVoice(CLIP, "clean", new Float32Array(8).fill(1));
    await restoreCut(key("lead"));
    expect(m.reads).toBe(0);
  });
});

describe("restoring every cut (P238's case 3)", () => {
  it("gives the identity map, and the program `assemble` makes on it, as V6.2", async () => {
    ready();
    await restoreAllCuts();
    expect(clip().edit.cut_restores).toEqual(["gap:5000", "gap:9000", "lead"]);
    expect(clip().timeMap).toEqual({ segments: [{ kind: "source", src: { start: 0, end: DURATION } }] });
    expect(clip().cuts?.applied).toEqual([]);
    expect(lastScene()?.appliedCuts).toEqual([]);
    expect(m.assembled).toEqual([{ call: "assemble", voice: "clean", marker: 1, timeMap: clip().timeMap }]);
  });
});

describe("the filler switch (D-519)", () => {
  it("on applies the plan's words cuts; off leaves the field out again", async () => {
    ready();
    await setFillerCuts(true);
    expect(clip().edit.filler_cuts).toBe(true);
    expect(clip().cuts?.applied).toContainEqual(FILLER);
    await setFillerCuts(false);
    expect(clip().edit).not.toHaveProperty("filler_cuts");
    expect(m.built.map((b) => b.fillers)).toEqual([true, false]);
    expect(clip().timeMap).toEqual(CUT_MAP);
  });
});

describe("a regenerated plan (F-11)", () => {
  it("makes the map again with the new plan's cuts", async () => {
    ready({ edit: { cut_restores: [key("lead")] } });
    const next = { items: [], cuts: [{ kind: "gap" }] } as unknown as EditPlan;
    expect(await replacePlan(next)).toBe(true);
    expect(m.built).toEqual([{ restores: ["lead"], fillers: false, plan: next }]);
    expect(clip().plan).toBe(next);
    expect(clip().timeMap).toEqual(mapOf([GAP_A, GAP_B]));
    expect(lastScene()?.appliedCuts).toEqual([GAP_A, GAP_B]);
    // Not a step of the history: the edit did not change.
    expect(history.useHistoryStore.getState().past).toHaveLength(0);
  });
});

describe("Level on the cuts path (the bug P235 found)", () => {
  it("is spliced on the cut map by assembleCuts, from lvl48", async () => {
    ready({ edit: { enhance: { voice: "level", motion: true } } });
    await restoreCut(key("lead"));
    expect(m.assembled).toEqual([{ call: "assembleCuts", voice: "level", marker: 2, timeMap: mapOf([GAP_A, GAP_B]) }]);
  });

  it("programOn: Level on a cut map takes assembleCuts; on the identity, assembleVoice; off the path, V6.2's", async () => {
    await programOn(CLIP, "level", CUT_MAP, [LEAD, GAP_A, GAP_B]);
    await programOn(CLIP, "level", mapOf([]), []);
    await programOn(CLIP, "level", mapOf([]));
    const clean = await programOn(CLIP, "clean", mapOf([]));
    expect(m.assembled.map((a) => [a.call, a.voice, a.marker])).toEqual([
      ["assembleCuts", "level", 2],
      ["assembleVoice", "level", 2],
      ["assembleVoice", "level", 2],
    ]);
    // Clean off the path is prog48.f32, read as V6.2 read it.
    expect(clean[0]).toBe(3);
  });
});

describe("off the cuts path (V6.2)", () => {
  it("a change builds no map and sends the scene no applied cuts", async () => {
    ready({ cuts: false });
    await update((edit) => ({ ...edit, style: "bold" }), "scene", "style");
    expect(m.built).toEqual([]);
    expect(lastScene()).not.toHaveProperty("appliedCuts");
    expect(m.assembled).toEqual([]);
    expect(m.scrubbed).toEqual([]);
  });
});

describe("sameMoment", () => {
  const before = mapOf([LEAD, GAP_A]);
  it("keeps a kept moment of the recording", () => {
    // 2.0 s of `before` is 3.0 s of the recording; with nothing cut, 3.0 s.
    expect(sameMoment(before, mapOf([]), 2_000)).toBe(3_000);
    expect(sameMoment(mapOf([]), before, 3_000)).toBe(2_000);
  });
  it("puts a removed moment at the join after it, and the end at the end", () => {
    expect(sameMoment(mapOf([]), before, 5_500)).toBe(4_000);
    expect(sameMoment(mapOf([]), before, DURATION)).toBe(DURATION - 2_000);
  });
});
