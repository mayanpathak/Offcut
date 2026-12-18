// V6.7 (v6.7implementation §12, F-2, D-758, D-764; P351): the Music and Sound
// effects rows' changes. The real update queue, history and prefs over a
// `meta` held in memory; a fake render worker and preview. Each switch and a
// track change is one step of the history and asks for the mix again, as its
// undo and redo do; the switch turned is remembered, the track never; a clip
// whose music is off by its source's bed does not make the next clip start
// without music; without the flag nothing changes and nothing is written.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, EditPlan, EditState, Prosody, Sound, TimeMap, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { setClipSound, soundAfter } from "./set-sound";
import { redo, undo } from "./undo-redo";

const m = vi.hoisted(() => ({
  flags: { music: true, finished_look: true, motion: true },
  meta: new Map<string, unknown>(),
  scenes: [] as EditState[],
  swaps: 0,
  cueChecks: 0,
  sceneFails: false,
}));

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
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(), play: () => Promise.resolve(), swapAudio: () => undefined }));
vi.mock("./control-preview-sound", () => ({
  swapStereo: () => {
    m.swaps += 1;
    return Promise.resolve();
  },
  // QT3: every change asks whether the scene's cues are still the mix's.
  swapStereoOnNewCues: () => {
    m.cueChecks += 1;
    return Promise.resolve();
  },
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        setScene: (params: { edit: EditState }) => {
          if (m.sceneFails) {
            return Promise.reject(new rpc.WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false }));
          }
          m.scenes.push(params.edit);
          return Promise.resolve({ dropped: [], chunks: [] });
        },
      },
    },
  };
});

const CLIP = "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const BOTH_ON: Sound = { effects: true, music: true };

/** A ready clip whose edit holds `sound` (none: an edit without the member). */
function ready(sound: Sound | undefined = BOTH_ON): void {
  const edit = { ...clipStore.useClipStore.getInitialState().edit };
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
      edit: sound === undefined ? edit : { ...edit, sound },
    },
    true,
  );
}

const sound = () => clipStore.useClipStore.getState().edit.sound;
const steps = () => history.useHistoryStore.getState().past.length;

beforeEach(() => {
  m.flags.music = true;
  m.meta.clear();
  m.scenes.length = 0;
  m.swaps = 0;
  m.sceneFails = false;
  history.clear();
});

