// V6.10 (P555, D-1109): a new plan keeps a visual's switch only on the same visual. `carried` alone
// first; then the real update queue, history and undo, with a fake render worker and a fake record.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CATALOG_VERSION, type Broll, type ClipInfo, type EditPlan, type EditState, type EventId, type Prosody, type TimeMap, type Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { usePreviewStore } from "../state/preview-store";
import { rulesHookId } from "../workers/render/rules-hook-id";
import { carried } from "./carry-overrides";
import type { AiBroll } from "./plan-broll";
import { replacePlan } from "./review-update";
import { toggleEvent } from "./toggle-event";
import { toggleRulesHook } from "./toggle-rules-hook";
import { redo, undo } from "./undo-redo";

type Saved = { clipId: unknown; edit: EditState };
type Fakes = {
  flags: Record<string, boolean>;
  scenes: { plan: unknown; edit: EditState }[];
  scene: (() => Promise<unknown>) | undefined;
  saved: Saved[];
  saves: number;
  failsAt: number | undefined;
  onSave: (() => void) | undefined;
};
const m = vi.hoisted((): Fakes => ({ flags: {}, scenes: [], scene: undefined, saved: [], saves: 0, failsAt: undefined, onSave: undefined }));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/edits-repo", () => ({
  put: (clipId: unknown, record: { editState: EditState }) => {
    m.saves += 1;
    if (m.saves === m.failsAt) {
      return Promise.reject(new Error("quota"));
    }
    m.saved.push({ clipId, edit: record.editState });
    m.onSave?.();
    return Promise.resolve();
  },
}));
vi.mock("./control-preview", () => ({ pause: () => Promise.resolve(), play: () => Promise.resolve(), scrub: () => Promise.resolve(), swapAudio: () => undefined }));
vi.mock("./control-preview-sound", () => ({ swapStereo: () => Promise.resolve(), swapStereoOnNewCues: () => Promise.resolve(), swapStereoOnNewPlan: () => Promise.resolve() }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        setScene: (params: { plan: EditPlan; edit: EditState }) => {
          m.scenes.push(params);
          return m.scene === undefined
            ? Promise.resolve({ dropped: [], chunks: [], kept: params.plan.items.map((item) => item.id) })
            : m.scene();
        },
      },
    },
  };
});

const { WorkerCallError } = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");

type Id = NonNullable<clipStore.ClipState["clipId"]>;
const CLIP = "clip-1" as unknown as Id;
const OTHER = "clip-2" as unknown as Id;

/** An item of `kind` on the words `start` to `end`. */
const item = (id: string, kind: string, start: number, end: number) => ({ id, kind, anchors: { start, end } });
type Item = ReturnType<typeof item>;
/** A model's plan of `items`. */
const plan = (...items: Item[]): EditPlan =>
  ({ source: { kind: "model", provider: "deepseek", model: "f" }, catalog: CATALOG_VERSION, items, extras: { hook: null } }) as unknown as EditPlan;
/** What makes a plan the rules', with a title. */
const HOOKED = { source: { kind: "rules" }, extras: { hook: "three cheap lunches" } } as unknown as Pick<EditPlan, "source" | "extras">;
/** The rules' plan of `items`, whose title the scene adds (D-1109, rule 2). */
const rules = (...items: Item[]): EditPlan => ({ ...plan(...items), ...HOOKED });
/** A model's plan of `items` with a hook text: its scene adds a title when it kept none of the plan's own (D-1168). */
const hooked = (...items: Item[]): EditPlan => ({ ...plan(...items), extras: HOOKED.extras });
const eventId = (id: string) => id as unknown as EditPlan["items"][number]["id"];
const keptOf = (of: EditPlan): EventId[] => of.items.map((i) => i.id);

const EMPTY = clipStore.useClipStore.getInitialState().edit;
const edit = (switches: Record<string, boolean>, more: object = {}): EditState => ({ ...EMPTY, event_overrides: switches, ...more });
const switches = (of: EditState | undefined): object | undefined => of?.event_overrides;

