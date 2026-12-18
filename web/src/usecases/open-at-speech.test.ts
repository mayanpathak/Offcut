// V6.7 part T (P358, F8a of 14 December; v6.7implementation §13, DC-39): a short with the look
// opens within 150 ms of its first word (`with_open_at_speech`, offcut-plan). The page asks it
// with `buildTimeMap`'s `openAtSpeech`, only with `finished_look`, for a short, and not for a clip
// the identity hook starts as catalog 2 (`openAtSpeechOf`). Here: the rule itself, and the map
// built again after an edit (`review-update.ts`, the real update queue over fake workers, as
// edit-parts.test.ts) asks it for a short and not for a clip. `pipeline-cuts.test.ts` holds the
// pipeline's two calls.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Assembly, ClipInfo, EditPlan, TimeMap, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { openAtSpeechOf, setCatalog2 } from "../state/plan-store";
import { usePreviewStore } from "../state/preview-store";
import type { AppliedCut } from "../workers/protocol";

const DURATION = 18_000;
const ASSEMBLY = {
  source_duration: 600_000,
  parts: [
    { src: { start: 10_000, end: 16_000 }, role: "hook" },
    { src: { start: 100_000, end: 112_000 }, role: "body" },
  ],
} as unknown as Assembly;
const GAP = { key: "gap:3", kind: "gap", removed: { start: 3_000, end: 3_500 } } as unknown as AppliedCut;
const MAP = {
  segments: [
    { kind: "source", src: { start: 0, end: 3_000 } },
    { kind: "source", src: { start: 3_500, end: DURATION } },
  ],
} as unknown as TimeMap;

const m = vi.hoisted(() => ({
  flags: { finished_look: true, cuts: true },
  built: [] as Record<string, unknown>[],
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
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
  const program = () => Promise.resolve({ prog48: new Float32Array(4), loudness: -14 });
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        buildTimeMap: (p: Record<string, unknown>) => {
          m.built.push(p);
          return Promise.resolve({ timeMap: MAP, applied: [], unplaced: [] });
        },
        setScene: () => Promise.resolve({ dropped: [], chunks: [] }),
      },
      audio: { assemble: program, assembleVoice: program, assembleCuts: program },
    },
  };
});

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;

/** The look's defaults, as every new clip's edit has them on a build with the flag. */
const LOOK = { progress_bar: false, reveal: true, glass: false };

/** A ready clip on the cuts path with one pause cut; a short when `short`; its edit with the look when `looked`. */
function ready(short: boolean, looked = true): void {
  const initial = clipStore.useClipStore.getInitialState();
  clipStore.useClipStore.setState(
    {
      ...initial,
      status: "ready",
      clipId: CLIP,
      clipInfo: { duration: DURATION } as unknown as ClipInfo,
      transcript: { words: [], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript,
      plan: { items: [], cuts: [] } as unknown as EditPlan,
      timeMap: MAP,
      prog48: new Float32Array(4),
      edit: looked ? { ...initial.edit, look: LOOK } : initial.edit,
      cuts: { silence: new Float32Array([-60, -20]), applied: [GAP], ...(short && { assembly: ASSEMBLY }) },
    },
    true,
  );
}

beforeEach(() => {
  m.built.length = 0;
  Object.assign(m.flags, { finished_look: true });
  setCatalog2(false);
  history.clear();
  usePreviewStore.setState({ position: undefined });
});

afterEach(() => {
  setCatalog2(false);
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("openAtSpeechOf (P358, F8a)", () => {
  it("asks the open for a short with the look, and nothing in any other case", () => {
    expect(openAtSpeechOf(true, true)).toEqual({ openAtSpeech: true });
    expect(openAtSpeechOf(false, true)).toEqual({});
    expect(openAtSpeechOf(true, false)).toEqual({});
    setCatalog2(true);
    expect(openAtSpeechOf(true, true)).toEqual({});
  });
});

describe("the map built again after an edit (review-update.ts)", () => {
  it("a short with the look asks the open; a clip does not; without the look neither does a short", async () => {
    const { restoreCut } = await import("./edit-cuts");
    ready(true);
    await restoreCut("gap:3");
    expect(m.built).toHaveLength(1);
    expect(m.built[0]).toMatchObject({ openAtSpeech: true });

    m.built.length = 0;
    ready(false);
    await restoreCut("gap:3");
    expect(m.built).toHaveLength(1);
    expect(m.built[0]).not.toHaveProperty("openAtSpeech");

    m.built.length = 0;
    Object.assign(m.flags, { finished_look: false });
    ready(true);
    await restoreCut("gap:3");
    expect(m.built).toHaveLength(1);
    expect(m.built[0]).not.toHaveProperty("openAtSpeech");
  });

  it("a short whose edit has no look (V6.5.1's own records) is built as before, with the flag on (P362b)", async () => {
    const { restoreCut } = await import("./edit-cuts");
    ready(true, false);
    await restoreCut("gap:3");
    expect(m.built).toHaveLength(1);
    expect(m.built[0]).not.toHaveProperty("openAtSpeech");
  });
});
