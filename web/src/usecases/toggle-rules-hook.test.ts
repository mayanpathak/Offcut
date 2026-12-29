// V6.7 QT14 (the audit's item 19): the switch of the hook title the scene adds to a short planned
// by the rules. The row exists only where the scene adds that title; the switch writes the user's
// choice at the title's id (`with_rules_hook`'s: one above the highest kept) through the update
// rule in mode `scene`, as `toggleEvent` does for a plan's own item.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EditPlan, EditState, EventId } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { rulesHookRow, toggleRulesHook } from "./toggle-rules-hook";

const m = vi.hoisted(() => ({
  updates: [] as { edit: EditState; mode: string; action: unknown; detail: unknown }[],
}));

vi.mock("./review-update", () => ({
  update: (change: (edit: EditState) => EditState, mode: string, action: unknown, detail: unknown) => {
    const edit = change(useClipStore.getState().edit);
    m.updates.push({ edit, mode, action, detail });
    useClipStore.setState({ edit });
    return Promise.resolve();
  },
}));

const HOOK = "He doesn't direct enough";
const KEPT = ["41", "7"] as EventId[];

function rules(hook: string | null): EditPlan {
  return {
    format: 1,
    catalog: 4,
    source: { kind: "rules" },
    cuts: [],
    items: [],
    chapters: [],
    extras: { hook, post_caption: null, hashtags: [] },
  } as unknown as EditPlan;
}

/** A model's plan of `items` (an id and a kind each), with a hook text (D-1168). */
function model(hook: string | null, ...items: [string, string][]): EditPlan {
  return {
    ...rules(hook),
    source: { kind: "model", provider: "deepseek", model: "test" },
    items: items.map(([id, kind]) => ({ id, kind, anchors: { start: 0, end: 2 } })),
  } as unknown as EditPlan;
}
const ids = (...of: string[]) => of as EventId[];

function edit(overrides: Record<string, boolean> = {}): EditState {
  return {
    word_edits: {},
    event_overrides: overrides,
    style: "clean",
    crop_offset: 0,
    caption_position: 1,
    highlight_numbers: true,
  } as unknown as EditState;
}

describe("the added title's row (QT14)", () => {
  it("a rules plan with a hook, under the look: the title's id, its words, on until switched off", () => {
    expect(rulesHookRow(rules(HOOK), KEPT, edit(), true)).toEqual({ id: "42", hook: HOOK, on: true });
    expect(rulesHookRow(rules(HOOK), [], edit({ "1": false }), true)).toEqual({ id: "1", hook: HOOK, on: false });
    // Another item's switch is not the title's.
    expect(rulesHookRow(rules(HOOK), KEPT, edit({ "41": false }), true)?.on).toBe(true);
  });

  it("no row without a hook, without the look, for a model's plan, or before the scene answered", () => {
    expect(rulesHookRow(rules(null), KEPT, edit(), true)).toBeUndefined();
    expect(rulesHookRow(rules(HOOK), KEPT, edit(), false)).toBeUndefined();
    expect(rulesHookRow(rules(HOOK), undefined, edit(), true)).toBeUndefined();
    expect(rulesHookRow(undefined, KEPT, edit(), true)).toBeUndefined();
    const model = { ...rules(HOOK), source: { kind: "model", provider: "deepseek", model: "test" } } as unknown as EditPlan;
    expect(rulesHookRow(model, KEPT, edit(), true)).toBeUndefined();
  });
});

describe("a title the rules added to a model's plan (V6.11, D-1168)", () => {
  it("a hook text, no title item, the added id kept: a row, counted from all of the plan's items", () => {
    // "90" was dropped: the added title is still one above it.
    const plan = model(HOOK, ["41", "emoji"], ["90", "number_moment"]);
    expect(rulesHookRow(plan, ids("41", "91"), edit(), true)).toEqual({ id: "91", hook: HOOK, on: true });
    expect(rulesHookRow(plan, ids("41", "91"), edit({ "91": false }), true)?.on).toBe(false);
    expect(rulesHookRow(model(HOOK), ids("1"), edit(), true)).toEqual({ id: "1", hook: HOOK, on: true });
  });

  it("the plan's own title was dropped and the added one kept: a row for the added one", () => {
    const plan = model(HOOK, ["41", "emoji"], ["50", "hook_title"]);
    expect(rulesHookRow(plan, ids("41", "51"), edit({ "50": false }), true)).toEqual({ id: "51", hook: HOOK, on: true });
  });

  it("the model's title is there without a look too, as its scene is", () => {
    expect(rulesHookRow(model(HOOK, ["41", "emoji"]), ids("41", "42"), edit(), false)?.id).toBe("42");
  });

  it("no row when the plan's own title is kept, when the scene kept no added title, and without a hook text", () => {
    expect(rulesHookRow(model(HOOK, ["41", "emoji"], ["50", "hook_title"]), ids("41", "50"), edit(), true)).toBeUndefined();
    expect(rulesHookRow(model(HOOK, ["41", "emoji"]), ids("41"), edit(), true)).toBeUndefined();
    expect(rulesHookRow(model(null, ["41", "emoji"]), ids("41", "42"), edit(), true)).toBeUndefined();
    expect(rulesHookRow(model(HOOK, ["41", "emoji"]), undefined, edit(), true)).toBeUndefined();
  });

  it("the switch writes the id of the row, not one above the highest kept", async () => {
    m.updates.length = 0;
    useClipStore.setState({ plan: model(HOOK, ["41", "emoji"], ["90", "number_moment"]), planKept: ids("41", "91"), edit: edit() });
    await toggleRulesHook(false, true);
    expect(m.updates.map((u) => u.edit.event_overrides)).toEqual([{ "91": false }]);
    expect(m.updates[0]?.detail).toEqual({ event_kind: "hook_title", enabled: false });
  });
});

describe("toggleRulesHook (QT14)", () => {
  beforeEach(() => {
    m.updates.length = 0;
    useClipStore.setState({ plan: rules(HOOK), planKept: KEPT, edit: edit({ "41": false }) });
  });

  it("off, then on: the choice at the title's id, the other choices kept, one scene update each", async () => {
    await toggleRulesHook(false, true);
    expect(m.updates).toHaveLength(1);
    expect(m.updates[0]?.edit.event_overrides).toEqual({ "41": false, "42": false });
    expect(m.updates[0]?.mode).toBe("scene");
    expect(m.updates[0]?.action).toBe("event_toggle");
    // The kind and the choice, never the words (INV-18).
    expect(m.updates[0]?.detail).toEqual({ event_kind: "hook_title", enabled: false });
    await toggleRulesHook(true, true);
    expect(m.updates).toHaveLength(2);
    expect(m.updates[1]?.edit.event_overrides).toEqual({ "41": false, "42": true });
    expect(m.updates[1]?.detail).toEqual({ event_kind: "hook_title", enabled: true });
  });

  it("the choice the clip has already, and a clip whose scene adds no title, change nothing", async () => {
    await toggleRulesHook(true, true);
    await toggleRulesHook(false, false);
    useClipStore.setState({ plan: rules(null) });
    await toggleRulesHook(false, true);
    expect(m.updates).toHaveLength(0);
  });
});
