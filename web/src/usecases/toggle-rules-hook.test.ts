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
