// V6.7 part T (P359, F8b): the rules' plan of a short with the look carries the short's
// title as its hook, cut to D-454's bounds; every other plan is left as it is.

import { beforeEach, describe, expect, it } from "vitest";

import type { EditPlan, EventId, PlanItem } from "../gen/domain";
import { useCatalog2Store } from "./plan-store";
import { type ListedShort, useShortsStore } from "./shorts-store";
import type { SourceId } from "../workers/protocol";
import {
  addsRulesHook,
  HOOK_MAX_CHARS,
  hookOf,
  keptHook,
  withShortHook,
} from "./short-hook";

const SOURCE = "source-1" as SourceId;
const { clipId: CLIP } = { clipId: "clip-3" } as unknown as ListedShort;
const { clipId: OTHER } = { clipId: "clip-9" } as unknown as ListedShort;

function rules(hook: string | null = null): EditPlan {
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

function model(hook: string | null = null): EditPlan {
  return {
    ...rules(hook),
    source: { kind: "model", provider: "deepseek", model: "test" },
  };
}

function listed(title: string): void {
  const row = {
    sourceId: SOURCE,
    shortId: 3,
    spec: { title } as unknown as ListedShort["spec"],
    clipId: CLIP,
    state: "preparing",
    kept: false,
    deleted: false,
  } as ListedShort;
  useShortsStore.getState().setRows(SOURCE, [row]);
}

describe("hookOf", () => {
  it("keeps a title within D-454's bounds whole", () => {
    expect(hookOf("Without code, there is no cyber")).toBe(
      "Without code, there is no cyber",
    );
  });

  it("cuts a long title at its last whole word within 48 characters, never on a comma", () => {
    const hook = hookOf(
      "Salary never solves money anxiety unless you're a CXO",
    );
    expect(hook).toBe("Salary never solves money anxiety unless you're");
    expect(hook?.length).toBeLessThanOrEqual(HOOK_MAX_CHARS);
    expect(
      hookOf("Supporting parents, and the cost of it to your own wealth"),
    ).toBe("Supporting parents, and the cost of it to your");
    expect(
      hookOf("Money, money, money, money, money, money, money, money, money"),
    ).toBe("Money, money, money, money, money, money, money");
  });

  it("keeps at most nine words and gives none for one word", () => {
    expect(hookOf("a b c d e f g h i j k")).toBe("a b c d e f g h i");
    expect(hookOf("Money")).toBeUndefined();
    expect(hookOf("   ")).toBeUndefined();
  });
});

describe("withShortHook", () => {
  beforeEach(() => {
    useShortsStore.getState().clear();
    useCatalog2Store.setState({ catalog2: false });
    listed("Without code, there is no cyber");
  });

  it("gives the rules' plan of a short with the look its title as the hook", () => {
    const plan = withShortHook(rules(), CLIP, true);
    expect(plan.extras.hook).toBe("Without code, there is no cyber");
    expect({ ...plan, extras: { ...plan.extras, hook: null } }).toEqual(
      rules(),
    );
  });

  it("leaves a model's plan, a plan with a hook, no look, catalog 2 and a clip not listed as they are", () => {
    expect(withShortHook(model(), CLIP, true)).toEqual(model());
    expect(withShortHook(rules("Its own hook here"), CLIP, true)).toEqual(
      rules("Its own hook here"),
    );
    expect(withShortHook(rules(), CLIP, false)).toEqual(rules());
    expect(withShortHook(rules(), OTHER, true)).toEqual(rules());
    useCatalog2Store.setState({ catalog2: true });
    expect(withShortHook(rules(), CLIP, true)).toEqual(rules());
  });
});

describe("keptHook", () => {
  it("keeps the hook of the rules' plan made again, and nothing else", () => {
    expect(
      keptHook(rules(), rules("Without code, there is no cyber")).extras.hook,
    ).toBe("Without code, there is no cyber");
    expect(keptHook(rules("New one here"), rules("Old one here"))).toEqual(
      rules("New one here"),
    );
    expect(keptHook(rules(), model("A model hook"))).toEqual(rules());
    expect(keptHook(model(), rules("A rules hook"))).toEqual(model());
  });
});

describe("addsRulesHook (QT14, item 19)", () => {
  const ids = (...values: string[]): EventId[] => values as EventId[];
  const HOOK = "Without code, there is no cyber";

  it("holds for the rules' plan with a hook, under the look, once the scene answered", () => {
    expect(addsRulesHook(rules(HOOK), ids(), true)).toBe(true);
    expect(addsRulesHook(rules(HOOK), ids("41", "7"), true)).toBe(true);
  });

  it("does not hold where the scene adds no title", () => {
    expect(addsRulesHook(undefined, ids(), true)).toBe(false);
    expect(addsRulesHook(rules(HOOK), undefined, true)).toBe(false);
    expect(addsRulesHook(rules(HOOK), ids(), false)).toBe(false);
    expect(addsRulesHook(rules(), ids(), true)).toBe(false);
    expect(addsRulesHook(model(HOOK), ids(), true)).toBe(false);
    // A plan that keeps a hook title of its own gains none; one whose title was left out does.
    const title = { id: "5", kind: "hook_title" } as unknown as PlanItem;
    const own = { ...rules(HOOK), items: [title] };
    expect(addsRulesHook(own, ids("5"), true)).toBe(false);
    expect(addsRulesHook(own, ids(), true)).toBe(true);
  });
});