/** A ready clip on `on` with `with_`; its scene kept every item. */
function ready(on: EditPlan, with_: EditState, clipId: Id = CLIP): EditState {
  clipStore.useClipStore.setState(
    {
      ...clipStore.useClipStore.getInitialState(),
      status: "ready",
      clipId,
      clipInfo: { duration: 30_000 } as unknown as ClipInfo,
      transcript: { words: [], sentences: [], numbers: [], model_version: "t" } as unknown as Transcript,
      prosody: { per_word: [] } as unknown as Prosody,
      plan: on,
      planKept: keptOf(on),
      timeMap: { segments: [] } as unknown as TimeMap,
      prog48: new Float32Array(48),
      edit: with_,
    },
    true,
  );
  return with_;
}
const clip = () => clipStore.useClipStore.getState();
const failure = () => new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false });
/** The first scene fails, every later one is shown. */
function firstSceneFails(): void {
  let first = true;
  m.scene = () => {
    if (first) {
      first = false;
      return Promise.reject(failure());
    }
    return Promise.resolve({ dropped: [], chunks: [] });
  };
}

const OLD = plan(item("5", "number_moment", 10, 14), item("6", "emoji", 20, 21));
/** The next plan: "5" is another visual now, and the number stands at "8". */
const NEW = plan(item("5", "emoji", 40, 41), item("8", "number_moment", 11, 15));

const REF = { id: "00000000000000c1", picture: false, width: 1920, height: 1080, rotation: 0, duration: 5_000, start: 0 };
const broll = (id: string): Broll => ({ id, at: { kind: "words", start: 0, end: 1 }, asset: REF, fit: "cover", by: "ai" }) as unknown as Broll;
const AI: AiBroll = { rows: [broll("new-ai")], ideas: [] };

beforeEach(() => {
  Object.assign(m.flags, { finished_look: true, ai_plan: true, layers: true, brand_kit: true });
  m.scenes.length = 0;
  m.scene = undefined;
  m.saved.length = 0;
  m.saves = 0;
  m.failsAt = undefined;
  m.onSave = undefined;
  history.clear();
});

