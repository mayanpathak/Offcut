// V6.6b (P316, F-1, D-685): the end card's switch. The real update queue,
// history and voice program over fake workers, storage and preview (as
// edit-parts.test.ts). A plan that holds an end card sends the edit's item
// switches with `buildTimeMap`; switching the card off builds the map again
// without its hold (the 2.5 s go), the scene and the program on it, one step
// of the history; undo brings the hold back (the duration returns) and redo
// takes it away again. Another item's switch builds no map, and a plan
// without an end card sends no switches.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, EditPlan, EditState, EventId, TimeMap, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { endCardOf, endCardSwitched } from "../state/plan-store";
import { usePreviewStore } from "../state/preview-store";
import type { AppliedCut } from "../workers/protocol";
import { toggleEvent } from "./toggle-event";
import { redo, undo } from "./undo-redo";

const DURATION = 18_000;
/** `END_CARD_DUR` (`offcut-plan::config`). */
const HOLD = 2_500;
const GAP = { key: "gap:3", kind: "gap", removed: { start: 3_000, end: 3_500 } } as unknown as AppliedCut;

/** The map `buildTimeMap` answers: the gap cut, then the end card's hold when `held`. */
function mapOf(held: boolean): TimeMap {
  const segments: unknown[] = [
    { kind: "source", src: { start: 0, end: 3_000 } },
    { kind: "source", src: { start: 3_500, end: DURATION } },
  ];
  if (held) {
    segments.push({ kind: "hold", at: DURATION - 1, dur: HOLD });
  }
  return { segments } as unknown as TimeMap;
}

const m = vi.hoisted(() => ({
  built: [] as { eventOverrides?: Record<string, boolean> }[],
  scenes: [] as { edit: EditState; timeMap: TimeMap }[],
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
        // As the worker answers (`cuts_api.rs`): held while the plan's end card is shown.
        buildTimeMap: (p: { plan: EditPlan; eventOverrides?: Record<string, boolean> }) => {
          m.built.push(p.eventOverrides === undefined ? {} : { eventOverrides: p.eventOverrides });
          const card = p.plan.items.find((item) => item.kind === "end_card");
          const held = card !== undefined && p.eventOverrides?.[card.id] !== false;
          return Promise.resolve({ timeMap: mapOf(held), applied: [GAP], unplaced: [] });
        },
        setScene: (p: { edit: EditState; timeMap: TimeMap }) => {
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

const item = (id: string, kind: string) => ({ id, kind, anchors: { start: 0, end: 1 }, params: {}, confidence: null });
/** A model's plan with an emphasis item ("3") and, when `card`, an end card ("9"). */
function planOf(card: boolean): EditPlan {
  const items = [item("3", "emphasis"), ...(card ? [item("9", "end_card")] : [])];
  return { items, cuts: [] } as unknown as EditPlan;
}

/** The id of the item of `kind`, as the plan has it. */
function idOf(kind: string): EventId {
  const found = planOf(true).items.find((candidate) => candidate.kind === kind);
  if (found === undefined) {
    throw new Error(`no ${kind}`);
  }
  return found.id;
}
const CARD = idOf("end_card");
const OTHER = idOf("emphasis");

/** How long the clip's program plays. */
function length(): number {
  const { timeMap } = clipStore.useClipStore.getState();
  if (timeMap === undefined) {
    throw new Error("no map");
  }
  return clipStore.programLength(timeMap);
}

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const clip = () => clipStore.useClipStore.getState();
const lastScene = () => m.scenes[m.scenes.length - 1];

/** A ready clip on the cuts path whose plan holds an end card (`card`), shown: its map ends in the hold. */
function ready(card = true): void {
  const initial = clipStore.useClipStore.getInitialState();
  clipStore.useClipStore.setState(
    {
      ...initial,
      status: "ready",
      clipId: CLIP,
      clipInfo: { duration: DURATION } as unknown as ClipInfo,
      transcript: { words: [], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript,
      plan: planOf(card),
      timeMap: mapOf(card),
      prog48: new Float32Array(4),
      edit: initial.edit,
      cuts: { silence: new Float32Array([-60, -20]), applied: [GAP] },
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

describe("the end card's switch (D-685)", () => {
  it("sends the item switches only for a plan that holds an end card, and reads a switch of the card alone", () => {
    const edit = clipStore.useClipStore.getInitialState().edit;
    const off: EditState = { ...edit, event_overrides: { [CARD]: false } };
    expect(endCardOf(planOf(true), off)).toEqual({ eventOverrides: { [CARD]: false } });
    expect(endCardOf(planOf(false), off)).toEqual({});
    expect(endCardSwitched(planOf(true), edit, off)).toBe(true);
    expect(endCardSwitched(planOf(true), off, edit)).toBe(true);
    // Switched on in so many words is shown, as absent is.
    expect(endCardSwitched(planOf(true), edit, { ...edit, event_overrides: { [CARD]: true } })).toBe(false);
    expect(endCardSwitched(planOf(true), edit, { ...edit, event_overrides: { [OTHER]: false } })).toBe(false);
    expect(endCardSwitched(planOf(false), edit, off)).toBe(false);
  });

  it("off builds the map again without its hold, the scene and the program on it; one step of the history", async () => {
    ready();
    expect(length()).toBe(DURATION - 500 + HOLD);
    await toggleEvent(CARD, false);
    expect(m.built).toEqual([{ eventOverrides: { [CARD]: false } }]);
    expect(clip().timeMap).toEqual(mapOf(false));
    expect(length()).toBe(DURATION - 500);
    expect(lastScene()?.timeMap).toEqual(mapOf(false));
    expect(lastScene()?.edit.event_overrides).toEqual({ [CARD]: false });
    expect(m.assembled).toEqual([{ call: "assembleCuts", timeMap: mapOf(false) }]);
    expect(history.useHistoryStore.getState().past).toHaveLength(1);
  });

  it("undo brings the hold back, the duration with it, and redo takes it away again", async () => {
    ready();
    await toggleEvent(CARD, false);
    await undo();
    expect(clip().edit.event_overrides).toEqual({});
    expect(m.built.at(-1)).toEqual({ eventOverrides: {} });
    expect(clip().timeMap).toEqual(mapOf(true));
    expect(length()).toBe(DURATION - 500 + HOLD);
    expect(m.assembled.at(-1)).toEqual({ call: "assembleCuts", timeMap: mapOf(true) });
    await redo();
    expect(m.built.at(-1)).toEqual({ eventOverrides: { [CARD]: false } });
    expect(clip().timeMap).toEqual(mapOf(false));
    // Switched on again from the list: the same hold.
    await toggleEvent(CARD, true);
    expect(clip().timeMap).toEqual(mapOf(true));
  });

  it("another item's switch builds no map and keeps the hold, and a plan without an end card is as it was", async () => {
    ready();
    await toggleEvent(OTHER, false);
    expect(m.built).toEqual([]);
    expect(clip().timeMap).toEqual(mapOf(true));
    expect(m.assembled).toEqual([]);
    ready(false);
    await toggleEvent(OTHER, false);
    expect(m.built).toEqual([]);
    expect(clip().timeMap).toEqual(mapOf(false));
  });
});
