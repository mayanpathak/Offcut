// V6.6b (P292, v6.6bimplementation §13, D-661): catalog 4's eleven kinds have a name in the
// visuals list, and a row's display line is the kind's first label, or its words when it has none.
import { describe, expect, it } from "vitest";

import type { EventKind, ItemParams } from "../gen/domain";

import { messages } from "./messages";
import { planFirstLabel, planFoundLines, planKindNames } from "./plan";

const NAMES: [EventKind, string][] = [
  ["list_builder", "List"],
  ["number_moment", "Number"],
  ["quote_card", "Quote"],
  ["versus", "Versus"],
  ["definition_card", "Definition"],
  ["step_tracker", "Steps"],
  ["timeline", "Timeline"],
  ["checklist", "Checklist"],
  ["shape_frame", "Shape frame"],
  ["transition", "Transition"],
  ["end_card", "End card"],
  // V6.6b (P321c, D-710): the text moment.
  ["kinetic_moment", "Text moment"],
];

const words = { start: 2, end: 5 };
const point = (at: number, label: string) => ({ at, label });
/** A value typed as the generated wire params: the ids and indexes are plain numbers here. */
const params = (value: unknown): ItemParams => value as ItemParams;

describe("the names of catalog 4's kinds", () => {
  it("each of the twelve has the plan's name, and the visuals list reads it", () => {
    expect(NAMES).toHaveLength(12);
    for (const [kind, name] of NAMES) {
      expect(planKindNames[kind as keyof typeof planKindNames]).toBe(name);
      expect(messages.visuals.kind[kind]).toBe(name);
      expect(planFoundLines[kind as keyof typeof planFoundLines]("x")).toBe("Found: x");
    }
  });

  it("the names of before V6.6b are as they were", () => {
    expect(messages.visuals.kind.number_reveal).toBe("Big number");
    expect(messages.visuals.kind.list_reveal).toBe("List");
    expect(messages.visuals.kind.from_to).toBe("Before → after");
    expect(messages.visuals.kind.keyword_pop).toBe("Emphasis");
    expect(messages.visuals.kind.hook_title).toBe("Hook title");
  });
});

describe("a row's first label", () => {
  it("is the header, the term, the left side, the first point or the call to action", () => {
    const list = { header: "3 habits", items: [point(2, "sleep"), point(4, "walk")] };
    expect(planFirstLabel(params({ kind: "list_builder", params: list }))).toBe("3 habits");
    expect(planFirstLabel(params({ kind: "list_builder", params: { ...list, header: null } }))).toBe("sleep");
    expect(planFirstLabel(params({ kind: "number_moment", params: { value: { words }, form: "bar", label: "of the market" } }))).toBe("of the market");
    expect(planFirstLabel(params({ kind: "versus", params: { left: "renting", right: "buying", left_value: null, right_value: null } }))).toBe("renting");
    expect(planFirstLabel(params({ kind: "definition_card", params: { term: "compounding", gloss: "growth on growth" } }))).toBe("compounding");
    expect(planFirstLabel(params({ kind: "step_tracker", params: { steps: [point(0, "plan"), point(3, "ship")] } }))).toBe("plan");
    expect(planFirstLabel(params({ kind: "timeline", params: { points: [point(1, "2019"), point(7, "2024")] } }))).toBe("2019");
    expect(planFirstLabel(params({ kind: "checklist", params: { items: [point(2, "passport")] } }))).toBe("passport");
    expect(planFirstLabel(params({ kind: "end_card", params: { cta: "Follow for more" } }))).toBe("Follow for more");
  });

  it("is none for a kind without a label, and the row shows its words", () => {
    expect(planFirstLabel(params({ kind: "number_moment", params: { value: { words }, form: "count", label: null } }))).toBeUndefined();
    expect(planFirstLabel(params({ kind: "quote_card", params: { quote: words } }))).toBeUndefined();
    expect(planFirstLabel(params({ kind: "shape_frame", params: { shape: "circle" } }))).toBeUndefined();
    expect(planFirstLabel(params({ kind: "transition", params: { at: 12, kind: "circle_wipe" } }))).toBeUndefined();
    expect(planFirstLabel(params({ kind: "step_tracker", params: { steps: [] } }))).toBeUndefined();
  });

  it("is none for every kind of before V6.6b: their rows are as they were", () => {
    expect(planFirstLabel(params({ kind: "number_reveal", params: { value: { words }, label: "saved" } }))).toBeUndefined();
    expect(planFirstLabel(params({ kind: "list_reveal", params: { header: "3 reasons", items: [point(2, "one")] } }))).toBeUndefined();
    expect(planFirstLabel(params({ kind: "keyword_pop", params: { word: 3 } }))).toBeUndefined();
    expect(planFirstLabel(params({ kind: "hook_title", params: { accent: 1 } }))).toBeUndefined();
    expect(planFirstLabel(params({ kind: "emoji", params: { word: 3, emoji: "fire", place: "under" } }))).toBeUndefined();
  });
});
