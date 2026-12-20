// V6.8 (P391, D-854, D-855, D-880; plan §15.1): what of an edit's layers is
// handed to the render worker and to the export's key. Without `layers` none
// of it, whatever the record holds; the AI's suggestions never; and an edit
// without any is the very same object.

import { describe, expect, it } from "vitest";

import type { Broll, BrollIdea, EditState } from "../gen/domain";
import { drawnEdit, withDrawnLayers } from "./look-defaults";

/** An edit of V6.7. */
function initialEdit(): EditState {
  return {
    word_edits: { "3": "Hello" },
    event_overrides: {},
    style: "clean",
    crop_offset: 0,
    caption_position: { kind: "bottom" },
    highlight_numbers: true,
    enhance: { voice: "clean", motion: true },
  } as unknown as EditState;
}

const OFF = { layers: false };
const ON = { layers: true };

const BROLL = { id: "0123456789abcdef", at: { kind: "words", start: 1, end: 4 }, fit: "cover", by: "person" } as unknown as Broll;
const IDEA = { at: { kind: "words", start: 6, end: 8 }, search: "rain" } as unknown as BrollIdea;

describe("the layers of an edit as it is drawn", () => {
  it("an edit with none of them is the same object, with the flag or without", () => {
    const plain = initialEdit();
    expect(withDrawnLayers(plain, OFF)).toBe(plain);
    expect(withDrawnLayers(plain, ON)).toBe(plain);
    expect(drawnEdit(plain)).toBe(plain);
  });

  it("without the flag nothing of them is drawn, and the edit is V6.7's byte for byte", () => {
    const before = JSON.stringify(initialEdit());
    for (const held of [{ broll: [BROLL] }, { broll_ideas: [IDEA] }, { join_zoom: true }, { broll: [BROLL], broll_ideas: [IDEA], join_zoom: true }]) {
      const stored: EditState = { ...initialEdit(), ...held };
      expect(JSON.stringify(withDrawnLayers(stored, OFF))).toBe(before);
      // The build's own flags are off here.
      expect(JSON.stringify(drawnEdit(stored))).toBe(before);
      // The clip's own edit, which is what is saved, keeps them.
      expect(stored).toMatchObject(held);
    }
  });

  it("with the flag the B-rolls and the join zoom are drawn, the suggestions never", () => {
    const stored: EditState = { ...initialEdit(), broll: [BROLL], join_zoom: true };
    expect(withDrawnLayers(stored, ON)).toBe(stored);
    const suggested = withDrawnLayers({ ...stored, broll_ideas: [IDEA] }, ON);
    expect(suggested).toEqual(stored);
    expect("broll_ideas" in suggested).toBe(false);
  });
});