afterEach(() => {
  usePreviewStore.setState(usePreviewStore.getInitialState(), true);
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("carried (D-1109)", () => {
  it("the same kind on overlapping words: the switch moves to the new number", () => {
    expect(switches(carried(edit({ "5": false }), OLD, NEW, keptOf(OLD)))).toEqual({ "8": false });
  });

  it("another kind on the same words, or the same kind on other words: the switch is dropped", () => {
    expect(switches(carried(edit({ "5": false }), OLD, plan(item("5", "emoji", 10, 14)), keptOf(OLD)))).toEqual({});
    expect(switches(carried(edit({ "5": false }), OLD, plan(item("5", "number_moment", 14, 18)), keptOf(OLD)))).toEqual({});
  });

  it("the largest overlap wins, and a new item is used once", () => {
    const before = plan(item("1", "emoji", 0, 4), item("2", "emoji", 4, 10));
    const after = plan(item("a", "emoji", 3, 9), item("b", "emoji", 0, 1));
    expect(switches(carried(edit({ "1": true, "2": false }), before, after, keptOf(before)))).toEqual({ a: false, b: true });
    const one = plan(item("a", "emoji", 3, 9));
    expect(switches(carried(edit({ "1": true, "2": false }), before, one, keptOf(before)))).toEqual({ a: false });
  });

  it("a title and an end card are matched by their kind alone", () => {
    const before = plan(item("1", "hook_title", 0, 5), item("2", "end_card", 90, 95));
    const after = plan(item("7", "end_card", 60, 62), item("8", "hook_title", 30, 34));
    expect(switches(carried(edit({ "1": false, "2": false }), before, after, keptOf(before)))).toEqual({ "7": false, "8": false });
    expect(switches(carried(edit({ "1": false, "2": false }), before, NEW, keptOf(before)))).toEqual({});
  });

  it("the rules' title, which no plan holds: its switch goes to the new title, or is dropped", () => {
    const before = rules(item("5", "number_reveal", 10, 14));
    const hook = rulesHookId(keptOf(before));
    expect(hook).toBe("6");
    expect(switches(carried(edit({ [hook]: false }), before, plan(item("6", "emoji", 1, 2), item("9", "hook_title", 0, 3)), keptOf(before)))).toEqual({ "9": false });
    expect(switches(carried(edit({ [hook]: false }), before, plan(item("6", "emoji", 1, 2)), keptOf(before)))).toEqual({});
  });

  it("the rules' title is counted from the kept items, not from all of the plan's", () => {
    const before = rules(item("5", "number_reveal", 10, 14), item("9", "emoji", 50, 51));
    const after = plan(item("20", "hook_title", 0, 3));
    expect(switches(carried(edit({ "6": false }), before, after, [eventId("5")]))).toEqual({ "20": false });
  });

  it("the title added to a model's plan: off stays off, on the new plan's own title and on the one its scene may add (D-1168)", () => {
    const before = hooked(item("5", "emoji", 10, 14));
    const kept = [eventId("5"), eventId("6")];
    const bare = hooked(item("20", "emoji", 40, 41));
    expect(switches(carried(edit({ "6": false }), before, bare, kept))).toEqual({ "21": false });
    const titled = hooked(item("20", "emoji", 40, 41), item("30", "hook_title", 0, 3));
    expect(switches(carried(edit({ "6": false }), before, titled, kept))).toEqual({ "30": false, "31": false });
    expect(switches(carried(edit({ "6": false }), before, plan(item("20", "emoji", 40, 41)), kept))).toEqual({});
  });

  it("a title of the plan's own switched off: off on the title the next scene adds too", () => {
    const before = hooked(item("5", "hook_title", 0, 3));
    expect(switches(carried(edit({ "5": false }), before, hooked(item("9", "emoji", 1, 2)), keptOf(before)))).toEqual({ "10": false });
    const rulesBefore = rules(item("5", "number_reveal", 10, 14));
    expect(switches(carried(edit({ "6": false }), rulesBefore, hooked(item("9", "emoji", 1, 2)), keptOf(rulesBefore)))).toEqual({ "10": false });
  });

  it("two switches of one title: the one that is shown counts", () => {
    const before = hooked(item("5", "hook_title", 0, 3));
    const after = hooked(item("9", "hook_title", 0, 3));
    // The plan's own was dropped, the added one ("6") is shown and was put on again.
    expect(switches(carried(edit({ "5": false, "6": true }), before, after, [eventId("6")]))).toEqual({ "9": true, "10": true });
    // The plan's own is shown: the added one's old switch says nothing.
    expect(switches(carried(edit({ "5": true, "6": false }), before, after, [eventId("5")]))).toEqual({ "9": true, "10": true });
  });

  it("an id of no visual before is dropped; nothing else of the edit is touched; no change is the same edit", () => {
    const more = { word_edits: { 1: "pears" }, cut_restores: ["k"], part_removals: [2], broll: [broll("x")] };
    const from = edit({ "5": false, "77": false }, more);
    expect(carried(from, OLD, NEW, keptOf(OLD))).toEqual({ ...from, event_overrides: { "8": false } });
    const none = edit({});
    expect(carried(none, OLD, NEW, keptOf(OLD))).toBe(none);
    const same = edit({ "5": false });
    expect(carried(same, OLD, OLD, keptOf(OLD))).toBe(same);
  });
});

describe("a new plan in the editor (D-1109)", () => {
  it("item 5 switched off, a new plan whose item 5 is another kind: it comes up on, and the number stays off", async () => {
    ready(OLD, edit({ "5": false }));
    expect(await replacePlan(NEW)).toBe(true);
    expect(switches(clip().edit)).toEqual({ "8": false });
    expect(switches(m.scenes.at(-1)?.edit)).toEqual({ "8": false });
    expect(m.saved.map((s) => [s.clipId, switches(s.edit)])).toEqual([[CLIP, { "8": false }]]);
    expect(clip()).toMatchObject({ status: "ready", plan: NEW });
  });

  it.each([
    ["with a title of its own", hooked(item("20", "emoji", 40, 41), item("30", "hook_title", 0, 3)), "30"],
    ["with none", hooked(item("20", "emoji", 40, 41)), "21"],
  ])("the added title switched off, then Regenerate to a plan %s: still off (D-1168)", async (_, after, title) => {
    const before = hooked(item("5", "emoji", 10, 14));
    ready(before, edit({}));
    // The scene names what it shows, the title it added too.
    m.scene = () => Promise.resolve({ dropped: [], chunks: [], kept: [eventId("5"), eventId("6")] });
    clipStore.useClipStore.setState({ planKept: [eventId("5"), eventId("6")] });
    await toggleRulesHook(false, true);
    expect(switches(clip().edit)).toEqual({ "6": false });
    m.scene = () => Promise.resolve({ dropped: [], chunks: [], kept: [eventId("20"), eventId(title)] });
    expect(await replacePlan(after)).toBe(true);
    expect(clip().edit.event_overrides[eventId(title)]).toBe(false);
    expect(m.scenes.at(-1)?.edit.event_overrides[eventId(title)]).toBe(false);
    await undo();
    expect(switches(clip().edit)).toEqual({});
  });

  it("with the flag off: the switch stays on the number it had, as before", async () => {
    m.flags.brand_kit = false;
    const before = ready(OLD, edit({ "5": false }));
    history.push(before);
    expect(await replacePlan(NEW)).toBe(true);
    expect(clip().edit).toBe(before);
    expect(history.useHistoryStore.getState().past[0]).toBe(before);
    expect(m.saved).toEqual([]);
  });

  it("no switch: nothing is saved, the edit is the same object", async () => {
    const before = ready(OLD, edit({}));
    expect(await replacePlan(NEW)).toBe(true);
    expect(clip().edit).toBe(before);
    expect(m.saved).toEqual([]);
  });

  it("off, Undo, Regenerate, Redo: the redone switch is on the same visual", async () => {
    ready(OLD, edit({}));
    await toggleEvent(eventId("5"), false);
    await undo();
    expect(switches(clip().edit)).toEqual({});
    m.saved.length = 0;
    expect(await replacePlan(NEW)).toBe(true);
    expect(m.saved).toEqual([]);
    await redo();
    expect(switches(clip().edit)).toEqual({ "8": false });
    expect(switches(m.scenes.at(-1)?.edit)).toEqual({ "8": false });
  });

  it("Undo and Redo after two Regenerates", async () => {
    ready(OLD, edit({}));
    await toggleEvent(eventId("5"), false);
    await toggleEvent(eventId("6"), false);
    await replacePlan(NEW);
    await replacePlan(plan(item("8", "transition", 3, 4), item("12", "number_moment", 12, 13), item("13", "emoji", 20, 22)));
    // The emoji of "6" was in no plan between: its switch went with the first.
    expect(switches(clip().edit)).toEqual({ "12": false });
    await undo();
    expect(switches(clip().edit)).toEqual({ "12": false });
    await undo();
    expect(switches(clip().edit)).toEqual({});
    await redo();
    expect(switches(clip().edit)).toEqual({ "12": false });
  });

  it("a scene that fails: the edit and the scene before are back, saved, with no error card", async () => {
    const before = ready(OLD, edit({ "5": false }));
    history.push(edit({ "6": false }));
    firstSceneFails();
    expect(await replacePlan(NEW)).toBe(false);
    expect(clip().edit).toBe(before);
    expect(m.saved.at(-1)).toEqual({ clipId: CLIP, edit: before });
    expect(m.scenes.at(-1)).toMatchObject({ plan: OLD, edit: before });
    expect(clip()).toMatchObject({ status: "ready", plan: OLD });
    expect(clip().failure).toBeUndefined();
    expect(switches(history.useHistoryStore.getState().past[0])).toEqual({ "6": false });
  });

  it("a scene that fails after an AI B-roll swap too: both are put back together, the oldest edit last", async () => {
    const before = ready(OLD, edit({ "5": false }, { broll: [broll("old-ai")] }));
    firstSceneFails();
    expect(await replacePlan(NEW, AI)).toBe(false);
    expect(clip().edit).toEqual(before);
    expect(m.saved.at(-1)).toEqual({ clipId: CLIP, edit: before });
    expect(m.scenes).toHaveLength(2);
    expect(m.scenes.at(-1)).toMatchObject({ plan: OLD, edit: before });
    expect(clip().failure).toBeUndefined();
  });

  it("an AI B-roll swap and a carry together: one edit with both, in the scene and in the record", async () => {
    ready(OLD, edit({ "5": false }, { broll: [broll("old-ai")] }));
    expect(await replacePlan(NEW, AI)).toBe(true);
    for (const now of [clip().edit, m.scenes.at(-1)?.edit, m.saved.at(-1)?.edit]) {
      expect(switches(now)).toEqual({ "8": false });
      expect(now?.broll?.map((row) => row.id)).toEqual(["new-ai"]);
    }
  });

  it("a save that fails: the plan is not taken, nothing changes and nothing is drawn", async () => {
    const before = ready(OLD, edit({ "5": false }));
    m.failsAt = 1;
    expect(await replacePlan(NEW)).toBe(false);
    expect(clip().edit).toBe(before);
    expect(clip()).toMatchObject({ status: "ready", plan: OLD });
    expect(m.scenes).toEqual([]);
  });

  it("the swap is saved and the carry is not: the B-rolls before are back in the store and the record", async () => {
    const before = ready(OLD, edit({ "5": false }, { broll: [broll("old-ai")] }));
    // The swap's save is the first, the carry's the second, the one that puts the B-rolls back the third.
    m.failsAt = 2;
    expect(await replacePlan(NEW, AI)).toBe(false);
    expect(clip().edit).toBe(before);
    expect(m.saved).toHaveLength(2);
    expect(m.saved.at(-1)?.edit).toBe(before);
    expect(m.scenes).toEqual([]);
  });

  it("a plan refused after the save (an export began): the edit before is back, no scene is set", async () => {
    const before = ready(OLD, edit({ "5": false }));
    m.onSave = () => {
      m.onSave = undefined;
      usePreviewStore.setState({ status: "locked" });
    };
    expect(await replacePlan(NEW)).toBe(false);
    expect(clip().edit).toBe(before);
    expect(m.saved.at(-1)).toEqual({ clipId: CLIP, edit: before });
    expect(m.scenes).toEqual([]);
  });

  it.each([
    ["the next short is there already", true],
    ["no clip is there", false],
  ])("the clip left during the save, %s: its record has its own edit again, the other clip is not touched", async (_, next) => {
    const before = ready(OLD, edit({ "5": false }));
    const others = edit({ "6": false }, { style: "bold" });
    const step = edit({ "5": true });
    m.onSave = () => {
      m.onSave = undefined;
      history.clear();
      if (next) {
        ready(OLD, others, OTHER);
        history.push(step);
      } else {
        clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
      }
    };
    expect(await replacePlan(NEW)).toBe(false);
    expect(m.saved.map((s) => s.clipId)).toEqual([CLIP, CLIP]);
    expect(m.saved.at(-1)?.edit).toBe(before);
    expect(m.scenes).toEqual([]);
    if (next) {
      expect(clip()).toMatchObject({ clipId: OTHER, plan: OLD });
      expect(clip().edit).toBe(others);
      expect(history.useHistoryStore.getState().past).toEqual([step]);
    } else {
      expect(clip().status).toBe("idle");
    }
  });

  it("the clip left during the save after a swap: the B-rolls before go to its record, not to the next short", async () => {
    const before = ready(OLD, edit({ "5": false }, { broll: [broll("old-ai")] }));
    const others = edit({});
    m.onSave = () => {
      m.onSave = () => {
        m.onSave = undefined;
        ready(OLD, others, OTHER);
      };
    };
    expect(await replacePlan(NEW, AI)).toBe(false);
    expect(m.saved.every((s) => s.clipId === CLIP)).toBe(true);
    expect(m.saved.at(-1)?.edit).toEqual(before);
    expect(clip().edit).toBe(others);
  });
});