afterEach(() => {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("soundAfter (§12)", () => {
  it("turns a switch, or takes a track and turns the music on; an edit without the member is Sound::none()", () => {
    expect(soundAfter(BOTH_ON, { music: false })).toEqual({ effects: true, music: false });
    expect(soundAfter(BOTH_ON, { effects: false })).toEqual({ effects: false, music: true });
    const track = { kind: "library", id: "calm-lofi" } as const;
    expect(soundAfter({ effects: true, music: false }, { track })).toEqual({ effects: true, music: true, track });
    expect(soundAfter(undefined, { effects: true })).toEqual({ effects: true, music: false });
  });
});

describe("setClipSound (§12, F-2)", () => {
  it("each switch and a track change is one step of the history and asks for the mix; undo and redo too", async () => {
    ready();
    await setClipSound({ music: false });
    expect(sound()).toEqual({ effects: true, music: false });
    expect([steps(), m.swaps]).toEqual([1, 1]);
    await setClipSound({ effects: false });
    expect(sound()).toEqual({ effects: false, music: false });
    expect([steps(), m.swaps]).toEqual([2, 2]);
    await setClipSound({ track: { kind: "library", id: "upbeat-funk" } });
    expect(sound()).toEqual({ effects: false, music: true, track: { kind: "library", id: "upbeat-funk" } });
    expect([steps(), m.swaps]).toEqual([3, 3]);
    // The scene is built with each sound (the scene never draws it, D-757).
    expect(m.scenes.map((edit) => edit.sound?.music)).toEqual([false, false, true]);
    // One undo takes back the track alone, and asks for the mix of the sound before.
    await undo();
    expect(sound()).toEqual({ effects: false, music: false });
    expect([steps(), m.swaps]).toEqual([2, 4]);
    await redo();
    expect(sound()?.track).toEqual({ kind: "library", id: "upbeat-funk" });
    expect(m.swaps).toBe(5);
  });

  it("a change that is not of the sound asks whether the scene's cues are still the mix's, and asks for no mix itself (QT3)", async () => {
    ready();
    const { update } = await import("./review-update");
    const before = { swaps: m.swaps, cueChecks: m.cueChecks };
    await update((edit) => ({ ...edit, event_overrides: { ...edit.event_overrides, "1": false } }), "scene", null);
    expect(m.swaps - before.swaps).toBe(0);
    expect(m.cueChecks - before.cueChecks).toBe(1);
  });

  it("the sound the clip has already changes nothing", async () => {
    ready();
    await setClipSound({ music: true });
    await setClipSound({ effects: true });
    expect([steps(), m.swaps, m.scenes.length]).toEqual([0, 0, 0]);
    expect(m.meta.size).toBe(0);
  });

  it("remembers the switch turned for the next clip, never the track", async () => {
    ready();
    await setClipSound({ effects: false });
    expect(m.meta.get("soundDefault")).toEqual({ music: true, effects: false });
    await setClipSound({ track: { kind: "library", id: "calm-lofi" } });
    expect(m.meta.get("soundDefault")).toEqual({ music: true, effects: false });
    await setClipSound({ music: false });
    expect(m.meta.get("soundDefault")).toEqual({ music: false, effects: false });
    // An undo is not a switch: what was remembered stays.
    await undo();
    expect(m.meta.get("soundDefault")).toEqual({ music: false, effects: false });
  });

  it("a track picked after the music was remembered off leaves it remembered off (QT6, QT-B-Q1)", async () => {
    ready();
    await setClipSound({ music: false });
    expect(m.meta.get("soundDefault")).toEqual({ music: false, effects: true });
    await setClipSound({ track: { kind: "library", id: "calm-lofi" } });
    expect(sound()).toEqual({ effects: true, music: true, track: { kind: "library", id: "calm-lofi" } });
    expect(m.meta.get("soundDefault")).toEqual({ music: false, effects: true });
  });

  it("two changes asked for while another is in flight both hold: each is worked out on the edit it is applied to (QT6)", async () => {
    ready();
    const { update } = await import("./review-update");
    const other = update((edit) => ({ ...edit, event_overrides: { ...edit.event_overrides, "1": false } }), "scene", null);
    const music = setClipSound({ music: false });
    const effects = setClipSound({ effects: false });
    await Promise.all([other, music, effects]);
    expect(sound()).toEqual({ effects: false, music: false });
    expect(steps()).toBe(3);
    expect(m.meta.get("soundDefault")).toEqual({ music: false, effects: false });
  });

  it("the same change asked for twice while another is in flight is one step (QT6)", async () => {
    ready();
    const { update } = await import("./review-update");
    const other = update((edit) => ({ ...edit, event_overrides: { ...edit.event_overrides, "1": false } }), "scene", null);
    const first = setClipSound({ music: false });
    const second = setClipSound({ music: false });
    await Promise.all([other, first, second]);
    expect(sound()).toEqual({ effects: true, music: false });
    expect(steps()).toBe(2);
    await undo();
    expect(sound()).toEqual(BOTH_ON);
  });

  it("a change made for a clip that is no longer the open one changes nothing; for the open one it applies (QT6)", async () => {
    ready();
    const elsewhere = "clip-2" as unknown as typeof CLIP;
    await setClipSound({ track: { kind: "own", id: "0123456789abcdef" } }, { onlyFor: elsewhere });
    expect(sound()).toEqual(BOTH_ON);
    expect([steps(), m.swaps, m.meta.size]).toEqual([0, 0, 0]);
    await setClipSound({ track: { kind: "own", id: "0123456789abcdef" } }, { onlyFor: CLIP });
    expect(sound()).toEqual({ effects: true, music: true, track: { kind: "own", id: "0123456789abcdef" } });
    expect(steps()).toBe(1);
  });

  it("a clip whose source has its own music (D-764): turning its effects does not remember its music off", async () => {
    ready({ effects: true, music: false });
    await setClipSound({ effects: false });
    expect(m.meta.get("soundDefault")).toEqual({ music: true, effects: false });
    // Its switch turns the music on as for any clip.
    await setClipSound({ music: true });
    expect(sound()).toEqual({ effects: false, music: true });
  });

  it("a change refused (no ready clip) or failed is not remembered", async () => {
    ready();
    clipStore.useClipStore.setState({ status: "updating" });
    await setClipSound({ music: false });
    expect(sound()).toEqual(BOTH_ON);
    ready();
    m.sceneFails = true;
    await setClipSound({ music: false });
    expect(sound()).toEqual(BOTH_ON);
    expect(m.meta.size).toBe(0);
  });

  it("without the flag: nothing changes, nothing is asked or written", async () => {
    m.flags.music = false;
    ready();
    await setClipSound({ music: false });
    await setClipSound({ track: { kind: "library", id: "calm-lofi" } });
    expect(sound()).toEqual(BOTH_ON);
    expect([steps(), m.swaps, m.scenes.length, m.meta.size]).toEqual([0, 0, 0, 0]);
  });
});
