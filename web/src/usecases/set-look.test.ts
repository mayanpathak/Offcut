// V6.6b (v6.6bimplementation F-2, D-673, §13; P313): the Style tab's switch
// "Progress bar". The real update queue, history and prefs over a `meta` held
// in memory; a fake render worker. A switch is one step of the history and
// builds the scene with the bar; it is remembered once shown; an undo is not
// a switch; "Back to recommended" forgets it; with the flag off nothing is
// switched, read or forgotten.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, EditPlan, EditState, Look, Prosody, TimeMap, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { resetLook, setProgressBar } from "./set-look";
import { redo, undo } from "./undo-redo";

type Fakes = {
  flags: { finished_look: boolean; motion: boolean };
  meta: Map<string, unknown>;
  scenes: EditState[];
  failScene: boolean;
};
const m = vi.hoisted(
  (): Fakes => ({
    flags: { finished_look: true, motion: true },
    meta: new Map(),
    scenes: [],
    failScene: false,
  }),
);

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/db", () => ({
  metaGet: (key: string) => Promise.resolve(m.meta.get(key)),
  metaSet: (key: string, value: unknown) => {
    m.meta.set(key, value);
    return Promise.resolve();
  },
  metaDelete: (key: string) => {
    m.meta.delete(key);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/edits-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("./control-preview", () => ({
  pause: () => Promise.resolve(),
  play: () => Promise.resolve(),
  swapAudio: () => undefined,
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        setScene: (params: { edit: EditState }) => {
          if (m.failScene) {
            return Promise.reject(new rpc.WorkerCallError({ code: "E_INTERNAL", stage: "detect_scene", retryable: false }));
          }
          m.scenes.push(params.edit);
          return Promise.resolve({ dropped: [], chunks: [] });
        },
      },
    },
  };
});

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
/** `Look::defaults(false)`: what a new clip on a build with the flag starts with. */
const START: Look = { progress_bar: false, reveal: true, glass: false };

/** A ready clip that started on `look`. */
function ready(look: Look = START): void {
  clipStore.useClipStore.setState(
    {
      ...clipStore.useClipStore.getInitialState(),
      status: "ready",
      clipId: CLIP,
      clipInfo: { duration: 1_000 } as unknown as ClipInfo,
      transcript: { words: [], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript,
      prosody: { per_word: [] } as unknown as Prosody,
      plan: { source: { kind: "rules" }, items: [] } as unknown as EditPlan,
      timeMap: { segments: [] } as unknown as TimeMap,
      prog48: new Float32Array(4).fill(1),
      edit: { ...clipStore.useClipStore.getInitialState().edit, look },
    },
    true,
  );
}

const clip = () => clipStore.useClipStore.getState();
const past = () => history.useHistoryStore.getState().past.length;

beforeEach(() => {
  m.flags.finished_look = true;
  m.meta.clear();
  m.scenes.length = 0;
  m.failScene = false;
  history.clear();
});

afterEach(() => {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("the progress bar's switch (P313)", () => {
  it("on: one step of the history, the scene built with the bar, the look's other switches kept, remembered", async () => {
    ready();
    await setProgressBar(true);
    expect(clip().edit.look).toEqual({ progress_bar: true, reveal: true, glass: false });
    expect(m.scenes.map((edit) => edit.look)).toEqual([{ progress_bar: true, reveal: true, glass: false }]);
    expect(past()).toBe(1);
    expect(m.meta.get("lookDefault")).toEqual({ progress_bar: true });
  });

  it("undo takes it away in one step and redo brings it back; the memory keeps the last switch", async () => {
    ready();
    await setProgressBar(true);
    await undo();
    expect(clip().edit.look).toEqual(START);
    await redo();
    expect(clip().edit.look?.progress_bar).toBe(true);
    expect(m.scenes.map((edit) => edit.look?.progress_bar)).toEqual([true, false, true]);
    expect(m.meta.get("lookDefault")).toEqual({ progress_bar: true });
  });

  it("off again is remembered off; the value the clip has already changes nothing", async () => {
    ready({ ...START, progress_bar: true });
    await setProgressBar(true);
    expect(m.scenes).toEqual([]);
    expect(past()).toBe(0);
    expect(m.meta.has("lookDefault")).toBe(false);
    await setProgressBar(false);
    expect(clip().edit.look).toEqual(START);
    expect(m.meta.get("lookDefault")).toEqual({ progress_bar: false });
  });

  it("a change the worker refuses leaves the clip as it was and is not remembered", async () => {
    ready();
    m.failScene = true;
    await setProgressBar(true);
    expect(clip().edit.look).toEqual(START);
    expect(m.meta.has("lookDefault")).toBe(false);
    expect(past()).toBe(0);
  });

  it("Back to recommended forgets the memory; the clip open now keeps its own", async () => {
    ready();
    await setProgressBar(true);
    await resetLook();
    expect(m.meta.has("lookDefault")).toBe(false);
    expect(clip().edit.look?.progress_bar).toBe(true);
  });

  it("with the flag off: nothing is switched, remembered or forgotten", async () => {
    m.flags.finished_look = false;
    m.meta.set("lookDefault", { progress_bar: true });
    ready();
    await setProgressBar(true);
    expect(clip().edit.look).toEqual(START);
    expect(m.scenes).toEqual([]);
    await resetLook();
    expect(m.meta.get("lookDefault")).toEqual({ progress_bar: true });
  });
});
